import {buildDescription} from '../src/descriptions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {sealState,openState,stateKey} from '../src/social/crypto.mjs';
import {resumableUpload,verifyChannel,uploadMetadata} from '../src/social/youtube.mjs';
import {postInput,reconcileBuffer} from '../src/social/publisher.mjs';
import {validateKit,verifyPublicMedia} from '../src/social/media.mjs';
import {publicationTime} from '../src/social/config.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
const response=(data,status=200,headers={})=>new Response(data==null?null:JSON.stringify(data),{status,headers});
test('encrypted state authenticates ciphertext, repository and key; never stores plaintext credentials',()=>{
 const key=randomBytes(32),bytes=sealState({refresh_token:'sensitive-value'},key,'a/zakup');
 assert.equal(bytes.includes(Buffer.from('sensitive-value')),false);
 assert.equal(openState(bytes,key,'a/zakup').refresh_token,'sensitive-value');
 assert.throws(()=>openState(bytes,key,'a/dara'));
 const corrupt=Buffer.from(bytes);corrupt[40]^=1;assert.throws(()=>openState(corrupt,key,'a/zakup'));
 assert.throws(()=>openState(bytes,randomBytes(32),'a/zakup'));
 assert.throws(()=>stateKey('bad'));assert.deepEqual(stateKey(key.toString('base64')),key);
});
test('channel mismatch stops YouTube before upload',async()=>{
 await assert.rejects(verifyChannel('token','UC_expected',async()=>response({items:[{id:'UC_other'}]})),/does not match/);
});
test('lost upload response resumes session, never initiates another upload',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-test-')),file=path.join(dir,'video.mp4');await fs.writeFile(file,'example');
 const record={};let starts=0,saves=0,puts=0;
 const fetchImpl=async(url,options)=>{
  if(options.method==='POST'){starts++;return response({},200,{location:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=secret'});}
  puts++;if(puts===1)return response(null,308);
  throw new Error('lost response');
 };
 try{
  await assert.rejects(resumableUpload({file,body:{status:{privacyStatus:'private'}},record,save:async()=>{saves++;},token:'token',fetchImpl}));
  assert.ok(record.sessionUrl);assert.ok(saves>=2);
  const id=await resumableUpload({file,body:{},record,save:async()=>{},token:'token',fetchImpl:async(url,options)=>{
   assert.equal(options.method,'PUT');assert.equal(options.headers['Content-Range'],'bytes */7');return response({id:'abcdefghijk'});
  }});
  assert.equal(id,'abcdefghijk');assert.equal(starts,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('checkpoint failure prevents upload initiation',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-test-')),file=path.join(dir,'video.mp4');await fs.writeFile(file,'bytes');
 let calls=0;
 try{await assert.rejects(resumableUpload({file,body:{},record:{},save:async()=>{throw Error('storage down');},token:'token',fetchImpl:async()=>{calls++;}}));assert.equal(calls,0);}
 finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('uncertain Buffer request only reconciles; never re-creates',async()=>{
 let reads=0;const receipt={organizationId:'org',channelId:'channel',text:'caption',dueAt:'2026-12-03T13:00:00Z'};
 const client={findPosts:async()=>{reads++;return [];},create:()=>assert.fail('must not create')};
 await assert.rejects(reconcileBuffer(client,receipt),/uncertain/);assert.equal(reads,1);
 client.findPosts=async()=>[{id:'post',channelId:'channel',schedulingType:'automatic'}];
 assert.equal((await reconcileBuffer(client,receipt)).id,'post');
 client.findPosts=async()=>[{schedulingType:'notification'}];await assert.rejects(reconcileBuffer(client,receipt),/not automatic/);
});
test('Buffer mutation is issued once on network failure',async()=>{
 let calls=0;const client=new BufferClient('secret',async()=>{calls++;throw Error('network');});
 await assert.rejects(client.create({}));assert.equal(calls,1);
});
test('platform-specific captions preserved and tests remain private/drafts',()=>{
 const info={status:'complete',language:'kk',title:'Zakup',captions:{youtube:'YT links',instagram:'IG links',tiktok:'TT links'}};
 const body=uploadMetadata(info,null,'private');assert.equal(body.status.privacyStatus,'private');assert.equal(body.snippet.description,buildDescription('YT links',{platform:'youtube',language:'kk',strict:true}));
 const job={info,publishAt:'2026-12-03T13:00:00Z'};
 for(const p of ['instagram','tiktok']){const input=postInput(job,p,'channel','https://res.cloudinary.com/a/video/upload/x.mp4',{draft:true});assert.equal(input.text,buildDescription(info.captions[p],{platform:p,language:'kk',strict:true}));assert.equal(input.saveToDraft,true);assert.equal(input.schedulingType,'automatic');}
 assert.throws(()=>uploadMetadata(info,'invalid','schedule'));
});
test('quality, checksum and required links must all pass',()=>{
 const sha='a'.repeat(64),link='https://prozakup.com.kz https://apps.apple.com/x https://play.google.com/x';
 const info={status:'complete',sha256:sha,links:{}},quality={sha256:sha,passed:true,width:1080,height:1920,fps:30,duration:30,hasNarration:true,integratedLoudness:-16,truePeak:-1.5};
 const captions={youtube:link,instagram:link,tiktok:link};
 assert.ok(validateKit(info,quality,{qualityPassed:true},captions,sha));
 assert.throws(()=>validateKit(info,{...quality,width:540},{qualityPassed:true},captions,sha));
 assert.throws(()=>validateKit(info,quality,{qualityPassed:true},{...captions,tiktok:'missing'},sha));
 assert.throws(()=>validateKit(info,quality,{qualityPassed:true},captions,'b'.repeat(64)));
});
test('Cloudinary public URL checked without authorization, content must match hash',async()=>{
 const bytes=Buffer.from('mp4'),hash=createHash('sha256').update(bytes).digest('hex');
 const fetcher=async(url,options)=>{assert.equal(options.headers,undefined);return new Response(bytes,{headers:{'content-type':'video/mp4'}});};
 await verifyPublicMedia('https://res.cloudinary.com/a/video/upload/x.mp4',hash,{fetcher});
 await assert.rejects(verifyPublicMedia('https://res.cloudinary.com/a/video/upload/x.mp4?signature=x',hash,{fetcher}));
 await assert.rejects(verifyPublicMedia('https://res.cloudinary.com/a/video/upload/x.mp4','wrong',{fetcher}));
});
test('publishing time is separate, uses Almaty date and avoids late slots',()=>{
 assert.equal(publicationTime('18:00',new Date('2026-12-02T05:00:00Z')),'2026-12-02T13:00:00.000Z');
 assert.equal(publicationTime('18:00',new Date('2026-12-02T13:01:00Z')),'2026-12-03T13:00:00.000Z');
 assert.throws(()=>publicationTime('25:00'));
});

test('published caption check tolerates collapsed line breaks but not changed words', async()=>{
  const {sameCaption}=await import('../src/social/buffer.mjs');
  const saved='Бетон қоспасы?\n\n• Бірінші.\n• Екінші.\n\n#Zakup';
  assert.ok(sameCaption('Бетон қоспасы? • Бірінші. • Екінші. #Zakup',saved));
  assert.ok(!sameCaption('Бетон қоспасы? • Бірінші. #Zakup',saved));
  assert.ok(!sameCaption(undefined,saved));
});
