import {featureDetails} from '../src/feature-details.mjs';
import {buildDescription,captionText} from '../src/descriptions.mjs';
import {profileCTA} from '../src/profile-cta.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {loadProject,createTimeline,validateCatalog} from '../src/model.mjs';
import {makeRenderer,contactSheet} from '../src/draw.mjs';
import {readLibrary,productionTopic,productionProject,saveJSON} from '../src/production.mjs';
const allTopics=await readLibrary('prepared-content'),audience=process.env.CHECK_AUDIENCE;
if(audience&&!['buyer','seller','driver'].includes(audience))throw new Error('Unknown review audience');
const topics=audience?allTopics.filter(t=>t.audience===audience):allTopics,project=await loadProject();
await fs.mkdir('output/production-preview',{recursive:true});
let variants=0;
const samples=new Set(['campaign-seller-join-kk','campaign-driver-join-kk','campaign-driver-join-ru','category-cement-kk']);
let productSample=false;
for(const source of topics){
 for(const hook of source.hooks){
  const topic=productionTopic(source,hook),timeline=createTimeline(topic);
  validateCatalog({version:1,topics:[topic]});
  const renderer=makeRenderer({...project.theme,language:topic.language},timeline,{width:180,height:320,fontPath:project.fontPath,assets:project.visualAssets});
  for(const scene of timeline.scenes){
   const points=[scene.startFrame+1,scene.endFrame-1];
   if(scene.kind==='feature'){
    const details=featureDetails(scene);
    if(details.map(p=>p.text).join(' ')!==scene.narration.trim().replace(/\s+/g,' '))throw new Error('Missing spoken detail');
    for(const p of details)points.push(Math.min(scene.endFrame-1,scene.startFrame+Math.round((p.start+p.end)/2*timeline.fps)));
   }
   for(const frame of points)renderer.draw(frame);
  }
  if(!topic.scenes.at(-1).narration.endsWith(profileCTA(topic.language).spoken))throw new Error('Missing spoken profile CTA');
  for(const [platform,caption] of Object.entries(topic.captions)){
   if(!caption.startsWith(hook.screen+'\n\n')||!caption.includes(profileCTA(topic.language,{platform}).notice))throw new Error('Missing hook-first caption/profile notice');
   for(const scene of topic.scenes.filter(s=>s.kind==='feature'))for(const part of new Intl.Segmenter(topic.language,{granularity:'sentence'}).segment(scene.narration))if(!caption.includes(captionText(part.segment.trim())))throw new Error('Caption lost a spoken fact');
   if(buildDescription(caption,{platform,language:topic.language,strict:true})!==caption)throw new Error('Caption changes at publication');
   if(!caption.includes(hook.primaryDestination.split('#')[0].split('?')[0])||!caption.includes('apps.apple.com')||!caption.includes('play.google.com'))throw new Error('Missing action/app links');
  }
  variants++;
 }
 if(samples.has(source.id)||(!productSample&&source.kind==='product'&&source.visual.photo)){
  if(source.kind==='product')productSample=true;
  const topic=productionTopic(source,source.hooks[0]),p=await productionProject(project,topic,'prepared-content'),timeline=createTimeline(topic);
  const renderer=makeRenderer(p.theme,timeline,{fontPath:p.fontPath,assets:p.visualAssets});
  await fs.writeFile(path.join('output/production-preview',source.id+'-storyboard.png'),contactSheet(renderer,timeline));
  for(const [platform,caption]of Object.entries(topic.captions))await fs.writeFile(path.join('output/production-preview',source.id+'-'+platform+'.txt'),caption+'\n');
  renderer.draw(30);await fs.writeFile(path.join('output/production-preview',source.id+'.png'),renderer.canvas.toBuffer('image/png'));
  if(source.kind==='product'){
   const feature=timeline.scenes.find(s=>s.kind==='feature'),cta=timeline.scenes.at(-1);
   for(const [name,scene]of [['material-advice',feature],['instagram-end-card',cta]]){
    renderer.draw(Math.min(scene.endFrame-1,scene.startFrame+timeline.fps));
    await fs.writeFile(path.join('output/production-preview',name+'.png'),renderer.canvas.toBuffer('image/png'));
   }
   renderer.draw(30);await fs.writeFile('output/production-preview/material-hook.png',renderer.canvas.toBuffer('image/png'));
  }
 }
}
await saveJSON('output/production-preview/report.json',{templates:topics.length,variants,dimensions:[1080,1920],audioGenerated:false,profileCTAChecked:true,platformCaptionsChecked:variants*3,allFeatureSentencesChecked:true});
console.log('Production layout check passed: '+topics.length+' templates / '+variants+' hook variants');
