import {buildThreadsCaption,validateThreadsCaption} from '../threads-caption.mjs';
import {httpError,readWithRetry} from '../reliability.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {unzipSync} from 'fflate';
import {assert,fileDigest} from './util.mjs';
import {evaluateQuality,auditVideo} from '../quality.mjs';
import {verifyVideo} from '../encode.mjs';
export function validateKit(info,quality,production,captions,sha256){
 assert(info.status==='complete'&&!info.draft&&production.qualityPassed===true,'Only completed production videos are eligible');
 assert(quality.passed===true&&evaluateQuality(quality).passed,'Video quality gate failed');
 assert(sha256===quality.sha256&&sha256===info.sha256,'Video checksum mismatch');
 for(const platform of ['youtube','instagram','tiktok']){
  const text=captions[platform];
  assert(typeof text==='string'&&text.trim().length>0&&text.length<=(platform==='youtube'?5000:platform==='instagram'?2200:4000),'Invalid '+platform+' caption');
  for(const url of Object.values(info.links||{}))assert(text.includes(url),'Caption lost an app/site link');
  assert(text.includes('https://prozakup.com.kz')&&text.includes('apps.apple.com')&&text.includes('play.google.com'),'Required Zakup links are missing');
 }
 if(captions.threads)validateThreadsCaption(captions.threads);
 return {...info,captions};
}
export async function loadRelease(config,tag){
 const headers={Accept:'application/vnd.github+json',...((process.env.GH_TOKEN||process.env.GITHUB_TOKEN)?{Authorization:'Bearer '+(process.env.GH_TOKEN||process.env.GITHUB_TOKEN)}:{})};
 const api='https://api.github.com/repos/'+config.repository;
 const response=await readWithRetry(()=>fetch(api+(tag?'/releases/tags/'+encodeURIComponent(tag):'/releases?per_page=100'),{headers,signal:AbortSignal.timeout(60000)}),{service:'GitHub releases'});
 if(!response.ok)throw await httpError(response,'GitHub releases');
 const data=await response.json();
 const eligible=r=>!r.draft&&!r.prerelease&&r.tag_name.startsWith('auto-')&&r.assets.some(a=>a.name==='video-kit.zip');
 const release=tag?data:data.filter(eligible).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at))[0];
 assert(release&&eligible(release),'No eligible auto-generated release');
 if(!tag)assert(Date.now()-Date.parse(release.published_at)<36*3600000,'Latest generated video is stale; no backlog flood');
 const asset=release.assets.find(a=>a.name==='video-kit.zip');assert(asset.size<=300*1024*1024,'Video kit too large');
 const res=await readWithRetry(()=>fetch(asset.browser_download_url,{signal:AbortSignal.timeout(120000)}),{service:'Video kit'});if(!res.ok)throw await httpError(res,'Video kit');
 const names=new Set(['video.mp4','quality.json','metadata.json','production.json','youtube-caption.txt','instagram-caption.txt','tiktok-caption.txt']);
 const files=unzipSync(new Uint8Array(await res.arrayBuffer()),{filter:f=>{assert(f.originalSize<=150*1024*1024,'Archive entry too large');return names.has(f.name)||f.name==='threads-caption.txt';}});
 for(const name of names)assert(files[name],'Kit missing '+name);
 const dir=path.resolve('.cache/social',release.tag_name);await fs.mkdir(dir,{recursive:true});
 // Extract only the exact allowlist, never archive-supplied filesystem paths.
 for(const name of names)await fs.writeFile(path.join(dir,name),files[name]);
 const json=name=>JSON.parse(new TextDecoder().decode(files[name]));
 const captions=Object.fromEntries(['youtube','instagram','tiktok'].map(p=>[p,new TextDecoder().decode(files[p+'-caption.txt']).trim()]));
 captions.threads=files['threads-caption.txt']?validateThreadsCaption(new TextDecoder().decode(files['threads-caption.txt']).trim()):buildThreadsCaption({...json('metadata.json'),captions});
 const file=path.join(dir,'video.mp4'),sha256=await fileDigest(file);
 const info=validateKit(json('metadata.json'),json('quality.json'),json('production.json'),captions,sha256);
 await verifyVideo(file);await auditVideo(file,info);
 return {file,info,sha256,release:release.tag_name};
}
export async function verifyPublicMedia(url,expectedHash,{fetcher=fetch}={}){
 const parsed=new URL(url);assert(parsed.protocol==='https:'&&parsed.hostname==='res.cloudinary.com'&&!parsed.search,'Stable Cloudinary HTTPS delivery URL required');
 const response=await readWithRetry(()=>fetcher(url,{redirect:'error',signal:AbortSignal.timeout(120000)}),{service:'Public media'});
 if(!response.ok)throw await httpError(response,'Public media');
 assert(response.ok&&response.headers.get('content-type')?.includes('video/mp4'),'Media is not publicly readable MP4');
 const {createHash}=await import('node:crypto');
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of response.body){bytes+=chunk.length;assert(bytes<=150*1024*1024,'Hosted media exceeds size limit');hash.update(chunk);}
 assert(hash.digest('hex')===expectedHash,'Public media checksum mismatch');return true;
}
