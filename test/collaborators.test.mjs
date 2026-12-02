import test from 'node:test';
import assert from 'node:assert/strict';
import {postInput,instagramCollaborators} from '../src/social/publisher.mjs';
test('Instagram invites configured collaborator; TikTok has no collaborator metadata',()=>{
 const job={info:{language:'kk',captions:{instagram:'Zakup',tiktok:'Zakup'}},publishAt:'2030-01-01T13:00:00Z'};
 const ig=postInput(job,'instagram','id','https://res.cloudinary.com/a/video/upload/v.mp4',{draft:true});
 assert.deepEqual(ig.metadata.instagram.collaborators,['zakupkz_official']);
 assert.equal(ig.saveToDraft,true);assert.equal(ig.schedulingType,'automatic');
 assert.equal(postInput(job,'tiktok','id','https://res.cloudinary.com/a/video/upload/v.mp4').metadata.instagram,undefined);
 assert.deepEqual(postInput({...job,instagramCollaborators:[]},'instagram','id','https://res.cloudinary.com/a/video/upload/v.mp4').metadata.instagram.collaborators,[]);
});
test('invalid, duplicate and self collaborators are rejected',()=>{
 for(const v of [['@name'],['https://instagram.com/a'],['a','A'],['zakup.ai'],Array(6).fill('x'),null])assert.throws(()=>instagramCollaborators(v));
});
