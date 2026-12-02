import test from 'node:test';
import assert from 'node:assert/strict';
import {dailySlot,generationReservation,reserveGeneration} from '../src/daily.mjs';
import {assertPostingRoom} from '../src/social/limits.mjs';
test('two Almaty slots are independent, late and off-hours runs cannot create posts',()=>{
 assert.deepEqual(dailySlot(new Date('2026-12-03T08:47:00Z')),{id:'2026-12-03T14:30',publishAt:'2026-12-03T09:30:00.000Z',language:'kk'});
 assert.equal(dailySlot(new Date('2026-12-03T09:17:00Z')).id,'2026-12-03T14:30');
 assert.equal(dailySlot(new Date('2026-12-03T09:20:00Z')),null);
 assert.equal(dailySlot(new Date('2026-12-03T09:47:00Z')),null);
 assert.equal(dailySlot(new Date('2026-12-03T14:47:00Z')).id,'2026-12-03T20:30');
 assert.equal(dailySlot(new Date('2026-12-03T23:47:00Z')),null);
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
  const afternoon=dailySlot(new Date(day+'T08:47:00Z')),evening=dailySlot(new Date(day+'T14:47:00Z'));
  assert.equal(afternoon.language,'kk');assert.equal(evening.language,'ru');
  assert.doesNotThrow(()=>assertSlotLanguage(afternoon,'kk'));
  assert.throws(()=>assertSlotLanguage(afternoon,'ru'),/language/);
  assert.throws(()=>assertSlotLanguage(evening,'kk'),/language/);
 }
});
