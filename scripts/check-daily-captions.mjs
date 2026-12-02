import {assertDriverAdvice} from '../src/content-policy.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readLibrary,productionTopic} from '../src/production.mjs';
import {publicationDescription,captionText} from '../src/descriptions.mjs';
import {buildThreadsCaption,validateThreadsCaption} from '../src/threads-caption.mjs';
const topics=await readLibrary('prepared-content'),maxima={instagram:0,tiktok:0,youtube:0,threadsBytes:0},samples=[];
let variants=0;
for(const source of topics)for(const hook of source.hooks){
 const topic=productionTopic(source,hook),info={...topic,captionStyle:'profile'};
 assertDriverAdvice(info);
 for(const platform of ['instagram','tiktok','youtube']){
  const text=publicationDescription(info,{platform});
  assert.ok(text.startsWith(captionText(hook.screen)));assert.doesNotMatch(text,/https?:\/\/|utm_/);
  assert.ok(text.includes('профил'));
  if(platform!=='instagram')assert.ok(text.includes('Instagram')&&text.includes('@zakup.ai'));
  maxima[platform]=Math.max(maxima[platform],text.length);
  if(hook.id==='h01'&&source.id==='campaign-driver-delivery-kk')samples.push({platform,text});
 }
 const threads=buildThreadsCaption(info);validateThreadsCaption(threads);
 maxima.threadsBytes=Math.max(maxima.threadsBytes,Buffer.byteLength(threads,'utf8'));variants++;
}
const report={templates:topics.length,variants,shortPlatformCaptions:variants*3,threadsCaptions:variants,maxima,samples};
await fs.mkdir('output',{recursive:true});await fs.writeFile('output/daily-caption-review.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
