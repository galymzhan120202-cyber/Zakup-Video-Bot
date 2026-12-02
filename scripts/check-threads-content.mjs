import fs from 'node:fs/promises';
import {readLibrary,productionTopic} from '../src/production.mjs';
import {buildThreadsCaption,validateThreadsCaption} from '../src/threads-caption.mjs';
const topics=await readLibrary('prepared-content');
let variants=0,maxBytes=0;const samples=[];
for(const source of topics)for(const hook of source.hooks){
 const t=productionTopic(source,hook),caption=buildThreadsCaption({title:t.title,language:t.language,captions:t.captions});
 validateThreadsCaption(caption);variants++;maxBytes=Math.max(maxBytes,Buffer.byteLength(caption,'utf8'));
 if(hook.id==='h01'&&['campaign-seller-join-kk','campaign-driver-join-ru','category-cement-kk'].includes(source.id))samples.push({id:t.id,caption,bytes:Buffer.byteLength(caption,'utf8')});
}
const report={templates:topics.length,variants,maxBytes,limitBytes:500,officialSiteAndAppLinksRetained:true,samples};
await fs.mkdir('output',{recursive:true});await fs.writeFile('output/threads-content.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
