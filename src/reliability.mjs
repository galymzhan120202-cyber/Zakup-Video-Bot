import {createHash} from 'node:crypto';
export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const transient=status=>status===408||status===429||status>=500&&status<=599;
export const networkError=service=>Object.assign(new Error(service+' connection interrupted; saved work is retained'),{code:'NETWORK',retryable:true});
export function retryAfterMs(headers,data={},now=Date.now()){
 const value=headers?.get?.('retry-after'),numeric=value==null?NaN:Number(value);
 const header=value==null?0:Number.isFinite(numeric)?numeric*1000:Date.parse(value)-now;
 const details=data?.error?.details||data?.details||[];
 const delays=Array.isArray(details)?details.map(d=>{
  const v=d.retryDelay;
  if(typeof v==='string'&&/^\d+(?:\.\d+)?s$/.test(v))return parseFloat(v)*1000;
  if(v&&typeof v==='object')return Number(v.seconds||0)*1000+Number(v.nanos||0)/1e6;
  return 0;
 }):[];
 return Math.max(0,...[header,...delays].filter(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER));
}
export async function httpError(response,service,now=Date.now()){
 const raw=await response.clone().text().catch(()=>''),data=(()=>{try{return JSON.parse(raw);}catch{return {};}})();
 const message=String(data?.error?.message||'')+' '+JSON.stringify(data?.error?.details||[]);
 const daily=response.status===429&&/per[ _-]?day|daily|requestsperday/i.test(message);
 const unavailableQuota=/limit:\s*0|billing|egress is over the account limit/i.test(message+' '+raw.slice(0,300));
 return Object.assign(new Error(service+' HTTP '+response.status+'; saved work is retained'),{
  status:response.status,code:daily?'PROVIDER_DAILY_QUOTA':unavailableQuota?'ACCOUNT_LIMIT':response.status===429?'QUOTA':response.status>=500?'PROVIDER_UNAVAILABLE':'HTTP_ERROR',
  retryable:transient(response.status),retryAfterMs:retryAfterMs(response.headers,data,now)
 });
}
export async function fetchOnce(url,options={},fetcher=fetch,service='Provider'){
 try{return await fetcher(url,options);}catch(error){
  if(options.signal?.aborted&&options.signal.reason?.name==='AbortError')throw options.signal.reason;
  throw networkError(service);
 }
}
// Only wrap operations known to be read-only. Never wrap post creation or upload initiation.
export async function readWithRetry(operation,{attempts=3,waiter=sleep,random=Math.random,maxWaitMs=10000,service='Provider'}={}){
 for(let attempt=0;;attempt++){
  let error;
  try{
   const response=await operation();
   if(!transient(response.status))return response;
   error=await httpError(response,service);
  }catch(e){error=e instanceof TypeError||e?.name==='TimeoutError'?networkError(service):e;}
  if(!(error.retryable||transient(error.status))||attempt+1>=attempts)throw error;
  const delay=Math.max(1000*2**attempt*(1+.2*random()),error.retryAfterMs||0);
  if(delay>maxWaitMs)throw error; // persist a cooldown instead of holding a runner indefinitely
  await waiter(delay);
 }
}
function parts(date,timeZone){
 return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
}
export function quotaDay(date=new Date()){
 const p=parts(date,'America/Los_Angeles');return p.year+'-'+p.month+'-'+p.day;
}
export function nextQuotaReset(date=new Date()){
 const day=quotaDay(date),tomorrow=new Date(Date.parse(day+'T00:00:00Z')+86400000);
 const target=Date.UTC(tomorrow.getUTCFullYear(),tomorrow.getUTCMonth(),tomorrow.getUTCDate(),0,3);
 let guess=target;
 for(let i=0;i<4;i++){
  const p=parts(new Date(guess),'America/Los_Angeles');
  const actual=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
  guess+=target-actual;
 }
 return new Date(guess).toISOString();
}
const utcDay=date=>date.toISOString().slice(0,10);
export function retryAllowed(record,now=new Date()){
 if(!record)return true;
 if(record.kind==='attention')return false;
 if(typeof record.nextAt!=='string'||!Number.isFinite(Date.parse(record.nextAt)))throw new Error('Invalid saved retry deadline; refusing to reset');
 return +now>=Date.parse(record.nextAt);
}
export function recordFailure(state,key,error,{now=new Date(),maxAttempts=6}={}){
 state.retries||={};
 const old=state.retries[key],day=utcDay(now),attempts=old?.day===day?old.attempts+1:1;
 if(!Number.isSafeInteger(attempts)||attempts<1)throw new Error('Invalid retry history');
 const providerDaily=error.reason==='quotaExceeded'||error.reason==='dailyLimitExceeded';
 const providerRate=error.reason==='rateLimitExceeded'||error.reason==='userRateLimitExceeded';
 const permanent=[400,401,402,403,404,422].includes(error.status)&&!providerDaily&&!providerRate;
 const retryable=providerDaily||providerRate||error.retryable||transient(error.status)||['NETWORK','DAILY_BUDGET','RUN_BUDGET','PROVIDER_DAILY_QUOTA','ACCOUNT_LIMIT'].includes(error.code);
 const attention=permanent||['UPLOAD_UNCERTAIN','UPLOAD_EXPIRED','PUBLICATION_MISSED','BUFFER_UNCERTAIN','NO_KEY'].includes(error.code)||!retryable;
 let kind=attention?'attention':'retry',nextAt=null;
 if(!attention){
  const seed=parseInt(createHash('sha256').update(key+day+attempts).digest('hex').slice(0,8),16)/0xffffffff;
  let delay=Math.min(3600000,60000*2**Math.min(attempts-1,12)*(1+.2*seed));
  if(error.status===429||providerRate)delay=Math.max(delay,61000);
  if(error.code==='ACCOUNT_LIMIT')delay=Math.max(delay,3600000);
  if(providerDaily||error.code==='PROVIDER_DAILY_QUOTA'||error.code==='DAILY_BUDGET'){kind='daily-limit';delay=Math.max(delay,Date.parse(error.nextAt||nextQuotaReset(now))-+now);}
  if(attempts>=maxAttempts){kind='attempt-limit';delay=Math.max(delay,Date.parse(day+'T00:00:00Z')+86400000+180000-+now);}
  delay=Math.max(delay,Number(error.retryAfterMs)||0);
  if(Number.isFinite(+now+delay)&&+now+delay<=8640000000000000)nextAt=new Date(+now+delay).toISOString();else kind='attention';
 }
 const record={kind,nextAt,day,attempts,status:Number(error.status)||0,code:error.code||'REVIEW_REQUIRED'};
 state.retries[key]=record;return record;
}
export async function guardedRun({state,key,save,work,now=()=>new Date(),review=false}){
 if(!retryAllowed(state.retries?.[key],now())&&!(review&&state.retries?.[key]?.kind==='attention'))return {waiting:true,retry:state.retries[key]};
 try{const result=await work();if(state.retries?.[key]){delete state.retries[key];await save();}return {waiting:false,result};}
 catch(error){recordFailure(state,key,error,{now:now()});await save();throw error;}
}
// One persistent cap shared by all TTS entrypoints, including failed requests.
export function createVoiceGuard({state,save,limit=8,now=()=>new Date(),waiter=sleep,minIntervalMs=61000}){
 if(!Number.isInteger(limit)||limit<1||limit>24)throw new Error('Invalid daily request budget');
 return async()=>{
  const current=now(),day=quotaDay(current);
  if(!state.ttsBudget){
   const next=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
   const legacy=(state.requestsByDay?.[day]||0)+(state.requestsByDay?.[next]||0);
   state.ttsBudget={version:1,days:{[day]:legacy},lastAt:null};
  }
  const ledger=state.ttsBudget;
  if(ledger.version!==1||!ledger.days||Object.values(ledger.days).some(n=>!Number.isSafeInteger(n)||n<0)||ledger.lastAt&&!Number.isFinite(Date.parse(ledger.lastAt)))throw new Error('Invalid TTS budget; refusing to reset');
  let currentDay=quotaDay(now()),used=ledger.days[currentDay]||0;
  if(used>=limit)throw Object.assign(new Error('Configured daily TTS cap reached'),{code:'DAILY_BUDGET',nextAt:nextQuotaReset(now())});
  while(ledger.lastAt&&Date.parse(ledger.lastAt)+minIntervalMs>+now())await waiter(Math.min(30000,Date.parse(ledger.lastAt)+minIntervalMs-+now()));
  currentDay=quotaDay(now());used=ledger.days[currentDay]||0;
  if(used>=limit)throw Object.assign(new Error('Configured daily TTS cap reached'),{code:'DAILY_BUDGET',nextAt:nextQuotaReset(now())});
  ledger.days[currentDay]=used+1;ledger.lastAt=now().toISOString();
  await save(); // a failed checkpoint prevents the HTTP request
 };
}
