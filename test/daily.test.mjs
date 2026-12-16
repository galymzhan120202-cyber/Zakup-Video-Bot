import test from 'node:test';
import assert from 'node:assert/strict';
import {dailySlot,dailySlots,nextPublicationTime,dailyCoverage,generationReservation,reserveGeneration} from '../src/daily.mjs';
import {assertPostingRoom} from '../src/social/limits.mjs';
test('both language slots can be prepared well before publication and retain their target times',()=>{
 const now=new Date('2026-12-04T06:54:22.751Z'),slots=dailySlots(now);
 assert.deepEqual(slots,[
  {id:'2026-12-04T14:30',publishAt:'2026-12-04T09:30:00.000Z',language:'kk'},
  {id:'2026-12-04T20:30',publishAt:'2026-12-04T15:30:00.000Z',language:'ru'},
  {id:'2026-12-05T14:30',publishAt:'2026-12-05T09:30:00.000Z',language:'kk'},
  {id:'2026-12-05T20:30',publishAt:'2026-12-05T15:30:00.000Z',language:'ru'}
 ]);
 for(const slot of slots)assert.equal(nextPublicationTime(slot,{now}),slot.publishAt);
 assert.equal(dailySlot(new Date('2026-12-04T02:59:59Z')).id,'2026-12-04T14:30');
 assert.equal(dailySlot(new Date('2026-12-04T18:04:31Z')).id,'2026-12-05T14:30');
});
test('a single wake on any hour schedules the next day so dropped GitHub runs do not skip videos',()=>{
 const state={jobs:{},dailySlots:{}};
 // December 13-15: GitHub woke the scheduler only once a day, mostly at night.
 for(const iso of ['2026-12-13T07:33:23Z','2026-12-13T23:08:50Z','2026-12-14T19:08:32Z','2026-12-15T23:00:09Z']){
  const now=new Date(iso);
  for(const slot of dailySlots(now)){
   if(state.dailySlots[slot.id]?.submittedAt||publicationsOnDay(state.jobs,slot.id.slice(0,10))>=2)continue;
   const publishAt=nextPublicationTime(slot,{now,jobs:state.jobs});if(!publishAt)continue;
   state.jobs[slot.id]={publishAt,smoke:false};
   state.dailySlots[slot.id]={sha256:slot.id,publishAt,submittedAt:iso};
  }
 }
 for(const day of ['2026-12-13','2026-12-14','2026-12-15','2026-12-16']){
  assert.deepEqual([state.jobs[day+'T14:30'].publishAt,state.jobs[day+'T20:30'].publishAt],[day+'T09:30:00.000Z',day+'T15:30:00.000Z']);
 }
 assert.equal(dailyCoverage(state,new Date('2026-12-15T23:00:09Z'),{day:'2026-12-17'}).every(s=>s.status==='scheduled'),true);
});
test('the four actual December 4 wake times now reserve two videos once instead of skipping the day',()=>{
 const state={jobs:{},dailySlots:{}};
 for(const iso of ['2026-12-04T06:54:22.751Z','2026-12-04T06:58:37.523Z','2026-12-04T17:27:33.285Z','2026-12-04T18:04:31.051Z']){
  const now=new Date(iso);
  for(const slot of dailySlots(now).filter(s=>s.id.startsWith('2026-12-04'))){
   if(state.dailySlots[slot.id]?.submittedAt)continue;
   assert.ok(publicationsOnDay(state.jobs,'2026-12-04')<2);
   const publishAt=nextPublicationTime(slot,{now,jobs:state.jobs});assert.ok(publishAt);
   state.jobs[slot.language]={publishAt,smoke:false};
   state.dailySlots[slot.id]={sha256:slot.language,publishAt,submittedAt:iso};
  }
 }
 assert.equal(Object.keys(state.jobs).length,2);
 assert.equal(state.jobs.kk.publishAt,'2026-12-04T09:30:00.000Z');
 assert.equal(state.jobs.ru.publishAt,'2026-12-04T15:30:00.000Z');
 assert.ok(dailyCoverage(state,new Date('2026-12-04T18:04:31Z')).every(s=>!s.overdue&&s.status==='scheduled'));
});
test('late work stays in the same day, leaves preparation time and spaces queued videos by an hour',()=>{
 const now=new Date('2026-12-04T15:10:00Z'),[kk,ru]=dailySlots(now),jobs={};
 const first=nextPublicationTime(kk,{now,jobs});assert.equal(first,'2026-12-04T15:40:00.000Z');
 jobs.kk={publishAt:first,smoke:false};
 assert.equal(nextPublicationTime(ru,{now,jobs}),'2026-12-04T16:40:00.000Z');
 const late=new Date('2026-12-04T17:27:33.285Z'),time=nextPublicationTime(kk,{now:late});
 assert.equal(time,'2026-12-04T17:57:34.000Z');
 assert.equal(nextPublicationTime(ru,{now:late,jobs:{kk:{publishAt:time}}}),null);
 assert.throws(()=>nextPublicationTime(kk,{now:new Date('2026-12-05T08:00:00Z')}),/context/);
 assert.throws(()=>nextPublicationTime({id:'2026-12-06T14:30',publishAt:'2026-12-06T09:30:00.000Z'},{now}),/context/);
});
test('unfinished and missed language slots are visible while completed and manual publications keep the cap',()=>{
 const now=new Date('2026-12-04T18:04:31Z');
 assert.equal(dailyCoverage({jobs:{},dailySlots:{}},now).filter(s=>s.overdue).length,2);
 const state={jobs:{x:{publishAt:'2026-12-04T09:30:00Z',delivery:{allLive:true}}},dailySlots:{'2026-12-04T14:30':{sha256:'x',submittedAt:'2026-12-04T06:55:00Z'}}};
 assert.deepEqual(dailyCoverage(state,now).map(s=>[s.language,s.status,s.overdue]),[['kk','live',false],['ru','not-prepared',true]]);
 assert.equal(dailySlot(new Date('2026-12-04T06:58:00Z'),{records:state.dailySlots}).language,'ru');
});
test('release committed before a runner dies is reused for the same slot',()=>{
 const state={completed:{}},slot='2026-12-03T14:30';
 reserveGeneration(state,slot,{key:'one'});state.completed.one={release:'https://github.com/x/y/releases/tag/auto-one'};
 assert.equal(generationReservation(state,slot),state.completed.one);
 assert.throws(()=>reserveGeneration(state,slot,{key:'two'}),/already reserved/);
 assert.equal(generationReservation(state,'2026-12-03T20:30'),null);
 assert.throws(()=>generationReservation(state,'invalid'),/Invalid/);
});
test('posting allowance counts scheduled posts as well as published posts',()=>{
 assertPostingRoom([{channelId:'x',sent:1,scheduled:1,limit:4,isAtLimit:false}],['x'],2);
 assert.throws(()=>assertPostingRoom([{channelId:'x',sent:1,scheduled:2,limit:4,isAtLimit:false}],['x'],2),/limit/);
 assert.throws(()=>assertPostingRoom([],['x']),/Missing/);
 assertPostingRoom([{channelId:'x',sent:999,scheduled:2,limit:null,isAtLimit:false}],['x'],2);
});

import {selectVoiceCache} from '../src/voice-cache.mjs';
test('durable narration storage stays bounded while retaining new partial work',()=>{
 const entries=[{name:'old',size:7},{name:'current-scene-1',size:4},{name:'current-scene-2',size:4}];
 assert.deepEqual(selectVoiceCache(entries,['old','current-scene-1'],10),{names:['current-scene-1','current-scene-2'],bytes:8});
 assert.deepEqual(selectVoiceCache(entries.slice(1),['current-scene-1','current-scene-2'],10).names,['current-scene-1','current-scene-2']);
});

import {publicationsOnDay} from '../src/daily.mjs';
test('manual trial and older public videos count toward the two-video local-day cap',()=>{
 const jobs={a:{publishAt:'2026-12-02T20:47:00Z',smoke:false},b:{publishAt:'2026-12-02T22:15:00Z',smoke:false},c:{publishAt:'2026-12-03T09:30:00Z',smoke:true}};
 assert.equal(publicationsOnDay(jobs,'2026-12-03'),2);
 assert.equal(publicationsOnDay(jobs,'2026-12-04'),0);
});

import {publicationDescription} from '../src/descriptions.mjs';
import {postInput} from '../src/social/publisher.mjs';
import {uploadMetadata} from '../src/social/youtube.mjs';
test('public short-video captions remove URL clutter and preserve facts and profile route',()=>{
 for(const language of ['kk','ru'])for(const platform of ['instagram','tiktok','youtube']){
  const info={status:'complete',title:'Zakup',language,captionStyle:'profile',captions:{[platform]:'Құрылыс материалы\n• Жеткізу құнын нақтылаңыз.\nhttps://prozakup.com.kz/\nApp Store: https://apps.apple.com/kz/app/zakup-kz/id6771825532\nGoogle Play: https://play.google.com/store/apps/details?id=kz.zakup.app\n#Zakup'}};
  const caption=publicationDescription(info,{platform});
  assert.doesNotMatch(caption,/https?:\/\/|utm_|apps.apple|play.google/);
  assert.ok(caption.includes('Жеткізу құнын нақтылаңыз.'));
  assert.ok(caption.endsWith('#Zakup'));
  if(platform!=='instagram')assert.ok(caption.includes('Instagram')&&caption.includes('@zakup.ai'));
  const payload=platform==='youtube'?uploadMetadata(info,null,'private').snippet.description:postInput({info,publishAt:'2026-12-10T13:00:00Z'},platform,'id','https://res.cloudinary.com/x/video/upload/a.mp4').text;
  assert.equal(payload,caption);
 }
});

import {quotaFailure} from '../src/social/limits.mjs';
import {recordFailure,retryAllowed} from '../src/reliability.mjs';
test('monthly API quota and provider capacity pauses resume only after their saved deadline',()=>{
 const now=new Date('2026-12-03T08:00:00Z'),state={};
 const retry=recordFailure(state,'social',quotaFailure('monthly allowance',2*86400000),{now});
 assert.equal(retry.kind,'retry');assert.equal(retry.code,'ACCOUNT_LIMIT');
 assert.equal(retryAllowed(retry,new Date('2026-12-04T08:00:00Z')),false);
 assert.equal(retryAllowed(retry,new Date('2026-12-05T08:00:00Z')),true);
});

import {assertSlotLanguage} from '../src/daily.mjs';
test('Kazakh and Russian are pinned to their own daily slots and verified before publication',()=>{
 for(const day of ['2026-12-04','2027-01-01','2027-07-01']){
  const afternoon=dailySlot(new Date(day+'T08:47:00Z')),evening=dailySlots(new Date(day+'T14:47:00Z'))[1];
  assert.equal(afternoon.language,'kk');assert.equal(evening.language,'ru');
  assert.doesNotThrow(()=>assertSlotLanguage(afternoon,'kk'));
  assert.throws(()=>assertSlotLanguage(afternoon,'ru'),/language/);
  assert.throws(()=>assertSlotLanguage(evening,'kk'),/language/);
 }
});
