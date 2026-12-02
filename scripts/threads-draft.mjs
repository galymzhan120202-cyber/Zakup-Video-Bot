import fs from 'node:fs/promises';
import {config} from '../src/social/config.mjs';
import {RemoteState} from '../src/social/remote-state.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {loadRelease} from '../src/social/media.mjs';
import {ensureThreadsDraft} from '../src/social/threads-draft.mjs';
import {TRIAL_RELEASE,TRIAL_SHA} from '../src/social/trial.mjs';
import {assert} from '../src/social/util.mjs';
const cfg=config(),report={checkedAt:new Date().toISOString(),publicPostsCreated:0,audioGenerationRequests:0};
try{
 assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch','Run the manual Threads draft workflow');
 const remote=new RemoteState({repo:cfg.repository}),state=await remote.restore();
 const before=JSON.stringify(state.jobs),kit=await loadRelease(cfg,TRIAL_RELEASE);assert(kit.sha256===TRIAL_SHA,'Review video changed');
 const draft=await ensureThreadsDraft({state,kit,config:cfg,save:()=>remote.save(state),client:new BufferClient(cfg.credentials.bufferToken)});
 assert(JSON.stringify(state.jobs)===before,'Existing three-platform jobs changed');
 Object.assign(report,{ready:true,channelId:draft.channelId,draftId:draft.receipt.postId,status:draft.receipt.status,caption:draft.receipt.text,captionBytes:Buffer.byteLength(draft.receipt.text,'utf8'),quality:draft.quality,existingPostsUnchanged:true,mediaURL:draft.media.url});
}catch(error){report.ready=false;report.error=error.name==='TypeError'?'Threads connection request failed':error.message;process.exitCode=1;}
await fs.mkdir('output',{recursive:true});await fs.writeFile('output/threads-draft.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Threads draft verification\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
