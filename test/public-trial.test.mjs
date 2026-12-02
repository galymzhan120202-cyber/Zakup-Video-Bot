import test from 'node:test';
import assert from 'node:assert/strict';
import {trialPublicationTime} from '../src/social/trial.mjs';
test('manual publication rejects missed slots, invalid dates and distant dates',()=>{
 const now=new Date('2026-12-03T00:00:00Z');
 for(const value of ['bad','2026-12-02T23:59:00Z','2026-12-03T00:02:00Z','2026-12-03T02:00:00Z'])assert.throws(()=>trialPublicationTime(value,now),/between two and sixty/);
 assert.equal(trialPublicationTime('2026-12-03T00:05:00Z',now),'2026-12-03T00:05:00.000Z');
});
