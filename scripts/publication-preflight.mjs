import fs from 'node:fs/promises';
import {config} from '../src/social/config.mjs';
import {RemoteState,installSecrets} from '../src/social/remote-state.mjs';
import {checkConnection,checkVideo} from '../src/social/youtube.mjs';
import {BufferClient} from '../src/social/buffer.mjs';
import {instagramCollaborators,reconcileBuffer} from '../src/social/publisher.mjs';
import {fetchOnce,httpError,readWithRetry} from '../src/reliability.mjs';
import {assert} from '../src/social/util.mjs';
const cfg=config(),report={checkedAt:new Date().toISOString(),publicPostsCreated:0,providerAudioRequests:0,checks:{},blockers:[],limitations:[]};
async function check(name,work){
 try{report.checks[name]=await work();}
 catch(error){report.blockers.push({check:name,status:error.status||null,message:error.name==='TypeError'?'Connection failed':error.message});}
}
await fs.mkdir('output',{recursive:true});
let remote,state;
await check('history',async()=>{
 remote=new RemoteState({repo:cfg.repository});state=await remote.restore();await installSecrets();
 return {restored:true,smokeVerified:state.smokeVerified===true,jobs:Object.keys(state.jobs).length,retry:state.retries?.social||null};
});
if(state){
 await check('youtube',async()=>{const result=await checkConnection(cfg);await remote.save(state);return result;});
 const client=new BufferClient(cfg.credentials.bufferToken);
 for(const [platform,id]of Object.entries(cfg.buffer.channels))await check(platform,async()=>{
  const c=(await client.query('query($input:ChannelInput!){channel(input:$input){id name service type externalLink scopes allowedActions isDisconnected isLocked isQueuePaused metadata {__typename ... on InstagramMetadata {defaultToReminders}}}}',{input:{id}})).channel;
  assert(c.id===id&&c.service===platform&&!c.isDisconnected&&!c.isLocked&&!c.isQueuePaused,'Channel is unavailable or paused: '+platform);
  if(platform==='instagram'){
   assert(!c.metadata?.defaultToReminders,'Instagram is configured for reminder publishing');
   const scopes=(c.scopes||[]).filter(s=>typeof s==='string'),instagramLogin=scopes.some(s=>s.startsWith('instagram_business_')),facebookLogin=scopes.includes('instagram_basic');
   if(instagramCollaborators().length&&instagramLogin&&!facebookLogin)throw new Error('Instagram collaborators require a Facebook-connected Professional account; the current scopes indicate Instagram Login.');
   report.checks.collaboration={usernames:instagramCollaborators(),facebookConnection:facebookLogin?'confirmed-by-scope':'not-exposed',invitationAcceptance:'pending-until-published'};
   if(!facebookLogin)report.limitations.push('Buffer did not expose enough scope data to independently confirm the Instagram connection method.');
  }
  return {id:c.id,name:c.name,service:c.service,type:c.type,url:c.externalLink,allowedActions:c.allowedActions,scopes:c.scopes,automatic:!c.metadata?.defaultToReminders};
 });
 await check('existingReceipts',async()=>{
  const results=[];
  for(const job of Object.values(state.jobs)){
   const row={release:job.release,test:job.smoke,youtube:null,buffer:{}};
   if(job.youtube.videoId){job.youtube.check=await checkVideo(cfg,job.youtube.videoId);row.youtube=job.youtube.check;}
   for(const [p,receipt]of Object.entries(job.social)){
    const post=await reconcileBuffer(client,receipt);Object.assign(receipt,{postId:post.id,status:post.status});
    row.buffer[p]={id:post.id,status:post.status,url:post.externalLink};
   }
   if(job.smoke&&job.youtube.check?.processingStatus==='succeeded'&&job.youtube.check.privacyStatus==='private'&&['instagram','tiktok'].every(p=>job.social[p]?.postId&&job.social[p].status==='draft'))state.smokeVerified=true;
   results.push(row);
  }
  await remote.save(state);report.checks.history.smokeVerified=state.smokeVerified===true;return results;
 });
}
await check('cloudinary',async()=>{
 const {cloudName,cloudKey,cloudSecret}=cfg.credentials;
 assert(/^[a-z0-9_-]+$/i.test(cloudName||'')&&cloudKey&&cloudSecret,'Cloudinary configuration incomplete');
 const response=await readWithRetry(()=>fetchOnce('https://api.cloudinary.com/v1_1/'+cloudName+'/ping',{headers:{Authorization:'Basic '+Buffer.from(cloudKey+':'+cloudSecret).toString('base64')},redirect:'error',signal:AbortSignal.timeout(60000)},fetch,'Cloudinary'),{service:'Cloudinary'});
 if(!response.ok)throw await httpError(response,'Cloudinary');
 const data=await response.json();assert(data.status==='ok','Cloudinary ping did not confirm readiness');
 return {reachable:true,credentialsAccepted:true};
});
if(state&&!state.smokeVerified)report.blockers.push({check:'smoke',message:'The existing private YouTube / Buffer draft smoke test has not been fully verified.'});
report.limitations.push('No public post or collaborator invitation was created by preflight. Acceptance and final network processing can only be confirmed after a post is submitted.');
report.readyForPublicTrial=report.blockers.length===0;
await fs.writeFile('output/publication-preflight.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Publication preflight\n\nPublic posts created: 0.\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
if(report.blockers.length)process.exitCode=1;
