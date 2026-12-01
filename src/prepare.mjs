import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function wavPCM(pcm,rate=24000){
 const b=Buffer.alloc(44+pcm.length);b.write('RIFF');b.writeUInt32LE(36+pcm.length,4);b.write('WAVE',8);b.write('fmt ',12);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);pcm.copy(b,44);return b;
}
export async function prepare(){
 const dir=fileURLToPath(new URL('../assets/audio/',import.meta.url));await fs.mkdir(dir,{recursive:true});
 const rate=24000,seconds=8,pcm=Buffer.alloc(seconds*rate*2);
 const chords=[[130.8128,164.8138,195.9977],[110,130.8128,164.8138],[87.3071,110,130.8128],[97.9989,123.4708,146.8324]];
 for(let n=0;n<rate*seconds;n++){
  const t=n/rate,p=t%2,envelope=Math.sin(Math.PI*p/2)**2;
  let signal=0;for(const freq of chords[Math.floor(t/2)])signal+=Math.sin(2*Math.PI*freq*t)*.035*envelope;
  pcm.writeInt16LE(Math.round(signal*32767),n*2);
 }
 await fs.writeFile(path.join(dir,'zakup-bed.wav'),wavPCM(pcm,rate));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await prepare();
