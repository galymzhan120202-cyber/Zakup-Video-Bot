import {generationReservation,reserveGeneration} from '../src/daily.mjs';
import {buildThreadsCaption} from '../src/threads-caption.mjs';
import {AutomationStore} from '../src/automation-store.mjs';
import {createVoiceGuard,recordFailure,retryAllowed,httpError,readWithRetry} from '../src/reliability.mjs';
import {buildDescription} from '../src/descriptions.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {loadProject,createTimeline,validateCatalog} from '../src/model.mjs';
import {makeRenderer} from '../src/draw.mjs';
import {prepare} from '../src/prepare.mjs';
import {voiceTopic} from '../src/voice.mjs';
import {renderVideo} from '../src/encode.mjs';
import {auditVideo} from '../src/quality.mjs';
import {initialState,validateState,chooseCandidate,reserveRequest,readLibrary,productionTopic,productionProject,saveJSON} from '../src/production.mjs';
const exec=promisify(execFile),stateFile='.automation/state.json',reportFile='output/automation-report.json';
const gh=async(...args)=>{
 try{return await exec('gh',args,{maxBuffer:1024*1024});}
 catch(error){
  const status=Number(/HTTP (\d{3})/.exec(error.stderr||error.message)?.[1])||0;
  throw Object.assign(new Error('GitHub release operation failed'+(status?' (HTTP '+status+')':'')+'; saved video and narration retained'),{status,retryable:status===408||status===429||status>=500});
 }
};
const repo=process.env.GITHUB_REPOSITORY||'galymzhan120202-cyber/Zakup-Video-Bot';
let state;
try{state=validateState(JSON.parse(await fs.readFile(stateFile,'utf8')));}
catch(e){if(e.code!=='ENOENT')throw e;state=initialState();}
const report={status:'starting',createdAt:new Date().toISOString(),publishedToSocial:false,completed:[]};
await fs.mkdir('output',{recursive:true});
const remote=process.env.GITHUB_ACTIONS==='true'?new AutomationStore():null;
const save=async()=>{await saveJSON(stateFile,state);if(remote)await remote.save(state);};
try{
 const libraryDir='prepared-content',topics=await readLibrary(libraryDir),project=await loadProject();
 const limit=Number(process.env.DAILY_TTS_REQUESTS||8);
 const slot=process.env.PRODUCTION_SLOT,completedSlot=generationReservation(state,slot);
 const candidate=completedSlot?null:chooseCandidate(topics,state,{topicId:process.env.TOPIC||'auto',hookId:process.env.HOOK||'auto',language:process.env.PRODUCTION_LANGUAGE||'auto'});
 if(completedSlot){report.status='already-complete';report.completed.push(completedSlot);}
 else if(!candidate){report.status='library-exhausted';}
 else{
  const {topic:source,hook,key}=candidate,tag='auto-'+key.slice(0,20);
  reserveGeneration(state,slot,candidate);
  state.pending={...state.pending,topicId:source.id,hookId:hook.id,key};
  report.topic=source.id;report.hook=hook.id;report.audience=source.audience;report.language=source.language;
  await save();
  const existing=await readWithRetry(()=>fetch('https://api.github.com/repos/'+repo+'/releases/tags/'+tag,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN},signal:AbortSignal.timeout(60000)}),{service:'GitHub release'});
  const release=existing.ok?await existing.json():null;
  if(release&&!release.draft&&release.assets.some(a=>a.name==='video.mp4')&&release.assets.some(a=>a.name==='video-kit.zip')){
   state.completed[key]={topicId:source.id,hookId:hook.id,language:source.language,release:release.html_url};
   state.pending=null;if(state.retries)delete state.retries.generate;state.cursor++;report.status='already-complete';report.completed.push(state.completed[key]);
  }else{
   if(!existing.ok&&existing.status!==404)throw await httpError(existing,'GitHub release');
   const reviewed=process.env.REVIEW_GENERATION==='true'&&state.retries?.generate?.kind==='attention';
   if((!retryAllowed(state.retries?.generate)&&!reviewed)||state.pending.retryAfter&&Date.now()<Date.parse(state.pending.retryAfter)){
    report.status=state.retries?.generate?.kind==='attention'?'review-required':'waiting';report.reason=state.pending.reason;report.retryAfter=state.retries?.generate?.nextAt||state.pending.retryAfter;
   }else{
    let topic=productionTopic(source,hook);
    const renderProject=await productionProject(project,topic,libraryDir);
    const renderer=makeRenderer(renderProject.theme,createTimeline(topic),{fontPath:project.fontPath,assets:renderProject.visualAssets});
    for(const s of createTimeline(topic).scenes)renderer.draw(s.startFrame+1);
    const voiced=await voiceTopic(topic,{maxRequests:4,beforeRequest:createVoiceGuard({state,save,limit}),onCached:save});
    topic=voiced.topic;validateCatalog({version:1,topics:[topic]});
    await prepare();
    const out=path.resolve('output',topic.id);
    const result=await renderVideo(renderProject,topic,{outputDir:out,narrationPath:voiced.narrationPath,
     onProgress:p=>{if(p===1)console.log('Encoded '+topic.id);}});
    const quality=await auditVideo(result.outputPath,result.info);
    await saveJSON(path.join(out,'quality.json'),quality);
    await saveJSON(path.join(out,'script.json'),topic);
    for(const [platform,text]of Object.entries(topic.captions))await fs.writeFile(path.join(out,platform+'-caption.txt'),buildDescription(text,{platform,language:topic.language})+'\n');
    await fs.writeFile(path.join(out,'threads-caption.txt'),buildThreadsCaption({title:topic.title,language:topic.language,captions:topic.captions})+'\n');
    await saveJSON(path.join(out,'production.json'),{key,sourceId:source.id,hookId:hook.id,audience:source.audience,qualityPassed:true});
    await exec('zip',['-q','-r',path.resolve('output/video-kit.zip'),'.'],{cwd:out});
    const notes=path.resolve('output/release-notes.txt');
    await fs.writeFile(notes,topic.title+'\n\n'+source.audience+' · '+source.language+' · '+hook.id+'\n\nBuilt from commit: '+(process.env.GITHUB_SHA||'local')+'\n\n1080×1920 / 30 FPS. Narrated; phrase subtitles; audio and video quality checks passed. ZIP: MP4, WAV, storyboard, thumbnail, SRT, platform captions, source script and quality report. Not published to social accounts.\n');
    const assets=[result.outputPath,path.resolve('output/video-kit.zip'),path.join(out,'storyboard.png'),path.join(out,'thumbnail.png'),path.join(out,'quality.json')];
    if(release)await gh('release','upload',tag,...assets,'--repo',repo,'--clobber');
    else await gh('release','create',tag,...assets,'--repo',repo,'--target','main','--title','Zakup — '+topic.title,'--notes-file',notes,'--draft');
    await gh('release','edit',tag,'--repo',repo,'--draft=false','--latest');
    state.completed[key]={topicId:source.id,hookId:hook.id,language:source.language,release:'https://github.com/'+repo+'/releases/tag/'+tag,sha256:result.info.sha256};
    state.pending=null;if(state.retries)delete state.retries.generate;state.cursor++;report.status='complete';report.completed.push(state.completed[key]);
   }
  }
 }
}catch(error){
 if(error.code==='LANGUAGE_PENDING'){
  report.status='waiting-for-language-slot';report.reason=error.message;
 }else{
 const retry=recordFailure(state,'generate',error);
 report.status=retry.kind==='attention'?'review-required':'waiting';report.reason=error.message;
 if(state.pending){state.pending.reason=error.message;state.pending.retryAfter=retry.nextAt;report.retryAfter=retry.nextAt;}
 if(retry.kind==='attention')process.exitCode=1;
 console.error(error.message);
 }
}finally{
 await save();await saveJSON(reportFile,report);
 if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,
  '## Zakup video production\n\nStatus: **'+report.status+'**\n\n'+
  (report.topic?'Topic: '+report.topic+' / '+report.hook+'\n\n':'')+
  (report.reason?report.reason+'\n\n':'')+
  report.completed.map(x=>'[Download video]('+x.release+')').join('\n')+
  '\n\nThis generation step creates the release; publishing is a separate verified step.\n');
 console.log(JSON.stringify(report,null,2));
}
