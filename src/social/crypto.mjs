import fs from 'node:fs/promises';
import path from 'node:path';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const MAX=96*1024*1024;
function fail(message){throw Object.assign(new Error(message),{code:'REMOTE_STATE_FAILED'});}
export function stateKey(value) {
  if(typeof value!=='string')fail('Set ZAKUP_STATE_KEY to a random 32-byte base64 key.');
  const key=Buffer.from(value,'base64');
  if(key.length!==32||key.toString('base64')!==value)fail('ZAKUP_STATE_KEY must encode exactly 32 random bytes.');
  return key;
}
export function sealState(payload,key,repo) {
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from('zakup-social-state-v1:'+repo));
  const compressed=gzipSync(Buffer.from(JSON.stringify(payload)));
  if(compressed.length>MAX)fail('Runtime snapshot exceeds 96 MiB. Archive completed local videos and inspect the cache.');
  const encrypted=Buffer.concat([cipher.update(compressed),cipher.final()]);
  return Buffer.concat([Buffer.from('ZAKUP001'),iv,cipher.getAuthTag(),encrypted]);
}
export function openState(bytes,key,repo) {
  try {
    if(bytes.length>MAX+36||bytes.subarray(0,8).toString()!=='ZAKUP001')throw new Error();
    const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(8,20));decipher.setAAD(Buffer.from('zakup-social-state-v1:'+repo));decipher.setAuthTag(bytes.subarray(20,36));
    return JSON.parse(gunzipSync(Buffer.concat([decipher.update(bytes.subarray(36)),decipher.final()]),{maxOutputLength:256*1024*1024}).toString());
  }catch{fail('Runtime snapshot is corrupt, belongs to another repository, or uses a different state key. Restore the correct key and latest snapshot; history was not reset.');}
}
