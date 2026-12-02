import {BufferClient} from './buffer.mjs';
import {assertAutomaticChannel} from './capabilities.mjs';
import {fetchOnce,readWithRetry,httpError} from '../reliability.mjs';
import {assert} from './util.mjs';
export function quotaFailure(message,waitMs=30*60000){
 return Object.assign(new Error(message),{status:429,code:'ACCOUNT_LIMIT',retryable:true,retryAfterMs:Math.max(61000,waitMs)});
}
export function assertPostingRoom(rows,ids,needed=1){
 assert(Number.isInteger(needed)&&needed>0,'Invalid posting allowance');
 for(const id of ids){
  const r=rows.find(x=>x.channelId===id);
  assert(r&&Number.isInteger(r.sent)&&Number.isInteger(r.scheduled),'Missing daily posting limit');
  if(r.isAtLimit||(r.limit!==null&&r.sent+r.scheduled+needed>r.limit))throw quotaFailure('Daily posting limit reached',3600000);
 }
}
export async function checkPublishingLimits(cfg,publishAt,{client=new BufferClient(cfg.credentials.bufferToken),needed=1,fetcher=fetch}={}){
 const channels=[];
 for(const [platform,id]of Object.entries(cfg.buffer.channels)){
  const c=await client.channel(id);assertAutomaticChannel(c,{platform});channels.push(c);
 }
 assert(channels.length===3,'Daily publishing requires Instagram, TikTok and Threads');
 assert(new Set(channels.map(c=>c.organizationId)).size===1,'Buffer channels must share one organization');
 const organizations=(await client.query('{account {organizations {id channelCount limits {channels scheduledPosts}}}}')).account.organizations;
 const org=organizations.find(o=>o.id===channels[0].organizationId);
 assert(org&&org.channelCount<=org.limits.channels,'Buffer channel allowance exceeded');
 const daily=(await client.query('query($input:DailyPostingLimitsInput!){dailyPostingLimits(input:$input){channelId isAtLimit limit scheduled sent}}',{input:{channelIds:channels.map(c=>c.id),date:publishAt}})).dailyPostingLimits;
 assertPostingRoom(daily,channels.map(c=>c.id),needed);
 const queue=[];
 // Ten is a conservative cap even when this organization has a paid plan.
 const cap=Math.min(10,org.limits.scheduledPosts>0?org.limits.scheduledPosts:10);
 for(const c of channels){
  const result=(await client.query('query($input:PostsInput!){posts(input:$input,first:10){edges{node{id}}pageInfo{hasNextPage}}}',{input:{organizationId:c.organizationId,filter:{channelIds:[c.id],status:['scheduled','sending','needs_approval']}}})).posts;
  const count=result.edges.length;
  if(result.pageInfo.hasNextPage||count+needed>cap)throw quotaFailure('Buffer queue has insufficient capacity: '+c.service);
  queue.push({platform:c.service,count,cap});
 }
 const remaining=Number(client.rateLimits?.['x-ratelimit-remaining']);
 if(Number.isFinite(remaining)&&remaining<20){
  const reset=Number(client.rateLimits?.['x-ratelimit-reset'])*1000;
  throw quotaFailure('Buffer API allowance is too low to complete a publication safely',Number.isFinite(reset)?Math.max(3600000,reset-Date.now()+60000):3600000);
 }
 const {cloudName,cloudKey,cloudSecret}=cfg.credentials;
 assert(/^[a-z0-9_-]+$/i.test(cloudName||'')&&cloudKey&&cloudSecret,'Cloudinary credentials missing');
 const response=await readWithRetry(()=>fetchOnce('https://api.cloudinary.com/v1_1/'+cloudName+'/usage',{headers:{Authorization:'Basic '+Buffer.from(cloudKey+':'+cloudSecret).toString('base64')},redirect:'error',signal:AbortSignal.timeout(60000)},fetcher,'Cloudinary'),{service:'Cloudinary'});
 if(!response.ok)throw await httpError(response,'Cloudinary');
 const data=await response.json(),cloudinary={};
 for(const key of ['credits','storage','bandwidth','transformations','requests']){
  const x=data[key];if(!x||typeof x!=='object')continue;
  cloudinary[key]=Object.fromEntries(['usage','limit','used_percent','credits_usage'].filter(k=>typeof x[k]==='number').map(k=>[k,x[k]]));
  if(typeof x.limit==='number'&&x.limit>0&&typeof x.usage==='number'&&x.usage>=x.limit*.95)throw quotaFailure('Cloudinary '+key+' is above the 95% safety threshold',24*3600000);
 }
 assert(Object.keys(cloudinary).length,'Cloudinary usage was not returned');
 return {checkedAt:new Date().toISOString(),publishAt,needed,buffer:{channelCount:org.channelCount,channelLimit:org.limits.channels,queue,daily,apiHeaders:client.rateLimits||{}},cloudinary};
}
