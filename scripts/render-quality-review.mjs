import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {loadProject,createTimeline} from '../src/model.mjs';
import {makeRenderer} from '../src/draw.mjs';
import {featureDetails} from '../src/feature-details.mjs';
import {prepare} from '../src/prepare.mjs';
import {renderVideo} from '../src/encode.mjs';
import {auditVideo} from '../src/quality.mjs';
const sourceTag='auto-5f99f7266d265d83cf2e';
const baselineTag='quality-review-46947036465';
const baselineURL='https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/download/'+baselineTag+'/';
const sourceURL='https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/download/'+sourceTag+'/video-kit.zip';
const out=path.resolve('output/quality-review');
await fs.mkdir(out,{recursive:true});
const response=await fetch(sourceURL,{signal:AbortSignal.timeout(60000)});
assert.ok(response.ok,'Existing voice sample is unavailable');
const archive=new Uint8Array(await response.arrayBuffer());
assert.ok(archive.length<16*1024*1024,'Unexpected review archive size');
const allowed=new Set(['video.mp4','script.json','metadata.json','narration.wav','storyboard.png']);
const files=unzipSync(archive,{filter:f=>{assert.ok(f.originalSize<32*1024*1024);return allowed.has(f.name);}});
for(const name of allowed)assert.ok(files[name],'Sample missing '+name);
const sourceInfo=JSON.parse(new TextDecoder().decode(files['metadata.json']));
assert.equal(createHash('sha256').update(files['video.mp4']).digest('hex'),'f834ff7fa0ec56b6061953789c128b4de1a04dd05eb5b632f73584df34367182');
const topic=JSON.parse(new TextDecoder().decode(files['script.json']));
// Compare against the immediately preceding v3 layout using the same old recording.
async function baselineAsset(name,maxBytes){
 const response=await fetch(baselineURL+name,{signal:AbortSignal.timeout(60000)});
 assert.ok(response.ok,'Previous review asset is unavailable: '+name);
 const bytes=Buffer.from(await response.arrayBuffer());
 assert.ok(bytes.length<maxBytes,'Unexpected baseline size');
 return bytes;
}
const baselineVideo=await baselineAsset('zakup-quality-preview.mp4',16*1024*1024);
const baselineSHA=createHash('sha256').update(baselineVideo).digest('hex');
assert.equal(baselineSHA,'b647c6a12b20b6e64fc52677904b49d10452d24605f63d87f5fba60032c6c36c');
await fs.writeFile(path.join(out,'before.mp4'),baselineVideo);
const audio=path.join(out,'reused-narration.wav');
await fs.writeFile(audio,files['narration.wav']);
const project=await loadProject();
project.theme={...project.theme,language:topic.language};
await prepare();
const result=await renderVideo(project,topic,{outputDir:path.join(out,'after'),narrationPath:audio});
const before=await auditVideo(path.join(out,'before.mp4'),{...sourceInfo,sha256:baselineSHA});
const after=await auditVideo(result.outputPath,result.info);
await assert.rejects(auditVideo(result.outputPath,{...result.info,durationSeconds:result.info.durationSeconds+3}),/Measured duration differs/);
const timeline=createTimeline(topic),renderer=makeRenderer(project.theme,timeline,{fontPath:project.fontPath,assets:project.visualAssets});
for(const scene of timeline.scenes){
 const times=scene.kind==='feature'?featureDetails(scene).map(p=>(p.start+p.end)/2):[Math.min(1,scene.duration/2)];
 for(const [i,time]of times.entries()){
  renderer.draw(Math.min(scene.endFrame-1,scene.startFrame+Math.round(time*timeline.fps)));
  await fs.writeFile(path.join(out,'scene-'+scene.index+'-detail-'+i+'.png'),renderer.canvas.toBuffer('image/png'));
 }
}
const oldImage=await loadImage(await baselineAsset('comparison.png',4*1024*1024)),newImage=await loadImage(path.join(out,'after/storyboard.png'));
const canvas=createCanvas(1080,1060),ctx=canvas.getContext('2d');
ctx.fillStyle='#0B0F0E';ctx.fillRect(0,0,1080,1060);ctx.fillStyle='#FFFFFF';ctx.font='24px ZakupInter';
ctx.fillText('BEFORE — renderer v3 / same recorded narration',24,34);ctx.drawImage(oldImage,0,580,1080,480,0,50,1080,480);
ctx.fillText('AFTER — one message per frame / larger Instagram handle',24,564);ctx.drawImage(newImage,0,580,1080,480);
await fs.writeFile(path.join(out,'comparison.png'),canvas.toBuffer('image/png'));
const report={sourceTag,baselineTag,sourceAudio:'Existing Zakup narration reused unchanged; no TTS request.',
 reviewOnly:true,publishedToSocial:false,before,after,
 changes:['Removed repeated body text in production scenes','Full timed sentence is the single feature subtitle','Compact section titles and larger 68px advice text','Dedicated Instagram end card with large handle','Critical feature/CTA text moved above 1568px','Original logo, palette and product photos retained'],
 limitation:'This comparison reuses an older script and recording. New production uses the current Instagram narration; no new voice was synthesized in this review.'};
await fs.writeFile(path.join(out,'review.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
