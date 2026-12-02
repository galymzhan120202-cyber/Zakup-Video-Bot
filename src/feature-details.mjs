import {makeCaptionTiming,validateCaptionTiming} from './caption-timing.mjs';
// Display every spoken sentence. Boundaries follow phrase captions, not word recognition.
export function featureDetails(scene){
 const duration=scene.speechDuration||scene.duration;
 const timing=scene.captionTiming?validateCaptionTiming(scene.captionTiming,scene.narration,duration):makeCaptionTiming(scene.narration,duration);
 const sentences=[...new Intl.Segmenter('ru',{granularity:'sentence'}).segment(scene.narration)].map(x=>x.segment.trim()).filter(Boolean);
 const starts=[];let offset=0;
 for(const cue of timing.cues){starts.push({word:offset,start:cue.start});offset+=cue.text.split(/\s+/).length;}
 let word=0;
 const pages=sentences.map(text=>{
  const start=starts.findLast(c=>c.word<=word)?.start||0;
  word+=text.split(/\s+/).length;
  return {text,start};
 });
 return pages.map((p,i)=>({...p,start:i===0?0:p.start,end:pages[i+1]?.start??scene.duration}));
}
