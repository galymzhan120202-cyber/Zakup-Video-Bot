import {fetchOnce,httpError,readWithRetry,retryAfterMs} from '../reliability.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';


// Platforms such as Threads/TikTok collapse line breaks after publication; the words must still match exactly.
export const sameCaption=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.replace(/\s+/g,' ').trim()===b.replace(/\s+/g,' ').trim();
const fields='id channelId status text dueAt externalLink sentAt schedulingType';
export class BufferClient {
  constructor(token,fetcher=fetch,{waiter,random}={}){Object.assign(this,{token,fetcher,waiter,random});}
  async query(query,variables={}) {
    if(!this.token)throw new Error('BUFFER_API_TOKEN is missing');
    const readonly=/^\s*(?:query\b|\{)/.test(query)&&! /\bmutation\b/.test(query);
    const operation=async()=>{
      const response=await fetchOnce('https://api.buffer.com',{method:'POST',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),redirect:'error',signal:AbortSignal.timeout(60000)},this.fetcher,'Buffer');
      this.rateLimits=Object.fromEntries([...response.headers].filter(([k])=>/^x-ratelimit-(limit|remaining|reset)$/i.test(k)));
      if(!response.ok)throw await httpError(response,'Buffer');
      const result=await response.json();
      if(result.errors?.length){
        const limited=result.errors.some(e=>e.extensions?.code==='RATE_LIMIT_EXCEEDED');
        throw Object.assign(new Error('Buffer rejected GraphQL request'),{status:limited?429:400,retryAfterMs:retryAfterMs(response.headers),retryable:limited});
      }
      return {status:200,data:result.data};
    };
    // Only read queries may repeat. A mutation result can be lost after success.
    return (readonly?await readWithRetry(operation,{service:'Buffer',waiter:this.waiter,random:this.random}):await operation()).data;
  }

  async channels(){return (await this.query('{account {organizations {id name}}}')).account.organizations;}
  async channel(id){return (await this.query('query($input:ChannelInput!){channel(input:$input){id name service organizationId scopes allowedActions isDisconnected isLocked isQueuePaused metadata {__typename ... on InstagramMetadata {defaultToReminders}}}}',{input:{id}})).channel;}
  async get(id){return (await this.query(`query($input:PostInput!){post(input:$input){${fields}}}`,{input:{id}})).post;}
  async getDetails(id){return (await this.query(`query($input:PostInput!){post(input:$input){${fields} error {message supportUrl} metadata {__typename ... on InstagramPostMetadata {collaborators type shouldShareToFeed}}}}`,{input:{id}})).post;}
  async findPosts(organizationId,channelId,text,dueAt){
    let after=null;const matches=[];
    for(let page=0;page<100;page++){
      const result=(await this.query(`query($input:PostsInput!,$after:String){posts(input:$input,first:100,after:$after){edges{node{${fields}}}pageInfo{hasNextPage endCursor}}}`,{input:{organizationId,filter:{channelIds:[channelId]}},after})).posts;
      matches.push(...(result.edges||[]).map(e=>e.node).filter(p=>p.channelId===channelId&&sameCaption(p.text,text)&&Date.parse(p.dueAt)===Date.parse(dueAt)));
      if(!result.pageInfo.hasNextPage)return matches;
      after=result.pageInfo.endCursor;
    }
    throw new Error('Buffer history too large; operator reconciliation required');
  }
  async create(input){
    const result=(await this.query(`mutation($input:CreatePostInput!){createPost(input:$input){__typename ... on PostActionSuccess {post {${fields}}} ... on MutationError {message}}}`,{input})).createPost;
    if(!result.post)throw new Error('Buffer createPost rejected: '+result.__typename);
    return result.post;
  }
}

export function uploadSignature(params,secret){return createHash('sha1').update(Object.keys(params).sort().map(k=>k+'='+params[k]).join('&')+secret).digest('hex');}
export async function uploadVideo(file,credentials,{fetcher=fetch,expectedHash}={}) {
  const {cloudName,cloudKey,cloudSecret}=credentials;
  if(!/^[a-z0-9_-]+$/i.test(cloudName||'')||!cloudKey||!cloudSecret)throw new Error('Cloudinary credentials are missing');
  const bytes=await fs.readFile(file),sha256=createHash('sha256').update(bytes).digest('hex');
  if(expectedHash&&expectedHash!==sha256)throw new Error('Video checksum mismatch');
  if(bytes.length>100*1024*1024)throw new Error('Video exceeds the configured 100 MB limit');
  const publicId='zakup/'+sha256;
  const params={public_id:publicId,timestamp:String(Math.floor(Date.now()/1000)),overwrite:'false'};
  const body=new FormData();for(const [key,value] of Object.entries(params))body.set(key,value);
  body.set('api_key',cloudKey);body.set('signature',uploadSignature(params,cloudSecret));body.set('file',new Blob([bytes],{type:'video/mp4'}),'video.mp4');
  const response=await fetchOnce('https://api.cloudinary.com/v1_1/'+cloudName+'/video/upload',{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(120000)},fetcher,'Cloudinary');
  if(!response.ok)throw await httpError(response,'Cloudinary');
  const result=await response.json();
  if(result.public_id!==publicId||!result.secure_url?.startsWith('https://res.cloudinary.com/'+cloudName+'/video/upload/'))throw new Error('Unexpected Cloudinary upload receipt');
  return {url:result.secure_url,publicId,sha256,bytes:bytes.length};
}
