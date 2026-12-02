import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {validateCatalog,validateChannels,loadProject,createTimeline,captionCues,subtitles,fingerprint,metadata,ROOT} from '../src/model.mjs';
import {renderVideo,verifyVideo,runEncoder} from '../src/encode.mjs';
import {parse} from '../src/cli.mjs';
import {extractAudio} from '../src/voice.mjs';
import {wavPCM} from '../src/prepare.mjs';
const catalog=JSON.parse(await fs.readFile(path.join(ROOT,'content/stories.json'),'utf8'));
test('fourteen bilingual scripts are valid and paired',()=>{
 assert.equal(validateCatalog(catalog).topics.length,14);
 for(const t of catalog.topics){assert.ok(catalog.topics.some(x=>x.id===t.id.replace(/-(kk|ru)$/,'-'+(t.language==='kk'?'ru':'kk'))));assert.ok(t.scenes[0].duration<=5);}
});
test('duplicates, unknown illustrations and excessive duration are rejected',()=>{
 for(const mutate of [c=>c.topics.push(c.topics[0]),c=>c.topics[0].scenes[0].visual='unknown',c=>c.topics[0].scenes[0].duration=100]){
  const c=structuredClone(catalog);mutate(c);assert.throws(()=>validateCatalog(c));
 }
});
test('captions cover the transcript within the timeline',()=>{
 for(const t of catalog.topics){
  const timeline=createTimeline(t),cues=captionCues(timeline);
  assert.equal(cues.map(c=>c.text).join(' '),t.scenes.map(s=>s.narration).join(' '));
  for(const c of cues)assert.ok(c.end>c.start&&c.end<=timeline.duration);
  assert.match(subtitles(timeline),/00:00:00,000 -->/);
 }
});
test('fingerprint ignores voice timing and responds to content changes',()=>{
 const t=catalog.topics[0],theme={brand:'Zakup'},copy=structuredClone(t);
 copy.scenes[0].duration=12;copy.scenes[0].speechDuration=11;
 assert.equal(fingerprint(t,theme),fingerprint(copy,theme));
 copy.scenes[0].narration+=' Мәтін.';assert.notEqual(fingerprint(t,theme),fingerprint(copy,theme));
});
test('channel URLs reject lookalike domains and userinfo',()=>{
 const c={version:1,publishingEnabled:false,website:'https://prozakup.com.kz/',instagram:'',tiktok:'',youtube:''};
 assert.equal(validateChannels(c),c);
 assert.throws(()=>validateChannels({...c,instagram:'https://instagram.com.evil.example/x'}));
 assert.throws(()=>validateChannels({...c,youtube:'https://name:password@youtube.com/x'}));
});
test('CLI refuses unknown flags and unbounded voiced batches',()=>{
 assert.throws(()=>parse(['render','--publsh']));
 assert.throws(()=>parse(['render','--topic','all','--voice','gemini']));
 assert.throws(()=>parse(['preview','--voice','gemini']));
 assert.equal(parse(['render','--draft']).options.draft,true);
});
test('Gemini WAV/PCM decoding and invalid-response rejection',()=>{
 const wav=wavPCM(Buffer.alloc(48000));
 assert.deepEqual(extractAudio({steps:[{type:'model_output',content:[{type:'audio',data:wav.toString('base64')}]}]}),wav);
 assert.equal(extractAudio({output_audio:{data:Buffer.alloc(48).toString('base64'),mime_type:'audio/L16;rate=24000'}}).toString('ascii',0,4),'RIFF');
 assert.throws(()=>extractAudio({}));
 assert.throws(()=>extractAudio({output_audio:{data:'AA==',mime_type:'image/png'}}));
});
test('real MP4 decodes video/audio and cannot overwrite an existing render',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zakup-video-test-'));
 try{
  const project=await loadProject(),topic=structuredClone(catalog.topics[0]);
  topic.scenes=[{...topic.scenes[0],duration:2},{...topic.scenes.at(-1),duration:2}];
  const out=path.join(dir,'render');
  const result=await renderVideo({...project,theme:{...project.theme,language:'kk'}},topic,{outputDir:out,width:180,fps:8,noMusic:true});
  assert.equal(result.info.status,'complete');
  assert.equal((await verifyVideo(result.outputPath,{expectedFrames:32})).frames,32);
  assert.ok((await fs.stat(path.join(out,'storyboard.png'))).size>1000);
  // Decode a flat mint CTA pixel; this catches a BT.601 conversion mislabeled as BT.709.
  const pixelFile=path.join(dir,'mint.rgb');
  const pixel=await runEncoder(['-v','error','-ss','3','-i',result.outputPath,'-frames:v','1','-vf','crop=2:2:10:44,format=rgb24','-f','rawvideo',pixelFile]);
  assert.equal(pixel.code,0);
  const rgb=await fs.readFile(pixelFile);
  for(const [i,expected]of [0,200,150].entries())assert.ok(Math.abs(rgb[i]-expected)<=4,'Brand color shifted: '+[...rgb.subarray(0,3)]);
  await assert.rejects(renderVideo(project,topic,{outputDir:out,width:180,fps:8,noMusic:true}));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('all release descriptions contain the website and both official app links',async()=>{
 const {catalog,theme}=await loadProject();
 for(const topic of catalog.topics){
  const info=metadata(topic,theme,createTimeline(topic));
  assert.ok(info.description.includes('https://prozakup.com.kz/'));
  assert.ok(info.description.includes('https://apps.apple.com/kz/app/zakup-kz/id6771825532'));
  assert.ok(info.description.includes('https://play.google.com/store/apps/details?id=kz.zakup.app'));
 }
});
test('material topics reference verified product assets',async()=>{
 const project=await loadProject();
 for(const t of project.catalog.topics.filter(t=>t.category==='material')){
  assert.ok(t.sourceRefs.every(u=>u.startsWith('https://prozakup.com.kz/tovar/')));
  for(const s of t.scenes)assert.ok(project.visualAssets.has(s.asset));
 }
 const bad=structuredClone(catalog);bad.topics[0].scenes[0].asset='invented';
 assert.throws(()=>validateCatalog(bad),/Unknown product asset/);
});
