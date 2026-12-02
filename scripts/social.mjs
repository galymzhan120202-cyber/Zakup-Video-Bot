import {bufferTargetsForJob} from '../src/social/targets.mjs';
import {guardedRun} from '../src/reliability.mjs';
import fs from 'node:fs/promises';
import {config} from '../src/social/config.mjs';
import {RemoteState,installSecrets} from '../src/social/remote-state.mjs';
import {authorize,checkConnection,checkVideo} from '../src/social/youtube.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {loadRelease} from '../src/social/media.mjs';
import {publish,reconcileBuffer} from '../src/social/publisher.mjs';
import {assert} from '../src/social/util.mjs';
const cfg=config(),mode=process.argv[2]||'check';
async function main(){
 assert(['auth','renew-auth','check','buffer-check','verify-kit','youtube-smoke','smoke','publish','status'].includes(mode),'Unknown social command');
 if(mode==='buffer-check'){
  const client=new BufferClient(cfg.credentials.bufferToken),channels=[];
  for(const [platform,id]of Object.entries(cfg.buffer.channels)){
   const c=await client.channel(id);assert(c.id===id&&c.service===platform&&!c.isDisconnected&&!c.isLocked&&!c.isQueuePaused,'Buffer channel not ready: '+platform);
   channels.push({platform,id,name:c.name,connected:true});
  }
  const report=JSON.stringify({channels},null,2);console.log(report);
  if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Buffer connection check\n\n```json\n'+report+'\n```\n');
  return;
 }
 if(mode==='verify-kit'){const kit=await loadRelease(cfg,process.env.SOCIAL_RELEASE_TAG);console.log(JSON.stringify({release:kit.release,sha256:kit.sha256,qualityPassed:true,linksVerified:true}));return;}
 if(mode==='auth'){await authorize(cfg);return;}
 if(mode==='publish'&&!cfg.enabled){console.log('Social publishing disabled');return;}
 // All external writes go through one Actions concurrency group. Local commands are read-only/OAuth only.
 assert(process.env.GITHUB_ACTIONS==='true','Run check/smoke/publish/status through Zakup social publishing Actions; auth and verify-kit run locally');
 const remote=new RemoteState({repo:cfg.repository});
 const state=await remote.restore({initialize:process.env.INITIALIZE_SOCIAL_STATE==='true'});
 await installSecrets();
 // Explicit operator action only: replace the checkpoint token after reauthorization.
 // Normal runs always prefer the encrypted checkpoint over bootstrap secrets.
 if(mode==='renew-auth'){
  assert(process.env.YOUTUBE_TOKEN_JSON_B64,'Renewed YouTube token secret missing');
  let renewed;try{renewed=JSON.parse(Buffer.from(process.env.YOUTUBE_TOKEN_JSON_B64,'base64').toString());}catch{throw new Error('Invalid renewed YouTube token JSON');}
  assert(renewed.channelId===cfg.youtube.expectedChannelId&&renewed.refresh_token,'Renewed token channel mismatch or missing offline access');
  await fs.writeFile(cfg.youtube.tokenFile,JSON.stringify(renewed),{mode:0o600});
  const youtube=await checkConnection(cfg);
  if(state.retries?.social?.kind==='attention')delete state.retries.social;
  await remote.save(state);
  console.log(JSON.stringify({youtube,authorizationRenewed:true}));return;
 }
 const save=()=>remote.save(state);
 const work=async()=>{
 await save();
 const client=new BufferClient(cfg.credentials.bufferToken);
 if(mode==='check'){
  const youtube=await checkConnection(cfg);await save();
  const channels=[];
  for(const [p,id]of Object.entries(cfg.buffer.channels)){
   const c=await client.channel(id);assert(c.id===id&&c.service===p&&!c.isDisconnected&&!c.isLocked&&!c.isQueuePaused,'Buffer channel not ready');channels.push({platform:p,id,name:c.name});
  }
  assert(cfg.credentials.cloudName&&cfg.credentials.cloudKey&&cfg.credentials.cloudSecret,'Zakup Cloudinary credentials missing');
  console.log(JSON.stringify({youtube,channels}));return;
 }
 if(mode==='status'){
  for(const job of Object.values(state.jobs)){
   if(job.youtube.videoId){job.youtube.check=await checkVideo(cfg,job.youtube.videoId);await save();}
   for(const receipt of Object.values(job.social)){const post=await reconcileBuffer(client,receipt);Object.assign(receipt,{postId:post.id,status:post.status});await save();}
   if(job.smoke&&job.youtube.check?.processingStatus==='succeeded'&&job.youtube.check.privacyStatus==='private'&&Object.keys(bufferTargetsForJob(job,cfg)).every(p=>job.social[p]?.postId&&job.social[p].status==='draft')){state.smokeVerified=true;await save();}
  }
 }else{
  const isSmoke=['smoke','youtube-smoke'].includes(mode);
  const pending=Object.values(state.jobs).find(j=>j.smoke===isSmoke&&(!j.youtube.videoId||Object.keys(bufferTargetsForJob(j,cfg)).some(p=>!j.social[p]?.postId)));
  const kit=await loadRelease(cfg,pending?.release||process.env.SOCIAL_RELEASE_TAG);
  if(mode==='publish'&&state.jobs[kit.sha256]?.smoke){console.log('Latest video reserved for smoke test; waiting for a new production video');return;}
  await publish({state,kit,config:cfg,save,smoke:isSmoke,youtubeOnly:mode==='youtube-smoke',client});
 }
 const report=Object.values(state.jobs).map(j=>({sha256:j.sha256,release:j.release,test:j.smoke,publishAt:j.publishAt,youtube:j.youtube.videoId||null,processing:j.youtube.check?.processingStatus,buffer:Object.fromEntries(Object.entries(j.social).map(([p,r])=>[p,{id:r.postId||null,status:r.status}]))}));
 console.log(JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Zakup social receipts\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
 };
 if(['publish','smoke','youtube-smoke','status'].includes(mode)){
  const result=await guardedRun({state,key:'social',save,work,review:mode==='status'});
  if(result.waiting)console.log(JSON.stringify({status:'waiting',retry:result.retry}));
 }else await work();
}
// Only deliberate, sanitized errors are emitted; fetch bodies, tokens and session URLs never enter logs.
main().catch(error=>{console.error(error.name==='TypeError'?'Social network request failed; saved intent retained':error.message);process.exitCode=1;});
