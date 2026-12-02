import {assert} from './util.mjs';
import {assertAutomaticChannel} from './capabilities.mjs';
import {postInput,reconcileBuffer} from './publisher.mjs';
import {prepareThreadsVideo} from './threads-media.mjs';
import {uploadVideo} from './buffer.mjs';
import {verifyPublicMedia} from './media.mjs';
export async function ensureThreadsDraft({state,kit,config,save,client,prepare=prepareThreadsVideo,upload=uploadVideo,verifyMedia=verifyPublicMedia,now=()=>new Date()}){
 const id=config.buffer.channels.threads;assert(id,'Threads channel is not configured');
 const channel=await client.channel(id);assert(channel.id===id,'Threads channel mismatch');
 assertAutomaticChannel(channel,{platform:'threads'});
 state.threadsDrafts||={};
 const key=kit.sha256+':'+id;
 let draft=state.threadsDrafts[key];
 if(!draft){draft=state.threadsDrafts[key]={sourceHash:kit.sha256,channelId:id,release:kit.release,dueAt:new Date(Math.floor((+now()+86400000)/1000)*1000).toISOString()};await save();}
 assert(draft.sourceHash===kit.sha256&&draft.channelId===id,'Threads draft target/source changed');
 if(!draft.media){
  const variant=await prepare(kit.file,kit.info);
  draft.media=await upload(variant.file,config.credentials,{expectedHash:variant.sha256});
  assert(draft.media.sha256===variant.sha256,'Threads media checksum mismatch');
  draft.quality=variant.quality;await save();
 }
 await verifyMedia(draft.media.url,draft.media.sha256);
 if(!draft.receipt){
  const input=postInput({info:kit.info,publishAt:draft.dueAt},'threads',id,draft.media.url,{draft:true});
  draft.receipt={intent:true,status:'uncertain',channelId:id,organizationId:channel.organizationId,text:input.text,dueAt:input.dueAt};await save();
  const post=await client.create(input);draft.receipt.postId=post.id;draft.receipt.status=post.status;await save();
 }
 const post=await reconcileBuffer(client,draft.receipt);
 assert(post.status==='draft'&&post.channelId===id&&post.text===draft.receipt.text,'Threads draft was not retained as expected');
 Object.assign(draft.receipt,{postId:post.id,status:post.status});draft.verifiedAt=now().toISOString();
 state.verifiedThreadsChannels||={};state.verifiedThreadsChannels[id]={draftId:post.id,sourceHash:kit.sha256,verifiedAt:draft.verifiedAt};await save();
 return draft;
}
