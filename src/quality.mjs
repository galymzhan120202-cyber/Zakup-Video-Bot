import {runEncoder} from './encode.mjs';
export function evaluateQuality({width,height,fps,integratedLoudness,truePeak,duration,hasNarration,codec,pixelFormat,audioCodec,sampleRate}){
 const failures=[];
 if(width!==1080||height!==1920)failures.push('Expected 1080x1920');
 if(!Number.isFinite(fps)||Math.abs(fps-30)>.01)failures.push('Expected 30 fps');
 if(!Number.isFinite(duration)||duration<8||duration>90)failures.push('Expected 8–90 seconds');
 if(!hasNarration)failures.push('Narration required');
 if(!Number.isFinite(integratedLoudness)||integratedLoudness < -19||integratedLoudness > -13)failures.push('Voice loudness outside -19 to -13 LUFS');
 if(!Number.isFinite(truePeak)||truePeak> -1)failures.push('True peak exceeds -1 dBTP');
 if(codec!==undefined&&codec!=='h264')failures.push('Expected H.264');
 if(pixelFormat!==undefined&&pixelFormat!=='yuv420p')failures.push('Expected yuv420p');
 if(audioCodec!==undefined&&audioCodec!=='aac')failures.push('Expected AAC');
 if(sampleRate!==undefined&&sampleRate!==48000)failures.push('Expected 48000 Hz audio');
 return {passed:failures.length===0,failures};
}
export async function auditVideo(file,info){
 const r=await runEncoder(['-hide_banner','-nostats','-i',file,'-map','0:v:0','-map','0:a:0','-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-progress','pipe:1','-f','null','-']);
 if(r.code)throw new Error('Audio/video analysis failed');
 const stats=JSON.parse(r.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0]||'null');
 const video=r.stderr.split('\n').find(l=>/Stream.*Video:/.test(l))||'';
 const audio=r.stderr.split('\n').find(l=>/Stream.*Audio:/.test(l))||'';
 const dimensions=/,\s*(\d{3,4})x(\d{3,4})\b/.exec(video),fps=/([\d.]+) fps/.exec(video);
 const time=/Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr);
 const duration=time?+time[1]*3600 + +time[2]*60 + +time[3]:NaN;
 const decodedFrames=Number([...r.stdout.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]||0);
 const measured={width:Number(dimensions?.[1]),height:Number(dimensions?.[2]),fps:Number(fps?.[1]),
  integratedLoudness:Number(stats?.input_i??NaN),truePeak:Number(stats?.input_tp??NaN),duration,
  hasNarration:info.narration==='gemini-tts',codec:/Video: (\w+)/.exec(video)?.[1]||'',
  pixelFormat:video.includes('yuv420p')?'yuv420p':'',audioCodec:/Audio: (\w+)/.exec(audio)?.[1]||'',
  sampleRate:Number(/(\d+) Hz/.exec(audio)?.[1]),decodedFrames};
 const assessment=evaluateQuality(measured),failures=[...assessment.failures];
 if(!Number.isFinite(info.durationSeconds)||Math.abs(duration-info.durationSeconds)>.15)failures.push('Measured duration differs from metadata');
 if(!Number.isFinite(info.fps)||Math.abs(measured.fps-info.fps)>.01)failures.push('Measured FPS differs from metadata');
 if(!decodedFrames||Math.abs(decodedFrames-Math.round(info.durationSeconds*measured.fps))>1)failures.push('Decoded frame count differs from timeline');
 const result={...measured,passed:failures.length===0,failures,subtitles:'Pause-aware phrase timing; not forced word alignment',sha256:info.sha256};
 if(!result.passed)throw Object.assign(new Error('Quality check failed: '+failures.join('; ')),{quality:result});
 return result;
}
