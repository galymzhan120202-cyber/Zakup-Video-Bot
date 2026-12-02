import test from 'node:test';
import assert from 'node:assert/strict';
import {dailySlot,generationReservation,reserveGeneration} from '../src/daily.mjs';
import {assertPostingRoom} from '../src/social/limits.mjs';
test('two Almaty slots are independent, late and off-hours runs cannot create posts',()=>{
 assert.deepEqual(dailySlot(new Date('2026-12-03T08:47:00Z')),{id:'2026-12-03T14:30',publishAt:'2026-12-03T09:30:00.000Z'});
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
