import test from 'node:test';
import assert from 'node:assert/strict';
import {profileCTA} from '../src/profile-cta.mjs';
import {readFileSync} from 'node:fs';
import channels from '../config/channels.json' with {type:'json'};
import {buildDescription,platforms,requireSocialLinks} from '../src/descriptions.mjs';
import {postInput} from '../src/social/publisher.mjs';
import {uploadMetadata} from '../src/social/youtube.mjs';
const base='Zakup\nhttps://prozakup.com.kz/\nApp Store: https://apps.apple.com/kz/app/zakup-kz/id6771825532\nGoogle Play: https://play.google.com/store/apps/details?id=kz.zakup.app\nhttps://prozakup.com.kz/partners/?utm_source=test#sellers';
for(const language of ['kk','ru'])for(const platform of platforms)test(language+' '+platform+' caption matches API payload and preserves links',()=>{
 const caption=buildDescription(base,{platform,language,strict:true});
 const notice=profileCTA(language,{platform}).notice;
 assert.ok(caption.startsWith(notice+'\n\n'+base));
 assert.equal(caption.split(notice).length-1,1);
 assert.ok(caption.includes('prozakup.com.kz'));
 assert.ok(notice.includes(language==='kk'?'браузерге':'в браузере'));
 assert.ok(caption.includes(language==='kk'?'Біз басқа желілерде:':'Мы также здесь:'));
 for(const p of platforms)assert.equal(caption.includes(channels[p]),p!==platform);
 assert.equal(buildDescription(caption,{platform,language,strict:true}),caption);
 const info={status:'complete',title:'Zakup',language,captions:{[platform]:caption}};
 const actual=platform==='youtube'?uploadMetadata(info,null,'private').snippet.description:postInput({info,publishAt:'2026-12-10T13:00:00Z'},platform,'test','https://res.cloudinary.com/a/video/upload/a.mp4').text;
 assert.equal(actual,caption);
});
test('missing or placeholder profiles allow generation but block publishing',()=>{
 for(const invalid of ['', 'https://www.instagram.com/your_account/', 'https://evil.example/account']){
  const links={...channels,instagram:invalid};
  assert.doesNotThrow(()=>buildDescription(base,{platform:'youtube',language:'kk',links}));
  assert.throws(()=>requireSocialLinks(links));
  assert.throws(()=>buildDescription(base,{platform:'youtube',language:'kk',links,strict:true}));
 }
});
test('duplicate profile URLs and base URLs are not appended twice',()=>{
 const caption=buildDescription(base+'\nhttps://prozakup.com.kz/\n'+channels.instagram,{platform:'youtube',language:'ru'});
 assert.equal(caption.split(channels.instagram).length-1,1);
 assert.equal(caption.split('https://prozakup.com.kz/\n').length-1,1);
});
test('updated config replaces old appended block and preserves campaign link',()=>{
 const old=buildDescription(base,{platform:'youtube',language:'kk'});
 const links={...channels,instagram:'https://www.instagram.com/verified_new/'};
 const updated=buildDescription(old,{platform:'youtube',language:'kk',links});
 assert.ok(updated.startsWith(profileCTA('kk').notice+'\n\n'+base));assert.ok(!updated.includes(channels.instagram));assert.ok(updated.includes(links.instagram));
 assert.throws(()=>buildDescription('x'.repeat(2200),{platform:'instagram',language:'kk',strict:true}));
});
test('saved legacy captions receive a profile CTA at publication without duplicate notices',()=>{
 for(const language of ['kk','ru'])for(const platform of platforms){
  const legacy=base+'\n'+(language==='kk'?'Қосымша сілтемелері сипаттамада. Сілтемелер сипаттамада.':'Ссылки на приложение в описании. Ссылки в описании.');
  const info={status:'complete',title:'Zakup',language,captions:{[platform]:legacy}};
  const actual=platform==='youtube'?uploadMetadata(info,null,'private').snippet.description:postInput({info,publishAt:'2030-01-01T13:00:00Z'},platform,'test','https://res.cloudinary.com/a/video/upload/a.mp4').text;
  assert.ok(actual.startsWith(profileCTA(language,{platform}).notice+'\n\n'+base));
  assert.doesNotMatch(actual,/сипаттамада|в описании/);
  assert.equal(buildDescription(actual,{platform,language,strict:true}),actual);
 }
});
test('all baseline and audience scripts direct viewers to the profile and on-screen website',()=>{
 const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
 const stories=read('../content/stories.json'),audiences=read('../content/acquisition/audiences.json');
 const scenes=[...stories.topics.map(t=>({language:t.language,...t.scenes.at(-1)})),
  ...Object.values(audiences).flatMap(a=>Object.entries(a.cta).map(([language,s])=>({language,...s})))];
 assert.equal(scenes.length,20);
 for(const s of scenes){
  assert.ok(s.narration.endsWith(profileCTA(s.language).spoken));
  assert.doesNotMatch(s.narration,/сипаттамада|в описании/);
  assert.ok(s.narration.length<=300);
 }
});
test('TikTok points to Instagram and refreshes notices from previously saved captions',()=>{
 for(const language of ['kk','ru']){
  const previous=buildDescription(base,{platform:'instagram',language,strict:true});
  const current=buildDescription(previous,{platform:'tiktok',language,strict:true});
  assert.ok(current.startsWith(language==='kk'?'Сілтемелер Instagram профилінде: @zakup.ai.':'Ссылки в профиле Instagram: @zakup.ai.'));
  assert.equal(buildDescription(current,{platform:'tiktok',language,strict:true}),current);
  const links={...channels,instagram:'https://www.instagram.com/zakup_new/'};
  const renamed=buildDescription(current,{platform:'tiktok',language,links,strict:true});
  assert.ok(renamed.includes('@zakup_new'));
  assert.ok(!renamed.includes('@zakup.ai'));
  assert.ok(!renamed.includes(channels.instagram));
  const moved=buildDescription(current,{platform:'instagram',language,strict:true});
  assert.ok(moved.startsWith(profileCTA(language).notice));
  assert.ok(!moved.includes('Instagram профилінде:'));
  assert.ok(!moved.includes('в профиле Instagram:'));
 }
});
