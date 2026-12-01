import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadProject,createTimeline,validateCatalog,ROOT} from './model.mjs';
import {makeRenderer} from './draw.mjs';
import {renderVideo} from './encode.mjs';
import {prepare} from './prepare.mjs';
import {voiceTopic} from './voice.mjs';
export function parse(argv){
 const args=[...argv],command=args.shift()||'check',options={topic:'order-kk',voice:'none',draft:false,output:path.join(ROOT,'output')};
 if(!['check','list','preview','render'].includes(command))throw new Error('Unknown command');
 while(args.length){
  const key=args.shift();if(key==='--draft'){options.draft=true;continue;}
  if(!['--topic','--voice','--output'].includes(key)||!args[0]||args[0].startsWith('--'))throw new Error('Unknown or incomplete option '+key);
  options[key.slice(2)]=args.shift();
 }
 if(!['none','gemini','cached','available'].includes(options.voice))throw new Error('Voice must be none, gemini, cached or available');
 if(options.voice==='gemini'&&options.topic==='all')throw new Error('Generate one voiced topic per run to bound API use');
 if(options.voice!=='none'&&command!=='render')throw new Error('Voice is only available with render');
 return {command,options};
}
export async function main(argv=process.argv.slice(2)){
 const {command,options}=parse(argv),project=await loadProject();
 if(command==='list'){project.catalog.topics.forEach(t=>console.log(t.id+' — '+t.title));return;}
 const topics=options.topic==='all'||command==='check'?project.catalog.topics:project.catalog.topics.filter(t=>t.id===options.topic);
 if(!topics.length)throw new Error('Unknown topic '+options.topic);
 if(command==='render')await prepare();
 await fs.mkdir(options.output,{recursive:true});
 for(let topic of topics){
  const theme={...project.theme,language:topic.language};
  if(command==='check'){
   const timeline=createTimeline(topic);const renderer=makeRenderer(theme,timeline,{fontPath:project.fontPath,assets:project.visualAssets});
   for(const s of timeline.scenes)for(const frame of [s.startFrame,s.startFrame+30,s.endFrame-1])renderer.draw(frame);
   console.log('OK '+topic.id);continue;
  }
  let narrationPath=null,voiceUsed='none';
  if(options.voice!=='none'){
   try{
    const result=await voiceTopic(topic,{cacheOnly:options.voice!=='gemini'});
    topic=result.topic;narrationPath=result.narrationPath;voiceUsed='gemini';
    validateCatalog({...project.catalog,topics:[topic]});
   }catch(error){
    if(options.voice!=='available'||!error.message.startsWith('Prepare narration first:'))throw error;
    console.log('Narration pending for '+topic.id+'; rendering music-only preview');
   }
  }
  const out=path.resolve(options.output,topic.id);
  const result=await renderVideo({...project,theme},topic,{outputDir:out,width:options.draft?540:1080,fps:options.draft?24:30,draft:options.draft,previewOnly:command==='preview',narrationPath,captions:true,onProgress:p=>{if(p===1)console.log('Encoded '+topic.id);}});
  const links=['instagram','tiktok','youtube'].filter(k=>project.channels[k]).map(k=>k+': '+project.channels[k]).join('\n');
  const caption=result.info.title+'\n\n'+result.info.description+(links?'\n\n'+links:'');
  for(const platform of ['instagram','tiktok','youtube'])await fs.writeFile(path.join(out,platform+'-caption.txt'),caption+'\n');
  console.log('Ready '+out+'; voice='+voiceUsed+'; never published by render');
 }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
