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
 return {...targets};
}
