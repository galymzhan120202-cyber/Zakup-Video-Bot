import test from 'node:test';
import assert from 'node:assert/strict';
import {instagramConnection,assertAutomaticChannel} from '../src/social/capabilities.mjs';
import {publish} from '../src/social/publisher.mjs';
const channel={id:'ig',service:'instagram',isDisconnected:false,isLocked:false,isQueuePaused:false,allowedActions:['scheduleUpdates'],metadata:{defaultToReminders:false}};
test('collaborators work with Instagram Login and Facebook Login when publishing is authorized',()=>{
 for(const scopes of [['instagram_business_basic','instagram_business_content_publish'],['instagram_basic','instagram_content_publish']]){
  assert.doesNotThrow(()=>assertAutomaticChannel({...channel,scopes},{platform:'instagram',collaborators:['zakupkz_official']}));
 }
 assert.equal(instagramConnection({...channel,scopes:['instagram_business_basic']}),'instagram-login');
 assert.equal(instagramConnection({...channel,scopes:['instagram_basic']}),'facebook');
});
test('missing publishing permission, notification-only mode and scheduling denial fail closed',()=>{
 for(const scopes of [[],[null],['instagram_business_basic'],['instagram_basic']]){
  assert.throws(()=>assertAutomaticChannel({...channel,scopes},{platform:'instagram',collaborators:['zakupkz_official']}),e=>e.code==='INSTAGRAM_PUBLISH_PERMISSION');
 }
 assert.throws(()=>assertAutomaticChannel({...channel,metadata:{defaultToReminders:true}},{platform:'instagram'}),/notification/);
 assert.throws(()=>assertAutomaticChannel({...channel,allowedActions:[]},{platform:'instagram'}),/cannot schedule/);
 assert.throws(()=>assertAutomaticChannel({...channel,service:'tiktok',scopes:[]},{platform:'tiktok'}),/permission is missing/);
 assert.doesNotThrow(()=>assertAutomaticChannel({...channel,service:'tiktok',scopes:['video.publish']},{platform:'tiktok'}));
});
test('missing Instagram publishing permission prevents YouTube, cloud upload and Buffer posts before any external write',async()=>{
 const saved=[],state={jobs:{},smokeVerified:true},hash='a'.repeat(64);
 const config={enabled:true,publishTime:'18:00',youtube:{expectedChannelId:'UC71FKcCk0X_i7nfBGZ0IrJQ'},buffer:{channels:{instagram:'ig',tiktok:'tt'}},credentials:{}};
 let requests=0;const original=globalThis.fetch;globalThis.fetch=async()=>{requests++;throw new Error('Unexpected external request');};
 try{
  await assert.rejects(publish({state,config,kit:{sha256:hash,release:'auto-test',info:{title:'Test',language:'kk'},file:'not-read.mp4'},save:async()=>saved.push(JSON.stringify(state)),
   client:{channel:async()=>({...channel,scopes:['instagram_business_basic']}),create:()=>assert.fail('No Buffer mutation')},
   upload:()=>assert.fail('No Cloudinary upload'),verifyMedia:()=>assert.fail('No media upload')}),e=>e.code==='INSTAGRAM_PUBLISH_PERMISSION');
  assert.equal(requests,0);assert.ok(saved.length>0);
  assert.equal(state.jobs[hash].youtube.videoId,undefined);assert.deepEqual(state.jobs[hash].social,{});
 }finally{globalThis.fetch=original;}
});
