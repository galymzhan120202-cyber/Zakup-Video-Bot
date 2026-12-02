import test from 'node:test';
import assert from 'node:assert/strict';
import channels from '../config/channels.json' with {type:'json'};
import {buildDescription,platforms,requireSocialLinks} from '../src/descriptions.mjs';
import {postInput} from '../src/social/publisher.mjs';
import {uploadMetadata} from '../src/social/youtube.mjs';
const base='Zakup\nhttps://prozakup.com.kz/\nApp Store: https://apps.apple.com/kz/app/zakup-kz/id6771825532\nGoogle Play: https://play.google.com/store/apps/details?id=kz.zakup.app\nhttps://prozakup.com.kz/partners/?utm_source=test#sellers';
for(const language of ['kk','ru'])for(const platform of platforms)test(language+' '+platform+' caption matches API payload and preserves links',()=>{
 const caption=buildDescription(base,{platform,language,strict:true});
 assert.ok(caption.startsWith(base));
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
 assert.ok(updated.startsWith(base));assert.ok(!updated.includes(channels.instagram));assert.ok(updated.includes(links.instagram));
 assert.throws(()=>buildDescription('x'.repeat(2200),{platform:'instagram',language:'kk',strict:true}));
});
