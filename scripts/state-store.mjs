import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {initialState,validateState,saveJSON} from '../src/production.mjs';
const exec=promisify(execFile),repo=process.env.GITHUB_REPOSITORY,tag='automation-state';
const gh=(...a)=>exec('gh',a,{maxBuffer:1024*1024});
const mode=process.argv[2];
if(!repo||!['restore','save'].includes(mode))throw new Error('Run state-store in GitHub Actions with restore or save');
const response=await fetch('https://api.github.com/repos/'+repo+'/releases/tags/'+tag,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN}});
if(!response.ok&&response.status!==404)throw new Error('State release unavailable; refusing to reset: HTTP '+response.status);
const exists=response.ok;
await fs.mkdir('.automation',{recursive:true});
if(mode==='restore'){
 if(exists){
  await gh('release','download',tag,'--repo',repo,'--pattern','automation-state.zip','--dir','.automation');
  await exec('unzip',['-q','automation-state.zip'],{cwd:'.automation'});
  validateState(JSON.parse(await fs.readFile('.automation/state.json','utf8')));
  await fs.mkdir('.cache/voice',{recursive:true});
  await fs.cp('.automation/voice','.cache/voice',{recursive:true});
 }else await saveJSON('.automation/state.json',initialState());
 if(process.env.GITHUB_ENV)await fs.appendFile(process.env.GITHUB_ENV,'STATE_RESTORED=true\n');
}else{
 validateState(JSON.parse(await fs.readFile('.automation/state.json','utf8')));
 await fs.mkdir('.cache/voice',{recursive:true});
 await fs.cp('.cache/voice','.automation/voice',{recursive:true});
 const archive=path.resolve('automation-state.zip');
 await exec('zip',['-q','-r',archive,'state.json','voice'],{cwd:'.automation'});
 if(!exists)await gh('release','create',tag,'--repo',repo,'--target',process.env.GITHUB_SHA||'main','--title','Zakup automation state','--notes','Resume state and generated narration cache. No credentials. Do not delete while automatic production is enabled.','--latest=false');
 await gh('release','upload',tag,archive,'--repo',repo,'--clobber');
}
