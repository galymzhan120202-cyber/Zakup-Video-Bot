import {fetchOnce,httpError,readWithRetry} from '../reliability.mjs';
import fs from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {stateKey,sealState,openState} from './crypto.mjs';
import {readJSON,writeJSON,assert} from './util.mjs';
const TAG='zakup-social-state-v1',PREFIX='zakup-social-';
export function validateState(state,repo){
 assert(state?.version===1&&state.repository===repo&&state.jobs&&typeof state.jobs==='object'&&!Array.isArray(state.jobs),'Invalid social state; refusing to reset history');
 for(const [hash,job]of Object.entries(state.jobs))assert(/^[a-f0-9]{64}$/.test(hash)&&job.sha256===hash,'Invalid social job checksum');
 return state;
}
// Only two explicitly named files are included. Generation archives never see secrets.
export class RemoteState{
 constructor({repo,token=process.env.GH_TOKEN||process.env.GITHUB_TOKEN,key=process.env.ZAKUP_STATE_KEY,fetcher=fetch}){
  assert(/^[\w.-]+\/[\w.-]+$/.test(repo)&&token,'GitHub repository/token missing');
  Object.assign(this,{repo,token,key:stateKey(key),fetcher,base:'https://api.github.com/repos/'+repo});
 }
 async request(url,{method='GET',json,bytes,binary=false,missing=false}={}){
  assert(['api.github.com','uploads.github.com'].includes(new URL(url).hostname),'Invalid state endpoint');
  const operation=()=>fetchOnce(url,{method,headers:{Authorization:'Bearer '+this.token,Accept:binary?'application/octet-stream':'application/vnd.github+json',...(json?{'Content-Type':'application/json'}:{}),...(bytes?{'Content-Type':'application/octet-stream'}:{})},body:bytes||(json?JSON.stringify(json):undefined),signal:AbortSignal.timeout(60000)},this.fetcher,'GitHub social state');
  const res=method==='GET'?await readWithRetry(operation,{service:'GitHub social state'}):await operation();
  if(missing&&res.status===404)return null;
  if(!res.ok)throw await httpError(res,'GitHub social state');
  return res.status===204?null:binary?Buffer.from(await res.arrayBuffer()):res.json();
 }
 async list(){
  const all=[];
  for(let page=1;page<=20;page++){
   const rows=await this.request(this.base+'/releases/'+this.release.id+'/assets?per_page=100&page='+page);
   all.push(...rows.filter(a=>a.name.startsWith(PREFIX)&&a.name.endsWith('.bin')&&a.state==='uploaded'));
   if(rows.length<100)return all.sort((a,b)=>b.id-a.id);
  }
  throw new Error('Too many social checkpoints');
 }
 async restore({initialize=false}={}){
  this.release=await this.request(this.base+'/releases/tags/'+TAG,{missing:true});
  if(!this.release){
   assert(initialize,'Social history absent; explicitly initialize once');
   this.release=await this.request(this.base+'/releases',{method:'POST',json:{tag_name:TAG,name:'Zakup encrypted social state',body:'AES-256-GCM social receipts and OAuth state. Keep this release and the separate ZAKUP_STATE_KEY.',prerelease:true,make_latest:'false'}});
   const state={version:1,repository:this.repo,jobs:{}};await this.save(state);return state;
  }
  const snapshots=await this.list();assert(snapshots.length,'Social checkpoint missing; restore backup, do not reset');
  const payload=openState(await this.request(this.base+'/releases/assets/'+snapshots[0].id,{binary:true}),this.key,this.repo);
  const state=validateState(payload.state,this.repo);
  // Always replace a local token with the newest encrypted checkpoint, never an old bootstrap secret.
  if(payload.youtubeToken)await writeJSON('.state/youtube-token.json',payload.youtubeToken);
  return state;
 }
 async save(state){
  validateState(state,this.repo);
  const bytes=sealState({state,youtubeToken:await readJSON('.state/youtube-token.json',null)},this.key,this.repo);
  const name=PREFIX+Date.now()+'-'+randomUUID()+'.bin';
  const receipt=await this.request(this.release.upload_url.split('{')[0]+'?name='+name,{method:'POST',bytes});
  assert(receipt.state==='uploaded'&&receipt.size===bytes.length,'Unconfirmed checkpoint; publication stopped');
  assert(!receipt.digest||receipt.digest==='sha256:'+createHash('sha256').update(bytes).digest('hex'),'Checkpoint checksum mismatch');
  await writeJSON('.state/social.json',state);
  // Immutable snapshots avoid delete-before-upload windows. Retain two confirmed versions.
  for(const old of (await this.list()).slice(2))try{await this.request(this.base+'/releases/assets/'+old.id,{method:'DELETE'});}catch{}
 }
}
export async function installSecrets(env=process.env){
 for(const [name,file]of [['YOUTUBE_CLIENT_JSON_B64','.secrets/youtube-client.json'],['YOUTUBE_TOKEN_JSON_B64','.state/youtube-token.json']]){
  if(!env[name]||await fs.access(file).then(()=>true,()=>false))continue;
  let data;try{data=JSON.parse(Buffer.from(env[name],'base64').toString());}catch{throw new Error('Invalid '+name);}
  await writeJSON(file,data);
 }
}
