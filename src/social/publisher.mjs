import {dailyPublicationTime} from '../daily.mjs';
import {assertDriverAdvice} from '../content-policy.mjs';
import {buildThreadsCaption} from '../threads-caption.mjs';
import {bufferTargetsForJob,skipThreads} from './targets.mjs';
import {prepareThreadsVideo} from './threads-media.mjs';
import {trialPublicationTime,samePublicationTime} from './trial.mjs';
import {assertAutomaticChannel} from './capabilities.mjs';
import {buildDescription,publicationDescription,requireSocialLinks} from '../descriptions.mjs';
import channelsConfig from '../../config/channels.json' with {type:'json'};
export function instagramCollaborators(values=channelsConfig.instagramCollaborators||[]){
 assert(Array.isArray(values)&&values.length<=5,'Instagram supports at most five collaborators');
 assert(values.every(v=>typeof v==='string'&&/^[A-Za-z0-9._]{1,30}$/.test(v)),'Invalid Instagram collaborator username');
 assert(new Set(values.map(v=>v.toLowerCase())).size===values.length,'Duplicate Instagram collaborator');
 const own=new URL(channelsConfig.instagram).pathname.split('/').filter(Boolean)[0];
 assert(!values.some(v=>v.toLowerCase()===own.toLowerCase()),'Instagram channel cannot collaborate with itself');
 return [...values];
}
import {assert} from './util.mjs';
import {publicationTime} from './config.mjs';
import {accessToken,verifyChannel,resumableUpload,uploadMetadata,checkVideo} from './youtube.mjs';
import {uploadVideo,BufferClient} from './buffer.mjs';
import {verifyPublicMedia} from './media.mjs';
export function postInput(job,platform,channelId,url,{draft=false}={}){
 assert(['instagram','tiktok','threads'].includes(platform),'Unsupported Buffer platform');
 const text=platform==='threads'?buildThreadsCaption(job.info):publicationDescription(job.info,{platform});
 assert(text&&text.length<=(platform==='instagram'?2200:4000),'Invalid platform caption');
 return {channelId,text,assets:[{video:{url}}],schedulingType:'automatic',mode:'customScheduled',dueAt:new Date(Math.floor(Date.parse(job.bufferPublishAt||job.publishAt)/1000)*1000).toISOString(),saveToDraft:draft,needsApproval:false,aiAssisted:true,
 metadata:platform==='instagram'?{instagram:{type:'reel',shouldShareToFeed:true,isAiGenerated:true,collaborators:instagramCollaborators(job.instagramCollaborators)}}:platform==='tiktok'?{tiktok:{isAiGenerated:true}}:{threads:{type:'post',topic:'Zakup'}},source:'zakup'};
}
export async function reconcileBuffer(client,receipt){
 if(receipt.postId){
  const post=await client.get(receipt.postId);assert(post.channelId===receipt.channelId,'Buffer receipt belongs to another channel');
  assert(post.schedulingType==='automatic','Buffer post requires notification publishing');return post;
 }
 const matches=await client.findPosts(receipt.organizationId,receipt.channelId,receipt.text,receipt.dueAt);
 assert(matches.length<=1,'Multiple matching Buffer posts; operator review required');
 if(!matches.length)throw new Error('Buffer outcome uncertain; no new post created. Inspect channel history.');
 assert(matches[0].schedulingType==='automatic','Buffer post is not automatic');return matches[0];
}
export async function publish({state,kit,config,save,smoke=false,youtubeOnly=false,publishAt,dailySchedule=false,client=new BufferClient(config.credentials.bufferToken),upload=uploadVideo,verifyMedia=verifyPublicMedia,prepareThreads=prepareThreadsVideo}){
 requireSocialLinks();
 assertDriverAdvice(kit.info);
 assert(!youtubeOnly||smoke,'YouTube-only mode is restricted to private smoke tests');
 assert(smoke||config.enabled,'Publishing is disabled');
 assert(smoke||state.smokeVerified===true,'Complete and verify a private/draft smoke test before enabling publication');
 let job=state.jobs[kit.sha256];
 if(!job){job=state.jobs[kit.sha256]={sha256:kit.sha256,release:kit.release,info:kit.info,smoke,publishAt:publishAt?(dailySchedule?dailyPublicationTime(publishAt):trialPublicationTime(publishAt)):publicationTime(config.publishTime),youtube:{},social:{}};await save();}
 assert(job.smoke===smoke,'This video already belongs to a different test/live run; use a new video');
 // Freeze collaborators before any external mutation; receipts are never recreated on config changes.
 if(!job.instagramCollaborators){job.instagramCollaborators=instagramCollaborators();await save();}
 // Pin targets on first attempt. Configuration changes never move an in-flight job.
 const targets=bufferTargetsForJob(job,config);
 job.targets||={youtube:config.youtube.expectedChannelId,...targets};
 const channels={};
 for(const [p,id]of Object.entries(targets)){
  const channel=await client.channel(id);
  assert(channel.id===id,'Buffer channel mismatch: '+p);
  assertAutomaticChannel(channel,{platform:p,collaborators:job.instagramCollaborators});channels[p]=channel;
 }
 if(targets.threads&&!smoke)assert(state.verifiedThreadsChannels?.[targets.threads]?.draftId,'Verify a Threads draft before enabling publication');
 const token=await accessToken(config,{forceRefresh:true});await verifyChannel(token,config.youtube.expectedChannelId);await save();
 if(!job.youtube.videoId){
  const late=Date.parse(job.publishAt)<=Date.now()+120000;
  assert(smoke||!late||job.youtube.sessionUrl,'Publication slot missed; no late upload started');
  const body=job.youtube.sessionUrl?{status:job.youtube.requestedStatus}:uploadMetadata(job.info,job.publishAt,smoke?'private':'schedule');
  await resumableUpload({file:kit.file,body,record:job.youtube,save,token,reconcileOnly:!smoke&&late});
 }
 job.youtube.check=await checkVideo(config,job.youtube.videoId);await save();
 assert(!['failed','rejected','deleted'].includes(job.youtube.check.uploadStatus)&&job.youtube.check.processingStatus!=='failed','YouTube processing failed');
 if(smoke)assert(job.youtube.check.privacyStatus==='private','Smoke video must remain private');
 if(!smoke&&Date.parse(job.publishAt)>Date.now())assert(job.youtube.check.privacyStatus==='private'&&samePublicationTime(job.youtube.check.publishAt,job.publishAt),'YouTube did not confirm the requested schedule');
 if(youtubeOnly)return job;
 if(!job.hostedMedia){job.hostedMedia=await upload(kit.file,config.credentials,{expectedHash:kit.sha256});await save();}
 assert(job.hostedMedia.sha256===kit.sha256,'Hosted media does not match video');
 await verifyMedia(job.hostedMedia.url,kit.sha256);
 for(const [platform,channel]of Object.entries(channels)){
  let receipt=job.social[platform];
  if(receipt){const post=await reconcileBuffer(client,receipt);Object.assign(receipt,{postId:post.id,status:post.status});await save();continue;}
  assert(smoke||Date.parse(job.bufferPublishAt||job.publishAt)>Date.now()+120000,'Publication slot missed; Buffer creation stopped');
  let media=job.hostedMedia;
  if(platform==='threads'){
   if(!job.threadsMedia){
    let variant;
    // Local conversion only, before any Threads intent: safe to skip without risking a duplicate.
    try{variant=await prepareThreads(kit.file,job.info);}catch(error){if(smoke)throw error;skipThreads(job,error.message);await save();continue;}
    job.threadsMedia=await upload(variant.file,config.credentials,{expectedHash:variant.sha256});job.threadsMedia.sourceHash=kit.sha256;await save();}
   assert(job.threadsMedia.sourceHash===kit.sha256,'Threads media belongs to another source video');
   await verifyMedia(job.threadsMedia.url,job.threadsMedia.sha256);media=job.threadsMedia;
  }
  const input=postInput(job,platform,channel.id,media.url,{draft:smoke});
  receipt=job.social[platform]={intent:true,status:'uncertain',channelId:channel.id,organizationId:channel.organizationId,text:input.text,dueAt:input.dueAt};
  await save(); // An external mutation is never attempted without a durable intent.
  const post=await client.create(input);
  receipt.postId=post.id;receipt.status=post.status;await save();
  assert(post.channelId===channel.id&&post.schedulingType==='automatic','Buffer returned wrong channel or Notify Me mode');
  assert(!smoke||post.status==='draft','Smoke post was not saved as draft');
 }
 return job;
}
