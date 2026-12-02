import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
export const HOOKS_PER_TEMPLATE=12;
export async function loadHookBank(root){
 const manifest=JSON.parse(await fs.readFile(path.join(root,'content/hooks.json'),'utf8'));
 const bank=new Map();
 for(const entry of manifest.families){
  const family=JSON.parse(await fs.readFile(path.join(root,entry.file),'utf8'));
  assert.equal(family.id,entry.id);assert.equal(family.audience,entry.audience);
  assert.equal(family.hooks.length,HOOKS_PER_TEMPLATE);
  for(const lang of ['kk','ru']){
   const seen=new Set();
   for(const h of family.hooks){
    const text=h.screen[lang];
    assert.ok(text&&text.length<=95&&text.split(/\s+/).length<=15,'Hook must be a short opening: '+family.id);
    assert.ok(!seen.has(text),'Duplicate opening within family: '+family.id);seen.add(text);
    assert.ok(Number.isInteger(h.focus)&&h.focus>=0&&h.focus<3);
   }
  }
  bank.set(family.id,family);
 }
 return {manifest,bank};
}
export function campaignLink(audience,topicId,hookId,platform,audiences){
 assert.ok(['instagram','tiktok','youtube'].includes(platform));
 const target=new URL(audiences[audience].url);
 target.searchParams.set('utm_source',platform);
 target.searchParams.set('utm_medium','organic_video');
 target.searchParams.set('utm_campaign','zakup_'+audience);
 target.searchParams.set('utm_content',topicId+'_'+hookId);
 return target.href;
}
export function assignHooks(topic,definition,bank,audiences){
 const family=bank.get(topic.hookFamilyId);assert.ok(family,'Missing hook family');
 assert.equal(family.audience,topic.audience,'Wrong audience hook family');
 const lang=topic.language,kk=lang==='kk',a=audiences[topic.audience];
 topic.hooks=family.hooks.map((h,index)=>{
  const payoffScene=h.focus===0?1:2;
  const payoff=definition?.checks?.[lang]?.[h.focus]||topic.scenes[payoffScene].narration;
  assert.ok(topic.scenes[payoffScene].narration.includes(payoff),'Hook payoff missing from script');
  const firstShot=topic.audience==='seller'?(kk?'Дүкенге арналған тақырып пен тауар, баға, қалдық карточкасын көрсетіңіз.':'Покажите заголовок для магазина и карточку товара, цены, остатка.'):
   topic.audience==='driver'?(kk?'Жүргізушіге арналған тақырып пен көлік деректері немесе қосылу кезеңдерін көрсетіңіз.':'Покажите заголовок для водителя и данные машины или этапы подключения.'):
   (kk?'Нақты тауарды немесе санатты hook-пен бірге көрсетіңіз. Атауын қосымша жолға қойыңыз.':'Покажите реальный товар или категорию вместе с hook. Название вынесите во вторую строку.');
  const context=topic.product?.name||definition?.label?.[lang]||topic.title;
  return {
   id:h.id,audience:topic.audience,screen:h.screen[lang],narration:h.screen[lang].replaceAll('Zakup-қа','Закупқа').replaceAll('Zakup-пен','Закуппен').replaceAll('Zakup-та','Закупта').replaceAll('Zakup','Закуп'),context,
   openingSecondsTarget:[2,4],payoff,payoffSceneIndex:payoffScene,
   bodySceneOrder:payoffScene===1?[1,2]:[2,1],firstShot,
   primaryAction:a.cta[lang].action,primaryDestination:a.url,
   campaignLinks:Object.fromEntries(['instagram','tiktok','youtube'].map(p=>[p,campaignLink(topic.audience,topic.id,h.id,p,audiences)])),
   editorialShortlist:family.editorialShortlist.includes(h.id),
   performanceStatus:'untested',measuredResults:null,variantIndex:index+1
  };
 });
 topic.title=topic.hooks[0].screen;
 Object.assign(topic.scenes[0],{headline:topic.hooks[0].screen,narration:topic.hooks[0].narration,duration:4,shot:topic.hooks[0].firstShot});
 Object.assign(topic.scenes.at(-1),a.cta[lang],{shot:kk?'Бір негізгі әрекет, Instagram аккаунты, «Сілтемелер профильде» жазуы және экранда сайт мекенжайы.':'Одно основное действие, аккаунт Instagram, «Ссылки в профиле» и адрес сайта на экране.'});
 topic.conversionGoal=a.goal;
 return topic;
}
export function hookStatistics(topics,manifest){
 const all=topics.flatMap(t=>t.hooks.map(h=>({topic:t.id,language:t.language,...h})));
 const unique=new Set(all.map(h=>h.language+'|'+h.screen));
 return {
  hookFamilies:manifest.families.length,
  authoredBilingualHookPairs:manifest.families.length*HOOKS_PER_TEMPLATE,
  authoredLanguageHookRecords:manifest.families.length*HOOKS_PER_TEMPLATE*2,
  hookAssignments:all.length,uniqueHookOpenings:unique.size,
  hooksByAudience:Object.fromEntries(['buyer','seller','driver'].map(a=>[a,all.filter(h=>h.audience===a).length])),
  templatesByAudience:Object.fromEntries(['buyer','seller','driver'].map(a=>[a,topics.filter(t=>t.audience===a).length]))
 };
}
