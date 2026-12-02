import test from 'node:test';
import assert from 'node:assert/strict';
import {buildThreadsCaption,validateThreadsCaption} from '../src/threads-caption.mjs';
import {bufferTargetsForJob} from '../src/social/targets.mjs';
import {assertAutomaticChannel} from '../src/social/capabilities.mjs';
import {config as loadConfig} from '../src/social/config.mjs';
import {ensureThreadsDraft} from '../src/social/threads-draft.mjs';
const info={title:'Құрылыс дүкеніңіз бар ма? Zakup-қа қосылыңыз.',language:'kk',captions:{youtube:'Hook\n\n• Қосылу шарттарын қарап шығыңыз.'}};
test('Threads captions retain complete official links within UTF-8 limits for Kazakh, Russian and emoji',()=>{
 for(const language of ['kk','ru'])for(const title of [info.title,'ұ'.repeat(700),'🧱'.repeat(200),'Материал для вашего магазина '.repeat(20)]){
  const text=buildThreadsCaption({...info,title,language});assert.ok(Buffer.byteLength(text,'utf8')<=500);assert.equal(validateThreadsCaption(text),text);
  for(const domain of ['prozakup.com.kz','apps.apple.com','play.google.com'])assert.ok(text.includes(domain));
 }
 assert.throws(()=>validateThreadsCaption('Қ'.repeat(251)),/500/);
 assert.throws(()=>validateThreadsCaption('No links'),/lost/);
 assert.throws(()=>validateThreadsCaption(buildThreadsCaption(info)+'\nhttps://a.kz https://b.kz https://c.kz'),/five links|500/);
});
test('adding Threads does not add it to old publication targets or silently change channel IDs',()=>{
 const cfg={youtube:{expectedChannelId:'yt'},buffer:{channels:{instagram:'ig',tiktok:'tt',threads:'th'}}};
 const old={targets:{youtube:'yt',instagram:'ig',tiktok:'tt'},social:{}};
 assert.deepEqual(bufferTargetsForJob(old,cfg),{instagram:'ig',tiktok:'tt'});
 assert.deepEqual(bufferTargetsForJob({social:{}},cfg),cfg.buffer.channels);
 assert.deepEqual(bufferTargetsForJob({social:{instagram:{channelId:'ig'},tiktok:{channelId:'tt'}}},cfg),{instagram:'ig',tiktok:'tt'});
 assert.throws(()=>bufferTargetsForJob({...old,targets:{...old.targets,instagram:'different'}},cfg),/target changed/);
 assert.equal(loadConfig({}).buffer.channels.threads,undefined);
 assert.equal(loadConfig({BUFFER_THREADS_CHANNEL_ID:'th'}).buffer.channels.threads,'th');
});
test('Threads needs its own publishing scopes',()=>{
 const channel={service:'threads',allowedActions:['scheduleUpdates'],scopes:['threads_basic','threads_content_publish']};
 assert.doesNotThrow(()=>assertAutomaticChannel(channel,{platform:'threads'}));
 assert.throws(()=>assertAutomaticChannel({...channel,scopes:['threads_basic']},{platform:'threads'}),/permission/);
});
function fixture(){
 const state={jobs:{alreadyPublished:{youtube:{videoId:'retained'}}}},posts=new Map();let creates=0,uploads=0;
 const client={channel:async()=>({id:'th',organizationId:'org',service:'threads',allowedActions:['scheduleUpdates'],scopes:['threads_basic','threads_content_publish']}),
  create:async input=>{creates++;assert.equal(input.saveToDraft,true);assert.equal(input.schedulingType,'automatic');assert.deepEqual(input.metadata,{threads:{type:'post',topic:'Zakup'}});assert.ok(!input.metadata.instagram);const post={id:'draft',channelId:'th',status:'draft',schedulingType:'automatic',text:input.text};posts.set('draft',post);return post;},
  get:async id=>posts.get(id),findPosts:async()=>[]};
 const args={state,client,config:{buffer:{channels:{threads:'th'}},credentials:{}},kit:{sha256:'a'.repeat(64),release:'auto-test',file:'unused.mp4',info},save:async()=>{},
  prepare:async()=>({file:'variant.mp4',sha256:'b'.repeat(64),quality:{passed:true}}),
  upload:async()=>{uploads++;return {url:'https://res.cloudinary.com/a/video/upload/test.mp4',sha256:'b'.repeat(64)};},verifyMedia:async()=>{}};
 return {state,client,args,counts:()=>({creates,uploads})};
}
test('Threads draft is automatic but unpublished, reuses its receipt and never changes existing social jobs',async()=>{
 const f=fixture(),before=JSON.stringify(f.state.jobs);
 const first=await ensureThreadsDraft(f.args),second=await ensureThreadsDraft(f.args);
 assert.equal(first.receipt.postId,second.receipt.postId);assert.deepEqual(f.counts(),{creates:1,uploads:1});
 assert.equal(JSON.stringify(f.state.jobs),before);assert.equal(f.state.verifiedThreadsChannels.th.draftId,'draft');
});
test('lost Threads draft response is not blindly retried and a failed checkpoint prevents creation',async()=>{
 const f=fixture();let attempts=0;f.client.create=async()=>{attempts++;throw Error('lost response');};
 await assert.rejects(ensureThreadsDraft(f.args),/lost/);
 await assert.rejects(ensureThreadsDraft(f.args),/uncertain/);assert.equal(attempts,1);
 const g=fixture();g.args.save=async()=>{throw Error('checkpoint unavailable');};
 await assert.rejects(ensureThreadsDraft(g.args),/checkpoint/);assert.equal(g.counts().creates,0);
});
