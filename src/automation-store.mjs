import {selectVoiceCache} from './voice-cache.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {zipSync,unzipSync} from 'fflate';
import {initialState,validateState,saveJSON} from './production.mjs';
import {fetchOnce,httpError,readWithRetry} from './reliability.mjs';
const TAG='automation-state',PREFIX='automation-state-',LEGACY='automation-state.zip';
const audioName=/^[a-f0-9]{64}\.wav$/;
export class AutomationStore{
 constructor({repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,fetcher=fetch,waiter}={}){
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo||'')||!token)throw new Error('Automation checkpoint repository/token missing');
  Object.assign(this,{repo,token,fetcher,waiter,base:'https://api.github.com/repos/'+repo});
 }
 async request(url,{method='GET',json,bytes,binary=false,missing=false}={}){
  if(!['api.github.com','uploads.github.com'].includes(new URL(url).hostname))throw new Error('Invalid checkpoint endpoint');
  const operation=()=>fetchOnce(url,{method,headers:{Authorization:'Bearer '+this.token,Accept:binary?'application/octet-stream':'application/vnd.github+json',...(json?{'Content-Type':'application/json'}:{}),...(bytes?{'Content-Type':'application/zip'}:{})},body:bytes||(json?JSON.stringify(json):undefined),signal:AbortSignal.timeout(60000)},this.fetcher,'GitHub checkpoint');
  const response=method==='GET'?await readWithRetry(operation,{service:'GitHub checkpoint',waiter:this.waiter}):await operation();
  if(missing&&response.status===404)return null;
  if(!response.ok)throw await httpError(response,'GitHub checkpoint');
  return response.status===204?null:binary?Buffer.from(await response.arrayBuffer()):response.json();
 }
 async locate(){this.release=await this.request(this.base+'/releases/tags/'+TAG,{missing:true});return this.release;}
 async snapshots(){
  const all=[];
  for(let page=1;page<=20;page++){
   const rows=await this.request(this.base+'/releases/'+this.release.id+'/assets?per_page=100&page='+page);
   all.push(...rows.filter(a=>(a.name===LEGACY||a.name.startsWith(PREFIX)&&a.name.endsWith('.zip'))&&a.state==='uploaded'));
   if(rows.length<100)return all.sort((a,b)=>b.id-a.id);
  }
  throw new Error('Too many automation checkpoints; review retention');
 }
 async restore({stateFile='.automation/state.json',voiceDir='.cache/voice'}={}){
  await this.locate();
  let state;
  if(!this.release)state=initialState();
  else{
   const snapshots=await this.snapshots();
   if(!snapshots.length)throw new Error('Automation history missing; refusing to reset');
   const latest=snapshots[0];
   if(latest.size>300*1024*1024)throw new Error('Automation checkpoint too large');
   const bytes=await this.request(this.base+'/releases/assets/'+latest.id,{binary:true});
   if(latest.digest&&latest.digest!=='sha256:'+createHash('sha256').update(bytes).digest('hex'))throw new Error('Automation checkpoint checksum mismatch');
   let total=0;
   const files=unzipSync(bytes,{filter:f=>{
    total+=f.originalSize;
    if(total>300*1024*1024||f.originalSize>32*1024*1024)throw new Error('Automation checkpoint exceeds size limit');
    return f.name==='state.json'||f.name.startsWith('voice/')&&audioName.test(f.name.slice(6));
   }});
   if(!files['state.json'])throw new Error('Automation history missing; refusing to reset');
   state=validateState(JSON.parse(new TextDecoder().decode(files['state.json'])));
   await fs.mkdir(voiceDir,{recursive:true});
   for(const [name,data]of Object.entries(files))if(name.startsWith('voice/'))await fs.writeFile(path.join(voiceDir,name.slice(6)),data);
  }
  await saveJSON(stateFile,state);return state;
 }
 async save(state,{voiceDir='.cache/voice'}={}){
  validateState(state);
  if(!this.release)await this.locate();
  if(!this.release)this.release=await this.request(this.base+'/releases',{method:'POST',json:{tag_name:TAG,name:'Zakup automation state',body:'Immutable generation checkpoints and narration. No credentials. Keep this history.',make_latest:'false'}});
  const names=await fs.readdir(voiceDir).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
  const entries=await Promise.all(names.filter(n=>audioName.test(n)).map(async name=>({name,size:(await fs.stat(path.join(voiceDir,name))).size})));
  const selected=selectVoiceCache(entries,state.voiceCacheOrder||[]);
  state.voiceCacheOrder=selected.names;
  const files={'state.json':new TextEncoder().encode(JSON.stringify(state))};
  let size=files['state.json'].length;
  for(const name of selected.names){
   const bytes=await fs.readFile(path.join(voiceDir,name));size+=bytes.length;
   if(bytes.length>32*1024*1024||size>300*1024*1024)throw new Error('Narration checkpoint is too large; archive old cache before continuing');
   files['voice/'+name]=new Uint8Array(bytes);
  }
  const bytes=Buffer.from(zipSync(files)),name=PREFIX+Date.now()+'-'+randomUUID()+'.zip';
  const receipt=await this.request(this.release.upload_url.split('{')[0]+'?name='+name,{method:'POST',bytes});
  if(receipt.state!=='uploaded'||receipt.size!==bytes.length||receipt.digest&&receipt.digest!=='sha256:'+createHash('sha256').update(bytes).digest('hex'))throw new Error('Unconfirmed automation checkpoint; generation stopped');
  // Upload and confirm first. Never delete the only good checkpoint.
  try{for(const old of (await this.snapshots()).slice(2))await this.request(this.base+'/releases/assets/'+old.id,{method:'DELETE'});}catch{}
 }
}
