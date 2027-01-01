import {assert} from './util.mjs';
export function bufferTargetsForJob(job,config){
 const pinned=job.targets?Object.fromEntries(Object.entries(job.targets).filter(([p])=>p!=='youtube')):null;
 const legacy=Object.fromEntries(Object.entries(job.social||{}).filter(([,r])=>r.channelId).map(([p,r])=>[p,r.channelId]));
 const targets=pinned||(Object.keys(legacy).length?legacy:config.buffer.channels);
 assert(!job.targets||job.targets.youtube===config.youtube.expectedChannelId,'YouTube target changed; review saved receipts');
 for(const [platform,id]of Object.entries(targets)){
  assert(['instagram','tiktok','threads'].includes(platform),'Unsupported pinned publication platform');
  assert(config.buffer.channels[platform]===id,'Publication target changed; review saved receipts');
 }
 // Only Threads is optional; its pinned target stays in job.targets as evidence.
 if(job.skipped?.threads)return Object.fromEntries(Object.entries(targets).filter(([p])=>p!=='threads'));
 return {...targets};
}
export function skipThreads(job,reason,now=new Date()){
 assert(!job.social?.threads,'Threads already has a receipt; reconcile it instead of skipping');
 job.skipped={...job.skipped,threads:{reason,at:now.toISOString()}};
}
// A missed Threads post must not block later videos. Anything else missing, or any Threads
// receipt (even an uncertain one), still stops for operator review.
export function releaseMissedThreads(state,config,now=new Date()){
 const released=[];
 for(const record of Object.values(state.dailySlots||{})){
  const job=record.sha256?state.jobs[record.sha256]:null;
  if(!job||job.smoke||!job.youtube?.videoId||job.social?.threads)continue;
  const missing=Object.keys(bufferTargetsForJob(job,config)).filter(p=>!job.social?.[p]?.postId);
  if(missing.length!==1||missing[0]!=='threads'||Date.parse(job.bufferPublishAt||job.publishAt)>+now+120000)continue;
  skipThreads(job,'Publication slot missed',now);record.submittedAt||=now.toISOString();
  released.push({release:job.release,sha256:job.sha256});
 }
 // The generic review stop came from the job released above; provider and credential stops are kept.
 const retry=state.retries?.social;
 if(released.length&&retry?.kind==='attention'&&retry.code==='REVIEW_REQUIRED'&&!retry.status)delete state.retries.social;
 return released;
}
