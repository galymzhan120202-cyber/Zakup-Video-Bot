import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {zipSync} from 'fflate';
import {AutomationStore} from '../src/automation-store.mjs';
import {initialState} from '../src/production.mjs';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status});
function server(){
 let next=10;const assets=[],removed=[];
 const state={failUpload:false,loseReply:false};
 const release={id:1,upload_url:'https://uploads.github.com/repos/example/bot/releases/1/assets{?name,label}'};
 const add=(name,bytes)=>{const asset={id:next++,name,state:'uploaded',size:bytes.length,digest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),bytes};assets.push(asset);return asset;};
 const fetcher=async(url,options={})=>{
  const u=new URL(url),method=options.method||'GET';
  if(u.pathname.endsWith('/releases/tags/automation-state'))return json(release);
  if(u.pathname.endsWith('/releases/1/assets')&&method==='GET')return json(assets.map(({bytes,...a})=>a));
  if(u.hostname==='uploads.github.com'&&method==='POST'){
   if(state.failUpload)return json({},503);
   const {bytes,...receipt}=add(u.searchParams.get('name'),Buffer.from(options.body));
   if(state.loseReply)throw new TypeError('lost upload reply');return json(receipt,201);
  }
  const id=Number(u.pathname.split('/').at(-1)),asset=assets.find(a=>a.id===id);
  if(method==='DELETE'){removed.push(id);assets.splice(assets.indexOf(asset),1);return new Response(null,{status:204});}
  if(method==='GET'&&asset)return new Response(asset.bytes);
  throw new Error('Unexpected mock route '+method+' '+u.pathname);
 };
 return {assets,removed,state,add,fetcher};
}
async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-checkpoint-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 return {voiceDir:path.join(dir,'voice'),stateFile:path.join(dir,'state.json')};
}
test('legacy checkpoint restores and migrates to two immutable snapshots without dropping queue/counters',async t=>{
 const dirs=await fixture(t),remote=server(),old=initialState();old.cursor=7;old.requestsByDay={'2026-12-03':4};old.pending={topicId:'topic',hookId:'h01',key:'key'};
 remote.add('automation-state.zip',Buffer.from(zipSync({'state.json':Buffer.from(JSON.stringify(old))})));
 const store=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher,waiter:async()=>{}});
 const restored=await store.restore(dirs);assert.deepEqual(restored,old);
 for(let i=0;i<3;i++){restored.cursor++;await store.save(restored,dirs);}
 assert.equal(remote.assets.length,2);assert.equal(remote.removed.length,2);
 assert.ok(remote.assets.every(a=>a.name.startsWith('automation-state-')&&a.name!=='automation-state.zip'));
 const fresh=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher});
 const state=await fresh.restore(dirs);assert.equal(state.cursor,10);assert.deepEqual(state.pending,old.pending);assert.equal(state.requestsByDay['2026-12-03'],4);
});
test('503 uploading a new checkpoint never deletes the last good archive',async t=>{
 const dirs=await fixture(t),remote=server();
 remote.add('automation-state.zip',Buffer.from(zipSync({'state.json':Buffer.from(JSON.stringify(initialState()))})));
 const store=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher});
 const state=await store.restore(dirs);remote.state.failUpload=true;
 await assert.rejects(store.save(state,dirs),e=>e.status===503);
 assert.equal(remote.assets.length,1);assert.equal(remote.removed.length,0);
});
test('lost checkpoint upload reply is recovered as the newest confirmed snapshot, not rolled back',async t=>{
 const dirs=await fixture(t),remote=server();
 remote.add('automation-state.zip',Buffer.from(zipSync({'state.json':Buffer.from(JSON.stringify(initialState()))})));
 const store=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher}),state=await store.restore(dirs);
 state.ttsBudget={version:1,days:{'2026-12-03':1},lastAt:'2026-12-03T10:00:00Z'};remote.state.loseReply=true;
 await assert.rejects(store.save(state,dirs),e=>e.code==='NETWORK');
 const fresh=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher}),restored=await fresh.restore(dirs);
 assert.equal(restored.ttsBudget.days['2026-12-03'],1);assert.equal(remote.removed.length,0);
});
test('corrupt newest history fails closed and never silently falls back to stale counters',async t=>{
 const dirs=await fixture(t),remote=server();
 remote.add('automation-state.zip',Buffer.from(zipSync({'state.json':Buffer.from(JSON.stringify(initialState()))})));
 remote.add('automation-state-new.zip',Buffer.from('broken'));
 const store=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher});
 await assert.rejects(store.restore(dirs));assert.equal(remote.assets.length,2);
});
test('failed restore never initializes an empty generation history',async t=>{
 const dirs=await fixture(t),remote=server(),store=new AutomationStore({repo:'example/bot',token:'fake',fetcher:remote.fetcher});
 await assert.rejects(store.restore(dirs),/missing; refusing to reset/);
});
