import fs from 'node:fs/promises';
import path from 'node:path';
import {digest,ROOT} from './model.mjs';
import {runEncoder,voiceDuration} from './encode.mjs';
import {wavPCM} from './prepare.mjs';
import {makeCaptionTiming,speechRegions} from './caption-timing.mjs';

export function extractAudio(result){
 const parts=(result.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[]).filter(p=>p.type==='audio');
 const p=parts.at(-1)||result.output_audio;
 if(!p?.data)throw new Error('Gemini did not return audio');
 const bytes=Buffer.from(p.data,'base64');
 if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE')return bytes;
 const mime=p.mime_type||p.mimeType||'';
 const rate=Number(/rate=(\d+)/.exec(mime)?.[1]);
 if(!/audio\/(L16|pcm)/i.test(mime)||!rate||bytes.length%2)throw new Error('Unsupported Gemini audio format');
 return wavPCM(bytes,rate);
}
let lastRequestAt=0;
export async function voiceTopic(topic,{fetcher=fetch,cacheOnly=false,beforeRequest=async()=>{},maxRequests=8,waiter=ms=>new Promise(r=>setTimeout(r,ms)),requestIntervalMs=61000}={}){
 const key=process.env.GEMINI_API_KEY;
 const model=process.env.GEMINI_TTS_MODEL||'gemini-3.8-flash-tts',voice=process.env.GEMINI_VOICE||'Kore';
 if(!/^[a-z0-9.-]+$/.test(model)||!/^[-\w]+$/.test(voice))throw new Error('Invalid TTS configuration');
 const dir=path.join(ROOT,'.cache/voice');await fs.mkdir(dir,{recursive:true});
 const output=structuredClone(topic),parts=[];
 let requests=0;
 for(const s of output.scenes){
  const hash=digest(JSON.stringify([model,voice,topic.language,s.narration])),file=path.join(dir,hash+'.wav');
  let exists=await fs.access(file).then(()=>true,()=>false);
  if(!exists){
   if(cacheOnly)throw new Error('Prepare narration first: '+topic.id);
   if(!key)throw Object.assign(new Error('Set GEMINI_API_KEY in Actions Secrets for narrated renders'),{code:'NO_KEY'});
   if(requests>=maxRequests)throw Object.assign(new Error('Voice request cap reached'),{code:'DAILY_BUDGET'});
   const wait=Math.max(0,requestIntervalMs-(Date.now()-lastRequestAt));
   if(wait)await waiter(wait);
   await beforeRequest();
   lastRequestAt=Date.now();
   requests++;
   console.log('TTS '+topic.id+' scene '+(parts.length+1));
   const response=await fetcher('https://generativelanguage.googleapis.com/v1beta/interactions',{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},signal:AbortSignal.timeout(120000),
    body:JSON.stringify({model,input:[{type:'user_input',content:[{type:'text',text:s.narration,annotations:[{type:'speech_metadata',style:topic.language==='kk'?'Natural, clear Kazakh. Warm and measured delivery.':'Natural, clear Russian. Warm and measured delivery.'}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}})
   });
   if(!response.ok){
    const body=await response.json().catch(()=>({}));
    const error=body.error||body;
    const details=error.details||[];
    const quota=details.flatMap(d=>d.violations||[]).map(v=>({metric:v.quotaMetric,id:v.quotaId,limit:v.quotaValue}));
    const retryDelay=details.find(d=>d.retryDelay)?.retryDelay;
    throw Object.assign(new Error('Gemini TTS HTTP '+response.status+'; no retry within this run; '+JSON.stringify({code:error.code,status:error.status,message:String(error.message||'').replaceAll(key,'[REDACTED]').replace(/AIza[\w-]+/g,'[REDACTED]').slice(0,800),quota,retryDelay})),{code:response.status===429?'QUOTA':response.status>=500?'PROVIDER_UNAVAILABLE':'TTS_ERROR',status:response.status});
   }
   const bytes=extractAudio(await response.json());await fs.writeFile(file,bytes,{flag:'wx'});
  }
  const duration=await voiceDuration(file);
  const regions=speechRegions(await fs.readFile(file),duration);
  if(regions.reduce((n,r)=>n+r.end-r.start,0)<.15)throw new Error('Silent narration rejected: '+topic.id);
  if(duration>19.5||duration<.3)throw new Error('Review narration duration for '+topic.id);
  s.duration=Math.max(3,Math.ceil((duration+.4)*30)/30);s.speechDuration=duration;
  s.captionTiming=makeCaptionTiming(s.narration,duration,regions);
  parts.push({file,duration:s.duration});
 }
 const audio=path.join(dir,digest(JSON.stringify(parts))+'.wav');
 const args=['-y'];for(const p of parts)args.push('-i',p.file);
 const filters=parts.map((p,i)=>'['+i+':a]aresample=24000,apad,atrim=duration='+p.duration+',asetpts=PTS-STARTPTS[a'+i+']');
 filters.push(parts.map((_,i)=>'[a'+i+']').join('')+'concat=n='+parts.length+':v=0:a=1[out]');
 const result=await runEncoder([...args,'-filter_complex',filters.join(';'),'-map','[out]','-c:a','pcm_s16le',audio]);
 if(result.code)throw new Error('Could not assemble narration');
 return {topic:output,narrationPath:audio};
}
