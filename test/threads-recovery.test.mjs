import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {publish} from '../src/social/publisher.mjs';
import {prepareThreadsVideo} from '../src/social/threads-media.mjs';
import {bufferTargetsForJob,releaseMissedThreads} from '../src/social/targets.mjs';
const cfg={youtube:{expectedChannelId:'yt'},buffer:{channels:{instagram:'ig',tiktok:'tt',threads:'th'}}};
const now=new Date('2027-01-02T00:00:00Z');
const qualityError=(...failures)=>Object.assign(new Error('Quality check failed: '+failures.join('; ')),{quality:{failures}});
function stuck(change={}){
 const job={sha256:'a',release:'auto-a',smoke:false,publishAt:'2026-12-29T09:30:00.000Z',youtube:{videoId:'v'},targets:{youtube:'yt',instagram:'ig',tiktok:'tt',threads:'th'},social:{instagram:{postId:'1',channelId:'ig'},tiktok:{postId:'2',channelId:'tt'}},...change};
 return {jobs:{a:job},dailySlots:{'2026-12-29T14:30':{sha256:'a',release:'auto-a'}},retries:{social:{kind:'attention',nextAt:null,status:0,code:'REVIEW_REQUIRED'}}};
}
test('Threads audio lowers gain only while the sole failure is the true peak',async()=>{
 const tried=[];
 const result=await prepareThreadsVideo('x',{},{encode:async(f,i,gain)=>{tried.push(gain);if(gain>-1)throw qualityError('True peak exceeds -1 dBTP');return {gain};}});
 assert.equal(result.gain,-1);assert.deepEqual(tried,[0,-.5,-1]);
 let calls=0;
 await assert.rejects(prepareThreadsVideo('x',{},{encode:async()=>{calls++;throw qualityError('True peak exceeds -1 dBTP','Expected AAC');}}),/Expected AAC/);
 assert.equal(calls,1);
 await assert.rejects(prepareThreadsVideo('x',{},{encode:async()=>{throw qualityError('True peak exceeds -1 dBTP');}}),/True peak/);
});
test('a missed Threads post frees the queue without touching the other receipts',()=>{
 const state=stuck(),before=JSON.stringify(state.jobs.a.social);
 assert.deepEqual(releaseMissedThreads(state,cfg,now),[{release:'auto-a',sha256:'a'}]);
 assert.deepEqual(bufferTargetsForJob(state.jobs.a,cfg),{instagram:'ig',tiktok:'tt'});
 assert.equal(JSON.stringify(state.jobs.a.social),before);assert.equal(state.jobs.a.targets.threads,'th');
 assert.ok(state.dailySlots['2026-12-29T14:30'].submittedAt);assert.equal(state.retries.social,undefined);
 assert.deepEqual(releaseMissedThreads(state,cfg,now),[]);
});
test('uncertain, upcoming or otherwise incomplete publications still stop for review',()=>{
 const social={instagram:{postId:'1',channelId:'ig'},tiktok:{postId:'2',channelId:'tt'}};
 for(const change of [{social:{...social,threads:{intent:true,channelId:'th'}}},{social:{instagram:social.instagram}},{youtube:{}},{publishAt:'2027-01-02T09:30:00.000Z'}]){
  const state=stuck(change),before=JSON.stringify(state);
  assert.deepEqual(releaseMissedThreads(state,cfg,now),[]);assert.equal(JSON.stringify(state),before);
 }
 const denied=stuck();denied.retries.social={kind:'attention',status:401,code:'HTTP_ERROR'};
 releaseMissedThreads(denied,cfg,now);assert.equal(denied.retries.social.status,401);
});
test('a failed Threads conversion still schedules Instagram and TikTok; a Threads upload failure is not hidden',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-threads-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const expectedChannelId='UC71FKcCk0X_i7nfBGZ0IrJQ',publishAt=new Date(Math.floor(Date.now()/1000)*1000+3600000).toISOString(),hash='a'.repeat(64);
 const scope='https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
 const clientFile=path.join(dir,'client.json'),tokenFile=path.join(dir,'token.json');
 await fs.writeFile(clientFile,JSON.stringify({installed:{client_id:'test'}}));
 await fs.writeFile(tokenFile,JSON.stringify({refresh_token:'test',channelId:expectedChannelId,scope}));
 t.mock.method(globalThis,'fetch',async url=>Response.json(String(url).includes('/token')?{access_token:'test',expires_in:3600}:String(url).includes('/channels')?{items:[{id:expectedChannelId}]}:
  {items:[{id:'abcdefghijk',snippet:{channelId:expectedChannelId},status:{privacyStatus:'private',publishAt,uploadStatus:'processed'},processingDetails:{processingStatus:'succeeded'}}]}));
 const config={enabled:true,credentials:{},youtube:{expectedChannelId,clientFile,tokenFile},buffer:cfg.buffer};
 const info={title:'Құрылыс дүкеніңіз бар ма?',language:'kk',captions:{youtube:'Hook\n\n• Кеңес.',instagram:'Hook\n\n• Кеңес.',tiktok:'Hook\n\n• Кеңес.'}};
 const scopes=['instagram_basic','instagram_content_publish','video.publish','threads_basic','threads_content_publish'],service={ig:'instagram',tt:'tiktok',th:'threads'};
 const scenario=async overrides=>{
  const created=[],state={smokeVerified:true,verifiedThreadsChannels:{th:{draftId:'d'}},jobs:{[hash]:{sha256:hash,release:'auto-a',info,smoke:false,publishAt,youtube:{videoId:'abcdefghijk'},social:{}}}};
  const client={channel:async id=>({id,service:service[id],organizationId:'org',allowedActions:['scheduleUpdates'],scopes}),create:async input=>{created.push(input.channelId);return {id:'post-'+input.channelId,channelId:input.channelId,status:'scheduled',schedulingType:'automatic'};}};
  const run=publish({state,config,client,kit:{sha256:hash,release:'auto-a',info,file:'unused.mp4'},save:async()=>{},verifyMedia:async()=>{},
   upload:async(file,credentials,{expectedHash})=>({url:'https://res.cloudinary.com/x/'+file,sha256:expectedHash}),...overrides});
  return {run,created,job:state.jobs[hash]};
 };
 const bad=await scenario({prepareThreads:async()=>{throw qualityError('True peak exceeds -1 dBTP');}});await bad.run;
 assert.deepEqual(bad.created,['ig','tt']);assert.match(bad.job.skipped.threads.reason,/True peak/);
 assert.deepEqual(Object.keys(bufferTargetsForJob(bad.job,config)),['instagram','tiktok']);
 const prepareThreads=async()=>({file:'threads.mp4',sha256:'b'.repeat(64)});
 const good=await scenario({prepareThreads});await good.run;
 assert.deepEqual(good.created,['ig','tt','th']);assert.equal(good.job.skipped,undefined);
 const offline=await scenario({prepareThreads,upload:async(file,c,{expectedHash})=>{if(file==='threads.mp4')throw Error('cloud offline');return {url:'https://res.cloudinary.com/x/'+file,sha256:expectedHash};}});
 await assert.rejects(offline.run,/cloud offline/);assert.equal(offline.job.skipped,undefined);
});
