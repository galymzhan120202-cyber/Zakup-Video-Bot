import {publicationDescription,captionText} from '../src/descriptions.mjs';
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {dailySlot,publicationsOnDay,DAILY_LANGUAGES,assertSlotLanguage} from '../src/daily.mjs';
import {quotaDay,guardedRun,retryAllowed} from '../src/reliability.mjs';
import {config} from '../src/social/config.mjs';
import {RemoteState,installSecrets} from '../src/social/remote-state.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {loadRelease} from '../src/social/media.mjs';
import {publish,reconcileBuffer} from '../src/social/publisher.mjs';
import {bufferTargetsForJob} from '../src/social/targets.mjs';
import {checkConnection,checkVideo} from '../src/social/youtube.mjs';
import {checkPublishingLimits} from '../src/social/limits.mjs';
const exec=promisify(execFile),cfg=config(),mode=process.env.DAILY_MODE||'run',tag=process.env.SOCIAL_RELEASE_TAG||'';
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.ok(['run','trial','status'].includes(mode));
if(mode==='trial'){assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');assert.match(tag,/^auto-[a-zA-Z0-9-]+$/);cfg.enabled=true;}
const report={checkedAt:new Date().toISOString(),mode,status:'starting',receipts:[]};
await fs.mkdir('output',{recursive:true});
const remote=new RemoteState({repo:cfg.repository}),state=await remote.restore();
await installSecrets();
const save=()=>remote.save(state),client=new BufferClient(cfg.credentials.bufferToken);
const submitted=job=>job?.youtube?.videoId&&Object.keys(bufferTargetsForJob(job,cfg)).every(p=>job.social[p]?.postId);
async function status(record,{force=false}={}){
 const job=state.jobs[record.sha256];if(!job)return null;
 if(job.delivery?.allLive&&!force)return job.delivery;
 if(!force&&Date.parse(job.bufferPublishAt||job.publishAt)>Date.now()-5*60000)return null;
 if(!force&&job.delivery?.checkedAt&&Date.now()-Date.parse(job.delivery.checkedAt)<15*60000)return null;
 const row={release:job.release,sha256:job.sha256,publishAt:job.publishAt,checkedAt:new Date().toISOString(),youtube:null,buffer:{}};
 if(job.youtube.videoId){row.youtube=await checkVideo(cfg,job.youtube.videoId,{includeDescription:true});assert.equal(row.youtube.description,publicationDescription(job.info,{platform:'youtube'}),'YouTube description differs from saved caption');}
 for(const [p,r]of Object.entries(job.social)){
  const found=r.postId?{id:r.postId}:await reconcileBuffer(client,r);
  const post=await client.getDetails(found.id);
  assert.equal(post.channelId,r.channelId);assert.equal(post.schedulingType,'automatic');assert.equal(post.text,r.text,'Published caption differs from saved text');
  if(p==='instagram')assert.deepEqual(post.metadata?.collaborators,job.instagramCollaborators,'Instagram collaborator metadata differs from request');
  Object.assign(r,{postId:post.id,status:post.status,externalLink:post.externalLink});
  row.buffer[p]={id:post.id,status:post.status,url:post.externalLink,schedulingType:post.schedulingType,text:post.text,captionMatches:true,metadata:post.metadata,error:post.error};
  if(post.status==='error')state.dailyHold='Buffer publication failed for '+p+'; inspect the existing post '+post.id;
 }
 if(row.youtube?.processingStatus==='failed'||['failed','rejected','deleted'].includes(row.youtube?.uploadStatus))state.dailyHold='YouTube processing failed; inspect existing upload';
 row.allLive=row.youtube?.privacyStatus==='public'&&row.youtube?.processingStatus==='succeeded'&&Object.keys(bufferTargetsForJob(job,cfg)).every(p=>row.buffer[p]?.status==='sent'&&row.buffer[p]?.url);
 job.delivery=row;await save();return row;
}
async function run(){
 if(mode==='run'&&!cfg.enabled){report.status='disabled';return;}
 state.dailySlots||={};
 if(mode==='status'){
  const records=Object.values(state.dailySlots).filter(r=>!tag||r.release===tag);
  assert.ok(records.length,'No matching daily/trial receipt');
  for(const record of records){const row=await status(record,{force:true});if(row)report.receipts.push(row);}
  report.status=report.receipts.length&&report.receipts.every(r=>r.allLive)?'live':'pending';return;
 }
 // Only unfinished daily/trial receipts are polled; old history does not consume monthly API quota.
 for(const record of Object.values(state.dailySlots)){
  if(!record.sha256||state.jobs[record.sha256]?.delivery?.allLive)continue;
  const row=await status(record);if(row)report.receipts.push(row);
 }
 assert.ok(!state.dailyHold,state.dailyHold);
 const slot=mode==='trial'?{id:'trial:'+tag,publishAt:null}:dailySlot();
 if(!slot){report.status='outside-publication-window';return;}
 report.slot=slot.id;
 const existing=state.dailySlots[slot.id];
 if(existing?.sha256&&submitted(state.jobs[existing.sha256])){
  const row=await status(existing,{force:mode==='trial'});
  if(row)report.receipts.push(row);report.status=row?.allLive?'live':'scheduled';return;
 }
 if(mode==='run'&&!existing?.sha256&&publicationsOnDay(state.jobs,slot.id.slice(0,10))>=2){report.status='daily-video-cap';return;}
 const otherPending=Object.values(state.dailySlots).find(r=>r!==existing&&r.sha256&&state.jobs[r.sha256]&&!submitted(state.jobs[r.sha256]));
 assert.ok(!otherPending,'Another publication is incomplete; preserve its receipts and review it before creating another video');
 if(!retryAllowed(state.retries?.social)){report.status='waiting';report.retry=state.retries.social;return;}
 const record=state.dailySlots[slot.id]||={publishAt:slot.publishAt,language:slot.language,createdAt:new Date().toISOString()};
 await save();
 const work=async()=>{
  const intendedTime=record.publishAt||new Date(Date.now()+10*60000).toISOString();
  report.limits=await checkPublishingLimits(cfg,intendedTime,{client});
  report.youtubeConnection=await checkConnection(cfg);await save();
  if(!record.release){
   if(mode==='trial')record.release=tag;
   else{
    await exec('node',['scripts/state-store.mjs','restore'],{maxBuffer:2*1024*1024});
    const env={...process.env,PRODUCTION_SLOT:slot.id,PRODUCTION_LANGUAGE:slot.language,TOPIC:'auto',HOOK:'auto'};
    await exec('node',['scripts/build-content-library.mjs'],{env,maxBuffer:2*1024*1024});
    await exec('node',['scripts/auto-produce.mjs'],{env,maxBuffer:2*1024*1024});
    const generated=JSON.parse(await fs.readFile('output/automation-report.json','utf8'));
    const generationState=JSON.parse(await fs.readFile('.automation/state.json','utf8'));
    report.tts={quotaDay:quotaDay(),used:generationState.ttsBudget?.days?.[quotaDay()]||0,cap:8};
    report.generation=generated;
    if(!['complete','already-complete'].includes(generated.status)){report.status=generated.status;return;}
    const completed=generated.completed.at(-1);assert.ok(completed?.release);
    record.release=new URL(completed.release).pathname.split('/').at(-1);
   }
   await save();
  }
  const kit=await loadRelease(cfg,record.release);
  assertSlotLanguage(slot,kit.info.language);
  kit.info.captionStyle='profile';
  kit.info.captions.threads=captionText(kit.info.captions.threads);
  if(!record.sha256){
   assert.ok(!state.jobs[kit.sha256],'This video already has a publishing receipt; no duplicate created');
   record.sha256=kit.sha256;await save();
  }
  assert.equal(record.sha256,kit.sha256);
  if(!record.publishAt){record.publishAt=new Date(Math.floor((Date.now()+10*60000)/1000)*1000).toISOString();await save();}
  assert.ok(Date.parse(record.publishAt)>Date.now()+2*60000||submitted(state.jobs[kit.sha256]),'Publication window missed; saved video retained for review');
  const job=await publish({state,kit,config:cfg,save,client,publishAt:record.publishAt});
  record.submittedAt=new Date().toISOString();await save();
  report.instagramCollaborators=job.instagramCollaborators;
  report.receipts.push(await status(record,{force:true}));
  report.status=job.delivery?.allLive?'live':'scheduled';
 };
 const result=await guardedRun({state,key:'social',save,work});
 if(result.waiting){report.status='waiting';report.retry=result.retry;}
}
try{await run();}
catch(error){report.status='error';report.error=error.name==='TypeError'?'Network request failed; saved receipts retained':error.message;process.exitCode=1;}
finally{
 const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 report.dailyEnabled=process.env.ZAKUP_PUBLISH_ENABLED==='true';
 report.dailyCount={date:localDay,reservedOrPublished:publicationsOnDay(state.jobs,localDay),cap:2};
 report.schedule={timeZone:'Asia/Almaty',times:Object.keys(DAILY_LANGUAGES),languages:DAILY_LANGUAGES};
 report.hold=state.dailyHold||null;
 await fs.writeFile('output/daily-publication.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Zakup daily publication\n\n'+JSON.stringify(report,null,2)+'\n');
}
