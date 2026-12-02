import fs from 'node:fs/promises';
import {AutomationStore} from './automation-store.mjs';
import {initialState,validateState,saveJSON} from './production.mjs';
import {createVoiceGuard,retryAllowed,recordFailure} from './reliability.mjs';
let session;
export function voiceRuntime(){
 return session||=(async()=>{
  const remote=process.env.GITHUB_ACTIONS==='true'?new AutomationStore():null;
  const state=remote?await remote.restore():await fs.readFile('.automation/state.json','utf8').then(t=>validateState(JSON.parse(t))).catch(e=>{if(e.code==='ENOENT')return initialState();throw e;});
  const save=async()=>{await saveJSON('.automation/state.json',state);if(remote)await remote.save(state);};
  const guard=createVoiceGuard({state,save,limit:Number(process.env.DAILY_TTS_REQUESTS||8)});
  return {
   beforeRequest:async()=>{
    if(!retryAllowed(state.retries?.generate))throw Object.assign(new Error('Generation cooldown or review required; no TTS request sent'),{code:'COOLDOWN'});
    await guard();
   },
   onCached:async()=>{if(state.retries)delete state.retries.generate;await save();},
   onError:async error=>{if(error.code!=='COOLDOWN'){recordFailure(state,'generate',error);await save();}}
  };
 })();
}
