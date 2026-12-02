import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {expectedVideoDescription,resumableUpload} from '../src/social/youtube.mjs';
test('YouTube description verification preserves old verified text and fails on missing evidence',()=>{
 const old='Сайт, қосымша және тіркелу сілтемелері — профильде.';
 const job={youtube:{},delivery:{youtube:{description:old}},info:{captions:{youtube:'new caption template'}}};
 assert.equal(expectedVideoDescription(job),old);
 job.youtube.requestedDescription='Saved before upload';
 assert.equal(expectedVideoDescription(job),'Saved before upload');
 assert.notEqual(expectedVideoDescription(job),'Manually changed live text');
 assert.throws(()=>expectedVideoDescription({youtube:{},info:job.info}),/No saved YouTube description/);
});
test('YouTube saves the exact upload description before sending initiation and preserves it on failure',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-caption-'));
 try{
  const file=path.join(dir,'video.mp4');await fs.writeFile(file,'test bytes');
  const record={},snapshots=[],description='Сайт пен қосымша сілтемелері — профильде.';
  let calls=0;
  await assert.rejects(()=>resumableUpload({file,record,body:{snippet:{description},status:{privacyStatus:'private'}},token:'test',save:async()=>snapshots.push(structuredClone(record)),fetchImpl:async()=>{
   calls++;assert.equal(snapshots.at(-1).requestedDescription,description);assert.equal(snapshots.at(-1).initiating,true);
   throw new TypeError('network unavailable');
  }}));
  assert.equal(calls,1);assert.equal(record.requestedDescription,description);
  assert.equal(expectedVideoDescription({youtube:record}),description);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
