import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {config} from '../src/social/config.mjs';
import {RemoteState,installSecrets} from '../src/social/remote-state.mjs';
import {loadRelease} from '../src/social/media.mjs';
import {publish,reconcileBuffer} from '../src/social/publisher.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {checkVideo} from '../src/social/youtube.mjs';
import {guardedRun} from '../src/reliability.mjs';
import {TRIAL_SHA,TRIAL_RELEASE} from '../src/social/trial.mjs';
const mode=process.argv[2],cfg=config();
assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
assert.ok(['publish','status'].includes(mode));
assert.equal(cfg.repository,'galymzhan120202-cyber/Zakup-Video-Bot');
const remote=new RemoteState({repo:cfg.repository}),state=await remote.restore();await installSecrets();
const save=()=>remote.save(state),client=new BufferClient(cfg.credentials.bufferToken);
await fs.mkdir('output',{recursive:true});
const report={release:TRIAL_RELEASE,sha256:TRIAL_SHA,mode,checkedAt:new Date().toISOString()};
try{
 if(mode==='publish'){
  assert.equal(process.env.ZAKUP_PUBLIC_TRIAL,'true','Manual one-video publication intent missing');
  assert.equal(cfg.enabled,true);
  const preflight=JSON.parse(await fs.readFile('output/publication-preflight.json','utf8'));
  assert.ok(preflight.readyForPublicTrial&&Date.now()-Date.parse(preflight.checkedAt)<10*60000,'A fresh successful preflight is required');
  const pending=Object.values(state.jobs).find(j=>!j.smoke&&j.sha256!==TRIAL_SHA&&(!j.youtube.videoId||['instagram','tiktok'].some(p=>!j.social[p]?.postId)));
  assert.ok(!pending,'Another video is pending; preserve its receipts for review');
  const kit=await loadRelease(cfg,TRIAL_RELEASE);assert.equal(kit.sha256,TRIAL_SHA);
  const existing=state.jobs[TRIAL_SHA];
  // This explicitly resumed trial may keep an already scheduled YouTube video
  // while giving Buffer a fresh processing window, only before any Buffer intent.
  if(existing?.youtube.videoId&&!existing.bufferPublishAt&&!Object.values(existing.social).some(r=>r.intent)&&Date.parse(existing.publishAt)<=Date.now()+3*60000){
   existing.bufferPublishAt=new Date(Math.floor((Date.now()+5*60000)/1000)*1000).toISOString();await save();
  }
  const result=await guardedRun({state,key:'social',save,review:true,work:()=>publish({state,kit,config:cfg,save,client,publishAt:new Date(Date.now()+5*60000).toISOString()})});
  assert.equal(result.waiting,false,'Publication is in retry cooldown; no second attempt made');
 }
 const job=state.jobs[TRIAL_SHA];assert.ok(job,'No public trial receipt exists');assert.equal(job.smoke,false);
 report.publishAt=job.publishAt;report.bufferPublishAt=job.bufferPublishAt||job.publishAt;report.instagramCollaborators=job.instagramCollaborators;
 if(job.youtube.videoId){job.youtube.check=await checkVideo(cfg,job.youtube.videoId);report.youtube=job.youtube.check;await save();}
 report.buffer={};
 for(const [platform,receipt]of Object.entries(job.social)){
  const post=await reconcileBuffer(client,receipt);Object.assign(receipt,{postId:post.id,status:post.status,externalLink:post.externalLink});await save();
  const detail=(await client.query('query($input:PostInput!){post(input:$input){id status externalLink schedulingType error {message supportUrl} metadata {__typename ... on InstagramPostMetadata {collaborators type shouldShareToFeed}}}}',{input:{id:post.id}})).post;
  report.buffer[platform]={id:post.id,status:post.status,url:post.externalLink,schedulingType:post.schedulingType,metadata:detail.metadata,error:detail.error};
  if(platform==='instagram')assert.deepEqual(detail.metadata.collaborators,job.instagramCollaborators,'Buffer did not retain the requested collaborators');
 }
 report.allLive=report.youtube?.privacyStatus==='public'&&['instagram','tiktok'].every(p=>report.buffer[p]?.url&&report.buffer[p].status==='sent'&&!report.buffer[p].error&&report.buffer[p].schedulingType==='automatic');
 report.collaboratorAcceptance='Must be accepted by zakupkz_official in Instagram; metadata alone does not prove acceptance.';
}catch(error){report.error=error.name==='TypeError'?'Network request failed; saved receipts retained':error.message;process.exitCode=1;}
finally{
 if(report.error){const job=state.jobs[TRIAL_SHA];if(job){report.publishAt=job.publishAt;report.bufferPublishAt=job.bufferPublishAt||job.publishAt;report.youtube=job.youtube.check||null;report.buffer=Object.fromEntries(Object.entries(job.social).map(([p,r])=>[p,{id:r.postId||null,status:r.status,url:r.externalLink||null}]));}}
 await fs.writeFile('output/public-trial.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## One-video trial\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
}
