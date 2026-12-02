import {assertDriverAdvice} from './content-policy.mjs';
import {featureDetails} from './feature-details.mjs';
import {buildTopicDescription} from './descriptions.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {loadImage} from '@napi-rs/canvas';
import {digest,validateCatalog} from './model.mjs';

export const RENDER_VERSION='zakup-auto-v4';
export const ROTATION=[['buyer','kk'],['seller','kk'],['driver','kk'],['buyer','ru'],['seller','ru'],['driver','ru'],['buyer','kk'],['buyer','ru']];
export const initialState=()=>({version:1,cursor:0,completed:{},pending:null,requestsByDay:{}});
export function validateState(state){
 if(state?.version!==1||!Number.isSafeInteger(state.cursor)||state.cursor<0||!state.completed||typeof state.completed!=='object'||Array.isArray(state.completed)||!state.requestsByDay||typeof state.requestsByDay!=='object'||Array.isArray(state.requestsByDay)||Object.values(state.requestsByDay).some(n=>!Number.isSafeInteger(n)||n<0))throw new Error('Invalid automation state; refusing to reset history');
 if(state.pending?.retryAfter&&!Number.isFinite(Date.parse(state.pending.retryAfter)))throw new Error('Invalid retry deadline; refusing to reset history');
 return state;
}
export function productionKey(topic,hook,version=RENDER_VERSION){
 return digest(JSON.stringify([version,topic.id,hook.id,topic.scenes,topic.visual,hook,process.env.GEMINI_TTS_MODEL||'gemini-3.8-flash-tts',process.env.GEMINI_VOICE||'Kore']));
}
export function chooseCandidate(topics,state,{topicId='auto',hookId='auto',language='auto'}={}){
 validateState(state);
 if(!['auto','kk','ru'].includes(language))throw new Error('Unsupported production language');
 if(state.pending){
  const topic=topics.find(t=>t.id===state.pending.topicId),hook=topic?.hooks.find(h=>h.id===state.pending.hookId);
  if(!topic||!hook||![productionKey(topic,hook),productionKey(topic,hook,'zakup-auto-v3'),productionKey(topic,hook,'zakup-auto-v2'),productionKey(topic,hook,'zakup-auto-v1')].includes(state.pending.key))throw new Error('Pending source changed; review automation/state.json before resuming');
  if(language!=='auto'&&topic.language!==language)throw Object.assign(new Error('Saved narration belongs to '+topic.language+'; waiting for its matching language slot'),{code:'LANGUAGE_PENDING'});
  if(topicId!=='auto'&&topicId!==topic.id)throw new Error('Finish pending topic first: '+topic.id);
  return {topic,hook,key:productionKey(topic,hook)};
 }
 const requested=topicId==='auto'?topics:topics.filter(t=>t.id===topicId);
 if(!requested.length)throw new Error('Unknown production topic '+topicId);
 const allowed=requested.filter(t=>language==='auto'||t.language===language);
 const candidates=[];
 // Every base script gets its first hook before cycling through alternative hooks.
 for(let i=0;i<12;i++)for(const topic of allowed){
  const hook=topic.hooks[i];
  if(!hook||(hookId!=='auto'&&hook.id!==hookId))continue;
  const key=productionKey(topic,hook);
  if(![key,productionKey(topic,hook,'zakup-auto-v3'),productionKey(topic,hook,'zakup-auto-v2'),productionKey(topic,hook,'zakup-auto-v1')].some(k=>state.completed[k]))candidates.push({topic,hook,key});
 }
 if(!candidates.length)return null;
 if(topicId!=='auto')return candidates[0];
 const [audience,rotatingLanguage]=ROTATION[state.cursor%ROTATION.length],targetLanguage=language==='auto'?rotatingLanguage:language;
 return candidates.find(c=>c.topic.audience===audience&&c.topic.language===targetLanguage)||candidates[0];
}
export function reserveRequest(state,{date=new Date().toISOString().slice(0,10),limit=8}={}){
 if(!Number.isInteger(limit)||limit<1||limit>24)throw new Error('Invalid daily request budget');
 const used=state.requestsByDay[date]||0;
 if(used>=limit){const e=new Error('Configured daily TTS request budget reached');e.code='DAILY_BUDGET';throw e;}
 state.requestsByDay[date]=used+1;
}
export async function readLibrary(dir){
 const names=(await fs.readdir(path.join(dir,'scripts'))).filter(n=>n.endsWith('.json')).sort();
 const topics=await Promise.all(names.map(n=>fs.readFile(path.join(dir,'scripts',n),'utf8').then(JSON.parse)));
 if(!topics.length)throw new Error('Build the content library first');
 return topics;
}
const cut=(text,max=145)=>text.length<=max?text:text.slice(0,max-1).replace(/\s+\S*$/,'')+'…';
export function productionTopic(source,hook){
 if(!source.hooks.some(h=>h.id===hook.id))throw new Error('Hook not in this topic');
 const t=structuredClone(source),kk=t.language==='kk';
 t.id=source.id+'-'+hook.id;t.title=hook.screen;t.selectedHook=hook.id;
 const original=t.scenes;
 t.scenes=[original[0],...hook.bodySceneOrder.map(i=>original[i]),original.at(-1)];
 Object.assign(t.scenes[0],{headline:hook.screen,narration:hook.narration,duration:4,
  body:t.product?cut(t.product.name,145):(kk?'Қысқа әрі пайдалы кеңес.':'Коротко и по делу.')});
 for(const [i,s]of t.scenes.entries()){
  delete s.asset;
  s.card={audience:t.audience,productName:t.product?.name||'',photo:t.visual?.photo||null,
   details:s.kind==='feature'?featureDetails(s).map(p=>p.text):[],step:i};
  if(s.kind==='feature'&&t.audience!=='buyer'){
   s.label=t.audience==='seller'?(kk?'ҚОСЫЛУ ЖОЛЫ':'КАК ПОДКЛЮЧИТЬСЯ'):(kk?'ЖЕТКІЗУ КЕҢЕСІ':'СОВЕТ ПО ДОСТАВКЕ');
   s.headline=t.audience==='seller'?(kk?'Дүкеніңізді\nтаныстырыңыз':'Расскажите\nо магазине'):(kk?'Жеткізуді\nжоспарлаңыз':'Спланируйте\nдоставку');
   if(i===2)s.headline=t.audience==='seller'?(kk?'Шарттарын\nнақтылаңыз':'Уточните\nусловия'):(kk?'Маңыздысын\nнақтылаңыз':'Уточните\nдетали');
  }
 }
 t.captions=Object.fromEntries(['instagram','tiktok','youtube'].map(platform=>[platform,buildTopicDescription(t,{platform,hook})]));
 t.status='production';delete t.hooks;
 assertDriverAdvice(t);
 validateCatalog({version:1,topics:[t]});
 return t;
}
export async function productionProject(project,topic,libraryDir){
 const assets=new Map(project.visualAssets),photo=topic.visual?.photo;
 if(photo){
  const file=path.resolve(libraryDir,photo),root=path.resolve(libraryDir)+path.sep;
  if(!file.startsWith(root))throw new Error('Photo outside library');
  const manifest=JSON.parse(await fs.readFile(path.join(libraryDir,'assets/manifest.json'),'utf8'));
  const record=manifest.photos.find(p=>p.file===photo),bytes=await fs.readFile(file);
  if(!record||digest(bytes)!==record.sha256)throw new Error('Production photo checksum mismatch');
  assets.set('production-photo',await loadImage(bytes));
 }
 return {...project,theme:{...project.theme,language:topic.language},visualAssets:assets};
}
export async function saveJSON(file,value){
 await fs.mkdir(path.dirname(file),{recursive:true});
 await fs.writeFile(file+'.tmp',JSON.stringify(value,null,2)+'\n');
 await fs.rename(file+'.tmp',file);
}
