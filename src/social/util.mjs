import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
export async function readJSON(file,fallback){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}}
export async function writeJSON(file,data){
 await fs.mkdir(path.dirname(file),{recursive:true});
 const tmp=file+'.'+randomUUID()+'.tmp';
 await fs.writeFile(tmp,JSON.stringify(data,null,2)+'\n',{mode:0o600});await fs.rename(tmp,file);
}
export const fileDigest=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex');
export function assert(condition,message){if(!condition)throw new Error(message);}
