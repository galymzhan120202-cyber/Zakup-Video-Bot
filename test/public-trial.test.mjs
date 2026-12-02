import test from 'node:test';
import assert from 'node:assert/strict';
import {trialPublicationTime,samePublicationTime} from '../src/social/trial.mjs';
test('manual publication rejects missed slots, invalid dates and distant dates',()=>{
 const now=new Date('2026-12-03T00:00:00Z');
 for(const value of ['bad','2026-12-02T23:59:00Z','2026-12-03T00:02:00Z','2026-12-03T02:00:00Z'])assert.throws(()=>trialPublicationTime(value,now),/between two and sixty/);
 assert.equal(trialPublicationTime('2026-12-03T00:05:00Z',now),'2026-12-03T00:05:00.000Z');
});

test('YouTube returns scheduled time at second precision; only matching seconds are accepted',()=>{
 const now=new Date('2026-12-03T00:00:00Z');
 assert.equal(trialPublicationTime('2026-12-03T00:05:00.664Z',now),'2026-12-03T00:05:00.000Z');
 assert.equal(samePublicationTime('2026-12-03T00:05:00Z','2026-12-03T00:05:00.664Z'),true);
 assert.equal(samePublicationTime('2026-12-03T00:05:01Z','2026-12-03T00:05:00.664Z'),false);
 assert.equal(samePublicationTime(undefined,'bad'),false);
});

test('resuming a trial can give Buffer processing time without changing the YouTube schedule',async()=>{
 const {postInput}=await import('../src/social/publisher.mjs');
 const job={publishAt:'2026-12-03T00:05:00Z',bufferPublishAt:'2026-12-03T00:10:00Z',instagramCollaborators:['zakupkz_official'],info:{language:'kk',captions:{instagram:'Zakup-қа жазылыңыз.'}}};
 const input=postInput(job,'instagram','ig','https://res.cloudinary.com/a/video/upload/x.mp4');
 assert.equal(input.dueAt,'2026-12-03T00:10:00.000Z');
 assert.equal(job.publishAt,'2026-12-03T00:05:00Z');
 assert.deepEqual(input.metadata.instagram.collaborators,['zakupkz_official']);
 assert.equal(input.needsApproval,false);
});
