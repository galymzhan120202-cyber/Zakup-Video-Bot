import {runEncoder} from './encode.mjs';
export function evaluateQuality({width,height,fps,integratedLoudness,truePeak,duration,hasNarration}){
 const failures=[];
 if(width!==1080||height!==1920)failures.push('Expected 1080x1920');
 if(Math.abs(fps-30)>.01)failures.push('Expected 30 fps');
 if(duration<8||duration>90)failures.push('Expected 8–90 seconds');
 if(!hasNarration)failures.push('Narration required');
 if(!Number.isFinite(integratedLoudness)||integratedLoudness < -22||integratedLoudness > -10)failures.push('Voice loudness outside -22 to -10 LUFS');
 if(!Number.isFinite(truePeak)||truePeak>-.2)failures.push('True peak exceeds -0.2 dBTP');
 return {passed:failures.length===0,failures};
}
export async function auditVideo(file,info){
 const r=await runEncoder(['-hide_banner','-i',file,'-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-']);
 if(r.code)throw new Error('Audio/video analysis failed');
 const stats=JSON.parse(r.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0]||'null');
 const video=r.stderr.split('\n').find(l=>/Stream.*Video:/.test(l))||'';
 const dimensions=/,\s*(\d{3,4})x(\d{3,4})\b/.exec(video),fps=/([\d.]+) fps/.exec(video);
 const measured={width:Number(dimensions?.[1]),height:Number(dimensions?.[2]),fps:Number(fps?.[1]),
  integratedLoudness:Number(stats?.input_i??NaN),truePeak:Number(stats?.input_tp??NaN),
  duration:info.durationSeconds,hasNarration:info.narration==='gemini-tts'};
 const result={...measured,...evaluateQuality(measured),subtitles:'Pause-aware phrase timing; not forced word alignment',sha256:info.sha256};
 if(!result.passed)throw Object.assign(new Error('Quality check failed: '+result.failures.join('; ')),{quality:result});
 return result;
}
