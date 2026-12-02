import path from 'node:path';
import fs from 'node:fs/promises';
import {runEncoder,verifyVideo} from '../encode.mjs';
import {auditVideo} from '../quality.mjs';
import {assert} from './util.mjs';
export async function prepareThreadsVideo(file,info){
 const output=path.join(path.dirname(file),'threads-video.mp4');
 const partial=path.join(path.dirname(file),'threads-video.partial.mp4');
 const encoded=await runEncoder(['-hide_banner','-loglevel','error','-nostdin','-y','-i',file,'-map','0:v:0','-map','0:a:0','-c:v','copy','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-map_metadata','-1','-movflags','+faststart',partial]);
 assert(encoded.code===0,'Threads audio conversion failed');
 const checked=await verifyVideo(partial,{expectedFrames:Math.round(info.durationSeconds*info.fps)});
 const quality=await auditVideo(partial,{...info,sha256:checked.sha256});
 await fs.rename(partial,output);
 return {file:output,sha256:checked.sha256,quality,audioBitrate:128000,videoReencoded:false};
}
