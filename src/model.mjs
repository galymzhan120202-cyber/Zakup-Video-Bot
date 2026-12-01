import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {loadImage} from '@napi-rs/canvas';
import {makeCaptionTiming,validateCaptionTiming} from './caption-timing.mjs';

export const ROOT=fileURLToPath(new URL('../',import.meta.url));
export const digest=data=>createHash('sha256').update(data).digest('hex');
const text=(value,label,max=500)=>{if(typeof value!=='string'||!value.trim()||value.length>max)throw new Error('Invalid '+label);};
export function validateCatalog(catalog){
 if(catalog.version!==1||!Array.isArray(catalog.topics)||!catalog.topics.length)throw new Error('Empty or invalid catalog');
 const ids=new Set();
 for(const t of catalog.topics){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.id)||ids.has(t.id))throw new Error('Invalid/duplicate topic');
  ids.add(t.id);
  if(!['kk','ru'].includes(t.language))throw new Error('Unsupported language');
  text(t.title,'title',100);text(t.description,'description',1500);
  if(!Array.isArray(t.tags)||t.tags.some(x=>typeof x!=='string'||!x||x.length>50))throw new Error('Invalid tags');
  if(!t.sourceRefs?.length||t.sourceRefs.some(x=>typeof x!=='string'||!x))throw new Error('Sources required');
  if(!Array.isArray(t.scenes)||t.scenes.length<2||t.scenes.length>8||t.scenes.at(-1).kind!=='cta')throw new Error('Final CTA required');
  for(const s of t.scenes){
   if(!['hook','feature','cta'].includes(s.kind)||!['catalog','compare','cart','delivery','location','cta'].includes(s.visual))throw new Error('Invalid scene');
   for(const key of ['label','headline','body','narration'])text(s[key],key,key==='narration'?300:160);
   if(!Number.isFinite(s.duration)||s.duration<2||s.duration>20)throw new Error('Invalid duration');
   if(s.asset!==undefined&&!['cement','putty','glue'].includes(s.asset))throw new Error('Unknown product asset');
   if(s.captionTiming)validateCaptionTiming(s.captionTiming,s.narration,s.speechDuration||s.duration);
  }
  if(t.scenes.reduce((n,s)=>n+s.duration,0)>90)throw new Error('Video exceeds 90 seconds');
 }
 return catalog;
}
export function validateChannels(c){
 if(c.version!==1||typeof c.publishingEnabled!=='boolean')throw new Error('Invalid channels config');
 const hosts={instagram:['instagram.com','www.instagram.com'],tiktok:['tiktok.com','www.tiktok.com'],youtube:['youtube.com','www.youtube.com']};
 for(const [k,allowed] of Object.entries(hosts)){
  if(typeof c[k]!=='string')throw new Error('Invalid '+k+' link');
  if(c[k]){const u=new URL(c[k]);if(u.protocol!=='https:'||!allowed.includes(u.hostname)||u.username||u.password)throw new Error('Invalid '+k+' link');}
 }
 if(new URL(c.website).origin!=='https://prozakup.com.kz')throw new Error('Unexpected website');
 return c;
}
export async function loadProject(){
 const catalog=validateCatalog(JSON.parse(await fs.readFile(path.join(ROOT,'content/stories.json'),'utf8')));
 const theme=JSON.parse(await fs.readFile(path.join(ROOT,'config/brand.json'),'utf8'));
 const channels=validateChannels(JSON.parse(await fs.readFile(path.join(ROOT,'config/channels.json'),'utf8')));
 const base=path.join(ROOT,'config');
 for(const c of Object.values(theme.colors))if(!/^#[a-f0-9]{6}$/i.test(c))throw new Error('Invalid brand color');
 const manifest=JSON.parse(await fs.readFile(path.join(ROOT,'assets/manifest.json'),'utf8'));
 const visualAssets=new Map([['logo',await loadImage(path.resolve(base,theme.logo))]]);
 for(const a of manifest.assets){
  const bytes=await fs.readFile(path.join(ROOT,a.file));
  if(digest(bytes)!==a.sha256)throw new Error('Visual checksum mismatch: '+a.id);
  visualAssets.set(a.id,await loadImage(bytes));
 }
 for(const t of catalog.topics)for(const s of t.scenes)if(s.asset&&!visualAssets.has(s.asset))throw new Error('Missing visual asset: '+s.asset);
 return {catalog,theme,channels,fontPath:path.resolve(base,theme.font.file),musicPath:path.resolve(base,theme.music.file),visualAssets};
}
export function createTimeline(topic,fps=30){
 if(!Number.isInteger(fps)||fps<8||fps>60)throw new Error('FPS must be 8–60');
 let frame=0;const scenes=topic.scenes.map((s,index)=>{const startFrame=frame;frame+=Math.round(s.duration*fps);return {...s,index,startFrame,endFrame:frame,start:startFrame/fps,end:frame/fps};});
 return {scenes,frames:frame,duration:frame/fps,fps};
}
export function captionCues(timeline){
 return timeline.scenes.flatMap(s=>{
  const duration=Math.min(s.speechDuration||s.duration,s.end-s.start);
  const timing=s.captionTiming?validateCaptionTiming(s.captionTiming,s.narration,duration):makeCaptionTiming(s.narration,duration);
  return timing.cues.map(c=>({...c,start:c.start+s.start,end:c.end+s.start}));
 });
}
const stamp=t=>{const ms=Math.round(t*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');};
export function subtitles(timeline){return captionCues(timeline).map((c,i)=>(i+1)+'\n'+stamp(c.start)+' --> '+stamp(c.end)+'\n'+c.text+'\n').join('\n');}
export function fingerprint(topic,theme){
 const clean=structuredClone(topic);
 for(const s of clean.scenes){delete s.captionTiming;delete s.speechDuration;s.duration=0;}
 return digest(JSON.stringify({topic:clean,theme}));
}
export function metadata(topic,theme,timeline,extra={}){
 const appLinks='\nApp Store: '+theme.apps.ios+'\nGoogle Play: '+theme.apps.android;
 const description=topic.description+'\n\n'+(topic.language==='kk'?'Сайт: ':'Сайт: ')+theme.website+appLinks+'\n\n'+topic.tags.map(x=>'#'+x.replace(/\s/g,'')).join(' ');
 return {topicId:topic.id,title:topic.title,description,language:topic.language,tags:topic.tags,categoryId:'22',madeForKids:false,sources:topic.sourceRefs,links:{website:theme.website,...theme.apps},fingerprint:fingerprint(topic,theme),durationSeconds:timeline.duration,fps:timeline.fps,scenes:timeline.scenes.map(({start,end,narration})=>({start,end,narration})),...extra};
}
