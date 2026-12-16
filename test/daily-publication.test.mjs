import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyPublicationTime,canReviewPreparation} from '../src/daily.mjs';
import {publish} from '../src/social/publisher.mjs';
test('daily queues accept today and tomorrow many hours ahead while rejecting past, later and overnight dates',()=>{
 const now=new Date('2026-12-05T06:00:00Z');
 for(const time of ['2026-12-05T09:30:00Z','2026-12-05T15:30:00Z','2026-12-06T09:30:00Z','2026-12-06T15:30:00Z'])assert.equal(dailyPublicationTime(time,now),new Date(time).toISOString());
 for(const time of ['bad','2026-12-05T05:00:00Z','2026-12-05T06:02:00Z','2026-12-05T18:01:00Z','2026-12-06T02:00:00Z','2026-12-07T09:30:00Z'])assert.throws(()=>dailyPublicationTime(time,now),/Daily publication/);
});
test('real publisher uses daily scheduling for early preparation and preserves the tighter manual trial rule',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-05T06:00:00Z')});
 const config={enabled:true,buffer:{channels:{instagram:'ig',tiktok:'tt',threads:'th'}},youtube:{expectedChannelId:'UC71FKcCk0X_i7nfBGZ0IrJQ'}};
 for(const publishAt of ['2026-12-05T09:30:00Z','2026-12-05T15:30:00Z']){
  const state={jobs:{},smokeVerified:true},kit={sha256:'a'.repeat(64),release:'auto-example',info:{language:'kk'}};
  let writes=0;
  const args={state,kit,config,publishAt,save:async()=>{writes++;},client:{channel:async()=>{throw new Error('stop-before-external-write');}}};
  await assert.rejects(()=>publish(args),/two and sixty/);
  assert.equal(writes,0);assert.equal(Object.keys(state.jobs).length,0);
  await assert.rejects(()=>publish({...args,dailySchedule:true}),/stop-before-external-write/);
  assert.equal(state.jobs[kit.sha256].publishAt,new Date(publishAt).toISOString());
  assert.ok(writes>0);assert.deepEqual(state.jobs[kit.sha256].youtube,{});
 }
});
test('review is explicit and cannot retry a publishing job or uncertain external mutation',()=>{
 const ready={requested:true,eventName:'workflow_dispatch',record:{release:'auto-example',sha256:'b'.repeat(64)},retry:{kind:'attention'}};
 assert.equal(canReviewPreparation(ready),true);
 for(const change of [{requested:false},{eventName:'schedule'},{job:{youtube:{initiating:true}}},{job:{social:{instagram:{intent:true}}}},{record:{}},{retry:{kind:'retry'}}])assert.equal(canReviewPreparation({...ready,...change}),false);
});
