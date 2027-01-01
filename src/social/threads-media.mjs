import path from 'node:path';
import fs from 'node:fs/promises';
import {runEncoder,verifyVideo} from '../encode.mjs';
import {auditVideo} from '../quality.mjs';
import {assert} from './util.mjs';
// AAC re-encoding can overshoot the source peak unpredictably, so measure each attempt and lower the gain only as needed.
export const THREADS_GAINS_DB=[0,-.5,-1,-1.5,-2];
const onlyPeakFailed=error=>error.quality?.failures?.length===1&&error.quality.failures[0].startsWith('True peak');
export async function prepareThreadsVideo(file,info,{encode=encodeThreadsVideo,gains=THREADS_GAINS_DB}={}){
 let last;
 for(const gainDb of gains){
  try{return await encode(file,info,gainDb);}
  catch(error){if(!onlyPeakFailed(error))throw error;last=error;}
 }
 throw last;
}
async function encodeThreadsVideo(file,info,gainDb){
 const output=path.join(path.dirname(file),'threads-video.mp4');
 const partial=path.join(path.dirname(file),'threads-video.partial.mp4');
 const encoded=await runEncoder(['-hide_banner','-loglevel','error','-nostdin','-y','-i',file,'-map','0:v:0','-map','0:a:0','-c:v','copy',...(gainDb?['-af','volume='+gainDb+'dB']:[]),'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-map_metadata','-1','-movflags','+faststart',partial]);
 assert(encoded.code===0,'Threads audio conversion failed');
 const checked=await verifyVideo(partial,{expectedFrames:Math.round(info.durationSeconds*info.fps)});
 const quality=await auditVideo(partial,{...info,sha256:checked.sha256});
 await fs.rename(partial,output);
 return {file:output,sha256:checked.sha256,quality,audioBitrate:128000,gainDb,videoReencoded:false};
}
