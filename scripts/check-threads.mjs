import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {BufferClient} from '../src/social/buffer.mjs';
import {config} from '../src/social/config.mjs';
const cfg=config(),client=new BufferClient(cfg.credentials.bufferToken);
const report={checkedAt:new Date().toISOString(),postsCreated:0,channels:[],ready:false};
try{
 const instagram=await client.channel(cfg.buffer.channels.instagram);
 const data=await client.query('query($input:ChannelsInput!){channels(input:$input){id name service type externalLink scopes allowedActions isDisconnected isLocked isQueuePaused}}',{input:{organizationId:instagram.organizationId}});
 report.channels=data.channels.map(c=>({id:c.id,name:c.name,service:c.service,type:c.type,url:c.externalLink,connected:!c.isDisconnected,locked:c.isLocked,paused:c.isQueuePaused,canSchedule:c.allowedActions.includes('scheduleUpdates'),scopes:c.scopes}));
 const expected='zakup.ai',matches=report.channels.filter(c=>c.service==='threads'&&(c.name.replace(/^@/,'').toLowerCase()===expected||new URL(c.url||'https://invalid.local').pathname.replace(/\/$/,'')==='/@'+expected));
 assert.equal(matches.length,1,'Expected exactly one Zakup AI Threads channel in the same Buffer organization');
 const channel=matches[0];report.threads=channel;
 assert.ok(channel.connected&&!channel.locked&&!channel.paused&&channel.canSchedule,'Threads is disconnected, paused, locked or cannot schedule');
 report.ready=true;
}catch(error){report.error=error.name==='TypeError'?'Buffer connection check failed':error.message;process.exitCode=1;}
await fs.mkdir('output',{recursive:true});
await fs.writeFile('output/threads-connection.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Threads connection\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
