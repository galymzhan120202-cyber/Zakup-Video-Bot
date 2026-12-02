import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {retryAfterMs,httpError,readWithRetry,quotaDay,nextQuotaReset,recordFailure,retryAllowed,guardedRun,createVoiceGuard} from '../src/reliability.mjs';
import {voiceTopic} from '../src/voice.mjs';
import {wavPCM} from '../src/prepare.mjs';
import {initialState,validateState} from '../src/production.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {resumableUpload} from '../src/social/youtube.mjs';
const response=(value,status=200,headers={})=>new Response(value==null?null:JSON.stringify(value),{status,headers});
test('Retry-After handles seconds, HTTP dates, RetryInfo and malformed values without shortening a valid wait',()=>{
 const now=Date.parse('2026-12-03T10:00:00Z');
 assert.equal(retryAfterMs(new Headers({'retry-after':'120'}),{},now),120000);
 assert.equal(retryAfterMs(new Headers({'retry-after':'Thu, 03 Dec 2026 10:05:00 GMT'}),{},now),300000);
 assert.equal(retryAfterMs(new Headers({'retry-after':'bad'}),{error:{details:[{retryDelay:'60.5s'}]}},now),60500);
 assert.equal(retryAfterMs(new Headers({'retry-after':'10'}),{error:{details:[{retryDelay:{seconds:20,nanos:500000000}}]}},now),20500);
 for(const value of ['-4','NaN','Infinity',''])assert.equal(retryAfterMs(new Headers({'retry-after':value}),{},now),0);
});
test('provider errors distinguish daily quota, zero/account limits, temporary overload and redact response bodies',async()=>{
 for(const [status,message,code]of [[429,'RequestsPerDay limit','PROVIDER_DAILY_QUOTA'],[429,'limit: 0','ACCOUNT_LIMIT'],[503,'temporary overload','PROVIDER_UNAVAILABLE'],[401,'bad private-token','HTTP_ERROR']]){
  const e=await httpError(response({error:{message}},status,{'retry-after':'90'}),'Gemini');
  assert.equal(e.code,code);assert.equal(e.retryAfterMs,90000);assert.ok(!e.message.includes(message));
 }
 const e=await httpError(new Response('Egress is over the account limit.',{status:503}),'GitHub');assert.equal(e.code,'ACCOUNT_LIMIT');
});
test('read-only retries stop at three attempts and do not sleep through a long provider cooldown',async()=>{
 let calls=0;const waits=[];
 const r=await readWithRetry(async()=>{calls++;return calls<3?response({},503):response({ok:true});},{waiter:async ms=>waits.push(ms),random:()=>0});
 assert.equal(r.status,200);assert.equal(calls,3);assert.deepEqual(waits,[1000,2000]);
 calls=0;await assert.rejects(readWithRetry(async()=>{calls++;return response({},429,{'retry-after':'753'});},{waiter:()=>assert.fail('must persist cooldown')}),e=>e.retryAfterMs===753000);assert.equal(calls,1);
 calls=0;await readWithRetry(async()=>{calls++;return response({},401);});assert.equal(calls,1);
 calls=0;await assert.rejects(readWithRetry(async()=>{calls++;throw new TypeError('private-token');},{waiter:async()=>{}}),e=>e.code==='NETWORK'&&!e.message.includes('private-token'));assert.equal(calls,3);
});
test('Pacific daily reset follows daylight saving and does not reset at UTC midnight',()=>{
 assert.equal(quotaDay(new Date('2026-12-03T07:59:59Z')),'2026-12-02');
 assert.equal(nextQuotaReset(new Date('2026-12-03T07:59:59Z')),'2026-12-03T08:03:00.000Z');
 assert.equal(nextQuotaReset(new Date('2026-03-08T12:00:00Z')),'2026-03-09T07:03:00.000Z');
 assert.equal(nextQuotaReset(new Date('2026-11-01T12:00:00Z')),'2026-11-02T08:03:00.000Z');
});
test('persisted exponential backoff honors the provider, caps daily attempts and survives a fresh worker',async()=>{
 let state=initialState(),now=new Date('2026-12-03T10:00:00Z'),calls=0,saved;
 const save=async()=>{saved=JSON.stringify(state);};
 const work=async()=>{calls++;throw Object.assign(new Error('overloaded'),{status:503,retryAfterMs:180000});};
 await assert.rejects(guardedRun({state,key:'generate',save,work,now:()=>now}));
 assert.ok(Date.parse(state.retries.generate.nextAt)>=+now+180000);
 state=JSON.parse(saved);const result=await guardedRun({state,key:'generate',save,work,now:()=>new Date(+now+1000)});
 assert.equal(result.waiting,true);assert.equal(calls,1);
 for(let i=1;i<6;i++)recordFailure(state,'generate',{status:503},{now});
 assert.equal(state.retries.generate.attempts,6);assert.equal(state.retries.generate.kind,'attempt-limit');
 assert.ok(Date.parse(state.retries.generate.nextAt)>=Date.parse('2026-12-04T00:03:00Z'));
 recordFailure(state,'social',{code:'UPLOAD_UNCERTAIN'},{now});assert.equal(retryAllowed(state.retries.social,new Date('2027-01-01')),false);
 assert.throws(()=>retryAllowed({nextAt:'broken'}),/Invalid/);
});
test('budget is saved before HTTP, migrates old counters conservatively and preserves pacing across workers',async()=>{
 const state=initialState();state.requestsByDay={'2026-12-02':2,'2026-12-03':3};
 let now=new Date('2026-12-03T07:00:00Z'),saves=0;
 let guard=createVoiceGuard({state,limit:8,now:()=>now,save:async()=>saves++,waiter:async ms=>{now=new Date(+now+ms);}});
 await guard();assert.equal(state.ttsBudget.days['2026-12-02'],6);
 const restored=JSON.parse(JSON.stringify(state)),before=+now;
 guard=createVoiceGuard({state:restored,limit:8,now:()=>now,save:async()=>saves++,waiter:async ms=>{now=new Date(+now+ms);}});
 await guard();assert.ok(+now-before>=61000);assert.equal(restored.ttsBudget.days['2026-12-02'],7);
 await guard();await assert.rejects(guard(),e=>e.code==='DAILY_BUDGET'&&e.nextAt==='2026-12-03T08:03:00.000Z');
 assert.equal(saves,3);
 assert.throws(()=>validateState({...initialState(),requestsByDay:{today:-1}}),/Invalid/);
});
async function folder(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-retry-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;}
test('partial TTS success + 503 resumes cached scene without repeating it or losing request counts',async t=>{
 const dir=await folder(t),old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='fake-test-key';
 t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old;});
 const pcm=Buffer.alloc(24000*2);for(let i=0;i<24000;i++)pcm.writeInt16LE(Math.round(10000*Math.sin(i*2*Math.PI*180/24000)),i*2);
 const audio={output_audio:{data:wavPCM(pcm).toString('base64')}};
 let now=new Date('2026-12-03T10:00:00Z'),state=initialState(),calls=0,saved,cached=0;
 const save=async()=>{saved=JSON.stringify(state);};
 const topic={id:'retry-fixture',language:'kk',scenes:[{narration:'Бірінші сөйлем.',duration:3},{narration:'Екінші сөйлем.',duration:3}]};
 const work=()=>voiceTopic(topic,{cacheDir:dir,requestIntervalMs:0,
  beforeRequest:createVoiceGuard({state,save,now:()=>now,waiter:async ms=>{now=new Date(+now+ms);}}),
  onCached:async()=>{cached++;await save();},
  fetcher:async()=>{calls++;assert.equal(JSON.parse(saved).ttsBudget.days['2026-12-03'],calls);return calls===2?response({},503,{'retry-after':'120'}):response(audio);}});
 await assert.rejects(guardedRun({state,key:'generate',save,work,now:()=>now}),e=>e.status===503);
 assert.equal(calls,2);assert.equal(cached,1);
 state=JSON.parse(saved);now=new Date(Date.parse(state.retries.generate.nextAt)+1);
 const completed=await guardedRun({state,key:'generate',save,work,now:()=>now});
 assert.equal(completed.waiting,false);assert.equal(calls,3);assert.equal(cached,2);
 assert.equal(state.ttsBudget.days['2026-12-03'],3);assert.ok((await fs.stat(completed.result.narrationPath)).size>1000);
});
test('failed durable budget checkpoint prevents any Gemini request',async t=>{
 const dir=await folder(t);let calls=0;const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='fake-test-key';
 t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old;});
 await assert.rejects(voiceTopic({id:'blocked',language:'kk',scenes:[{narration:'Мәтін.',duration:3}]},{cacheDir:dir,requestIntervalMs:0,beforeRequest:async()=>{throw new Error('storage down');},fetcher:async()=>{calls++;}}),/storage down/);
 assert.equal(calls,0);
});
test('Buffer reads recover, long 429 waits propagate, and 503 mutations are sent once',async()=>{
 let calls=0;
 const client=new BufferClient('fake',async()=>{calls++;return calls===1?response({},503):response({data:{account:{organizations:[]}}});},{waiter:async()=>{},random:()=>0});
 assert.deepEqual(await client.channels(),[]);assert.equal(calls,2);
 calls=0;const limited=new BufferClient('fake',async()=>{calls++;return response({},429,{'retry-after':'753'});},{waiter:()=>assert.fail('no short retry')});
 await assert.rejects(limited.channels(),e=>e.retryAfterMs===753000);assert.equal(calls,1);
 calls=0;const mutation=new BufferClient('fake',async()=>{calls++;return response({},503);},{waiter:()=>assert.fail('mutation must never retry')});
 await assert.rejects(mutation.create({}),e=>e.status===503);assert.equal(calls,1);
});
test('YouTube 503 initiation preserves uncertainty and cannot start a second session',async t=>{
 const dir=await folder(t),file=path.join(dir,'clip.mp4');await fs.writeFile(file,'abc');let calls=0;const record={};
 const options={file,body:{status:{privacyStatus:'private'}},record,save:async()=>{},token:'fake',fetchImpl:async()=>{calls++;return response({},503,{'retry-after':'120'});}};
 await assert.rejects(resumableUpload(options),e=>e.status===503&&e.retryAfterMs===120000);
 assert.equal(record.initiating,true);
 await assert.rejects(resumableUpload(options),e=>e.code==='UPLOAD_UNCERTAIN');assert.equal(calls,1);
});
test('YouTube 503 after bytes resumes the saved session and reconciles completion once',async t=>{
 const dir=await folder(t),file=path.join(dir,'clip.mp4');await fs.writeFile(file,'abc');const record={};let posts=0,puts=0;
 const options={file,body:{status:{privacyStatus:'private'}},record,save:async()=>{},token:'fake',fetchImpl:async(url,opt)=>{
  if(opt.method==='POST'){posts++;return response({},200,{location:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=test'});}
  puts++;return puts===1?response(null,308):response({},503,{'retry-after':'30'});
 }};
 await assert.rejects(resumableUpload(options),e=>e.status===503);assert.ok(record.sessionUrl);
 const id=await resumableUpload({...options,fetchImpl:async(url,opt)=>{assert.equal(opt.method,'PUT');assert.equal(opt.headers['Content-Range'],'bytes */3');return response({id:'abcdefghijk'});}});
 assert.equal(id,'abcdefghijk');assert.equal(posts,1);
});
test('365 days of simulated provider failures keep one completion per job and bounded requests',async()=>{
 const completed=new Set();let state=initialState(),requests=0;
 for(let day=0;day<365;day++){
  let now=new Date(Date.parse('2026-01-01T10:00:00Z')+day*86400000),attempt=0;
  const work=async()=>{requests++;attempt++;if(day%7===0&&attempt===1)throw Object.assign(new Error('overload'),{status:503});assert.ok(!completed.has(day));completed.add(day);};
  for(let cycle=0;cycle<2;cycle++){
   try{await guardedRun({state,key:'generate',save:async()=>{},work,now:()=>now});break;}catch{}
   state=JSON.parse(JSON.stringify(state));now=new Date(state.retries.generate.nextAt);
  }
 }
 assert.equal(completed.size,365);assert.equal(requests,365+53);
});

test('permission errors never retry automatically while YouTube 403 quota/rate reasons do back off',()=>{
 const now=new Date('2026-12-03T10:00:00Z'),state=initialState();
 recordFailure(state,'auth',{status:401,code:'ACCOUNT_LIMIT',retryable:true},{now});
 assert.equal(state.retries.auth.kind,'attention');assert.equal(state.retries.auth.nextAt,null);
 recordFailure(state,'daily',{status:403,reason:'quotaExceeded'},{now});
 assert.equal(state.retries.daily.kind,'daily-limit');assert.equal(state.retries.daily.nextAt,'2026-12-04T08:03:00.000Z');
 recordFailure(state,'rate',{status:403,reason:'rateLimitExceeded'},{now});
 assert.equal(state.retries.rate.kind,'retry');assert.ok(Date.parse(state.retries.rate.nextAt)>=+now+61000);
});
