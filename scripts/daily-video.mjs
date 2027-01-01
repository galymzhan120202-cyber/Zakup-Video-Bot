import {captionText} from '../src/descriptions.mjs';
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {dailySlots,nextPublicationTime,dailyCoverage,nextLocalDay,canReviewPreparation,localDay,publicationsOnDay,DAILY_LANGUAGES,assertSlotLanguage} from '../src/daily.mjs';
import {quotaDay,guardedRun,retryAllowed} from '../src/reliability.mjs';
import {config} from '../src/social/config.mjs';
import {RemoteState,installSecrets} from '../src/social/remote-state.mjs';
import {BufferClient,sameCaption} from '../src/social/buffer.mjs';
import {loadRelease} from '../src/social/media.mjs';
import {publish,reconcileBuffer} from '../src/social/publisher.mjs';
import {bufferTargetsForJob,releaseMissedThreads} from '../src/social/targets.mjs';
import {checkConnection,checkVideo,expectedVideoDescription} from '../src/social/youtube.mjs';
import {checkPublishingLimits} from '../src/social/limits.mjs';
const exec=promisify(execFile),cfg=config(),mode=process.env.DAILY_MODE||'run',tag=process.env.SOCIAL_RELEASE_TAG||'';
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.ok(['run','trial','status'].includes(mode));
if(mode==='trial'){assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');assert.match(tag,/^auto-[a-zA-Z0-9-]+$/);cfg.enabled=true;}
const report={checkedAt:new Date().toISOString(),mode,status:'starting',receipts:[],slots:[]};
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
 if(job.youtube.videoId){row.youtube=await checkVideo(cfg,job.youtube.videoId,{includeDescription:true});assert.equal(row.youtube.description,expectedVideoDescription(job),'YouTube description differs from saved caption');}
 for(const [p,r]of Object.entries(job.social)){
  const found=r.postId?{id:r.postId}:await reconcileBuffer(client,r);
  const post=await client.getDetails(found.id);
  assert.equal(post.channelId,r.channelId);assert.equal(post.schedulingType,'automatic');assert.ok(sameCaption(post.text,r.text),'Published caption differs from saved text: '+JSON.stringify(post.text));
  if(p==='instagram')assert.deepEqual(post.metadata?.collaborators,job.instagramCollaborators,'Instagram collaborator metadata differs from request');
  Object.assign(r,{postId:post.id,status:post.status,externalLink:post.externalLink});
  row.buffer[p]={id:post.id,status:post.status,url:post.externalLink,schedulingType:post.schedulingType,text:post.text,captionMatches:true,metadata:post.metadata,error:post.error};
  if(post.status==='error')state.dailyHold='Buffer publication failed for '+p+'; inspect the existing post '+post.id;
 }
 if(row.youtube?.processingStatus==='failed'||['failed','rejected','deleted'].includes(row.youtube?.uploadStatus))state.dailyHold='YouTube processing failed; inspect existing upload';
 row.allLive=row.youtube?.privacyStatus==='public'&&row.youtube?.processingStatus==='succeeded'&&Object.keys(bufferTargetsForJob(job,cfg)).every(p=>row.buffer[p]?.status==='sent'&&row.buffer[p]?.url);
 job.delivery=row;await save();return row;
}
async function runSlot(slot){
 const result={slot:slot.id,language:slot.language,status:'starting'};
 const existing=state.dailySlots[slot.id],existingJob=existing?.sha256?state.jobs[existing.sha256]:null;
 if(existingJob&&submitted(existingJob)){
  if(!existing.submittedAt){existing.submittedAt=new Date().toISOString();await save();}
  const row=await status(existing,{force:mode==='trial'});
  if(row)report.receipts.push(row);
  result.publishAt=existingJob.publishAt;result.status=row?.allLive?'live':'scheduled';return result;
 }
 if(mode==='run'&&!existingJob&&publicationsOnDay(state.jobs,slot.id.slice(0,10))>=2){result.status='daily-video-cap';return result;}
 const otherPending=Object.values(state.dailySlots).find(r=>r!==existing&&r.sha256&&state.jobs[r.sha256]&&!submitted(state.jobs[r.sha256]));
 assert.ok(!otherPending,'Another publication is incomplete; preserve its receipts and review it before creating another video');
 const review=canReviewPreparation({requested:process.env.REVIEW_PREPARATION==='true',eventName:process.env.GITHUB_EVENT_NAME,record:existing,job:existingJob,retry:state.retries?.social});
 if(!retryAllowed(state.retries?.social)&&!review){result.status='waiting';result.retry=state.retries.social;return result;}
 const intendedTime=existingJob?.publishAt||(mode==='trial'?(existing?.publishAt||new Date(Date.now()+30*60000).toISOString()):nextPublicationTime(slot,{jobs:state.jobs}));
 if(!intendedTime){result.status='day-window-missed';return result;}
 const record=state.dailySlots[slot.id]||={language:slot.language,createdAt:new Date().toISOString()};
 // No job means no upload/post has started; moving this local preparation reservation is safe.
 if(!existingJob)record.publishAt=intendedTime;
 await save();
 const work=async()=>{
  result.limits=await checkPublishingLimits(cfg,intendedTime,{client});
  result.youtubeConnection=await checkConnection(cfg);await save();
  if(!record.release){
   if(mode==='trial')record.release=tag;
   else{
    await exec('node',['scripts/state-store.mjs','restore'],{maxBuffer:2*1024*1024});
    const env={...process.env,PRODUCTION_SLOT:slot.id,PRODUCTION_LANGUAGE:slot.language,TOPIC:'auto',HOOK:'auto'};
    await exec('node',['scripts/build-content-library.mjs'],{env,maxBuffer:2*1024*1024});
    let generationError;
    try{await exec('node',['scripts/auto-produce.mjs'],{env,maxBuffer:2*1024*1024});}catch(error){generationError=error;}
    const generated=JSON.parse(await fs.readFile('output/automation-report.json','utf8'));
    const generationState=JSON.parse(await fs.readFile('.automation/state.json','utf8'));
    result.tts={quotaDay:quotaDay(),used:generationState.ttsBudget?.days?.[quotaDay()]||0,cap:8};
    result.generation=generated;
    if(generationError)throw new Error('Video generation failed: '+(generated.reason||generated.status));
    if(!['complete','already-complete'].includes(generated.status)){result.status=generated.status;return;}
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
  const jobBefore=state.jobs[kit.sha256];
  if(!jobBefore){
   const refreshed=mode==='trial'?new Date(Math.max(Date.parse(record.publishAt),Date.now()+10*60000)).toISOString():nextPublicationTime(slot,{jobs:state.jobs,leadMinutes:10});
   if(!refreshed){result.status='day-window-missed';return;}
   if(refreshed!==record.publishAt){await checkPublishingLimits(cfg,refreshed,{client});record.publishAt=refreshed;await save();}
   assert.ok(Date.parse(record.publishAt)>Date.now()+2*60000,'Publication window missed; saved video retained for review');
  }
  // In-flight jobs are reconciled with their original schedule; never create another job for them.
  const job=await publish({state,kit,config:cfg,save,client,publishAt:record.publishAt,dailySchedule:mode==='run'});
  record.submittedAt=new Date().toISOString();await save();
  result.publishAt=job.publishAt;result.release=record.release;result.instagramCollaborators=job.instagramCollaborators;
  if(job.skipped){result.skipped=job.skipped;console.log('::warning::Threads skipped for '+record.release+': '+job.skipped.threads.reason);}
  const row=await status(record,{force:true});if(row)report.receipts.push(row);
  result.status=job.delivery?.allLive?'live':'scheduled';
 };
 const guarded=await guardedRun({state,key:'social',save,work,review});
 if(guarded.waiting){result.status='waiting';result.retry=guarded.retry;}
 return result;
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
 if(mode==='run'){
  const released=releaseMissedThreads(state,cfg);
  if(released.length){await save();report.threadsSkipped=released;console.log('::warning::Threads skipped for '+released.map(r=>r.release).join(', '));}
 }
 for(const record of Object.values(state.dailySlots)){
  if(!record.sha256||state.jobs[record.sha256]?.delivery?.allLive)continue;
  const row=await status(record);if(row)report.receipts.push(row);
 }
 assert.ok(!state.dailyHold,state.dailyHold);
 const candidates=mode==='trial'?[{id:'trial:'+tag,publishAt:null}]:dailySlots();
 if(!candidates.length){report.status='outside-preparation-hours';return;}
 for(const slot of candidates){
  const result=await runSlot(slot);report.slots.push(result);
  if(!['live','scheduled','daily-video-cap','waiting-for-language-slot','day-window-missed'].includes(result.status))break;
 }
 report.status=report.slots.every(r=>r.status==='live')?'live':report.slots.every(r=>['live','scheduled'].includes(r.status))?'scheduled':report.slots.find(r=>!['live','scheduled'].includes(r.status))?.status||'pending';
}
try{await run();}
catch(error){report.status='error';report.error=error.name==='TypeError'?'Network request failed; saved receipts retained':error.message;process.exitCode=1;}
finally{
 const now=new Date(),day=localDay(now);
 report.dailyEnabled=process.env.ZAKUP_PUBLISH_ENABLED==='true';
 report.dailyCount={date:day,reservedOrPublished:publicationsOnDay(state.jobs,day),cap:2};
 report.schedule={timeZone:'Asia/Almaty',times:Object.keys(DAILY_LANGUAGES),languages:DAILY_LANGUAGES};
 report.coverage=dailyCoverage(state,now);
 report.nextDayCoverage=dailyCoverage(state,now,{day:nextLocalDay(day)});
 report.hold=state.dailyHold||null;
 const overdue=report.coverage.filter(s=>s.overdue);
 if(mode==='run'&&cfg.enabled&&overdue.length&&report.dailyCount.reservedOrPublished<2){
  report.warning='Daily language slots still missing: '+overdue.map(s=>s.language).join(', ');
  console.log('::warning::'+report.warning);
  if(+now>=Date.parse(day+'T23:00:00+05:00')){report.status='day-incomplete';process.exitCode=1;console.log('::error::Daily publishing window ended without the planned videos');}
 }
 await fs.writeFile('output/daily-publication.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Zakup daily publication\n\n'+JSON.stringify(report,null,2)+'\n');
}
