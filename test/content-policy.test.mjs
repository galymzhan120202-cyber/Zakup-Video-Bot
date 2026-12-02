import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {ROOT} from '../src/model.mjs';
import {loadHookBank,assignHooks} from '../src/hooks.mjs';
import {productionTopic} from '../src/production.mjs';
import {publicationDescription} from '../src/descriptions.mjs';
import {assertDriverAdvice} from '../src/content-policy.mjs';
import {publish} from '../src/social/publisher.mjs';
const read=async p=>JSON.parse(await fs.readFile(new URL(p,import.meta.url),'utf8'));
test('all 144 delivery variants have no driver recruitment in hooks, narration or captions',async()=>{
 const topics=await read('../content/acquisition/topics.json'),audiences=await read('../content/acquisition/audiences.json'),{bank}=await loadHookBank(ROOT);
 let count=0;
 for(const d of topics.filter(t=>t.audience==='driver'))for(const language of ['kk','ru']){
  const scene=(kind,narration)=>({kind,narration,headline:'Материал',label:'ZAKUP',body:'Материал',visual:kind==='cta'?'cta':'catalog',duration:4,action:'Каталог'});
  const t={id:'campaign-'+d.id+'-'+language,title:d.title[language],description:d.title[language],language,audience:'driver',hookFamilyId:d.id,tags:['Zakup'],sourceRefs:[audiences.driver.url],scenes:[scene('hook',d.title[language]),scene('feature',d.checks[language][0]),scene('feature',d.checks[language].slice(1).join(' ')),scene('cta',audiences.driver.cta[language].narration)]};
  assignHooks(t,d,bank,audiences);
  for(const hook of t.hooks){
   const candidate=productionTopic(t,hook);assert.doesNotThrow(()=>assertDriverAdvice(candidate));
   for(const platform of ['instagram','tiktok','youtube']){
    const caption=publicationDescription({...candidate,captionStyle:'profile'},{platform});
    assert.doesNotMatch(caption,/өтінім|тіркел|подключ|регистрац|заявк|#drivers/iu);
   }
   assert.equal(new URL(hook.primaryDestination).pathname,'/');count++;
  }
 }
 assert.equal(count,144);
});
test('retired driver voiceover cannot be published even if its new caption is clean',async()=>{
 const kit={sha256:'old',info:{topicId:'campaign-driver-delivery-kk-h01',title:'Жеткізу',language:'kk',scenes:[{narration:'Жүргізуші болып қосылуға өтінім беріңіз.'}],captions:{instagram:'Сайт пен қосымша — профильде.'}}};
 let writes=0;
 await assert.rejects(()=>publish({state:{jobs:{},smokeVerified:true},kit,config:{enabled:true},save:async()=>{writes++;},client:{}}),/recruitment/);
 assert.equal(writes,0);
 assert.throws(()=>assertDriverAdvice({topicId:'campaign-driver-join-ru',scenes:[{narration:'Подайте заявку водителя в Закуп.'}]}),/recruitment/);
});
test('current profile kit does not offer driver recruitment links',async()=>{
 const cfg=await read('../config/profile-kit.json');
 assert.ok(!cfg.linkLabels.driver);assert.ok(!cfg.clientLinkOrder.includes('driver'));
 for(const p of Object.values(cfg.platforms)){
  assert.ok(!p.profileLinkOrder.includes('driver'));assert.ok(!p.descriptionLinkOrder?.includes('driver'));
  assert.doesNotMatch(Object.values(p.bio).join(' '),/серіктес болуға өтінім|заявка на сотрудничество/iu);
 }
 assert.deepEqual(cfg.platforms.instagram.profileLinkOrder,['website','android','ios','tiktok','youtube']);
});

test('delivery costs being added are ordinary advice, while driver joining is blocked',()=>{
 assert.doesNotThrow(()=>assertDriverAdvice({audience:'driver',title:'Материал бағасына жеткізу қосылды ма?'}));
 assert.throws(()=>assertDriverAdvice({audience:'driver',scenes:[{narration:'Жүргізуші болып Закупқа қосылыңыз.'}]}),/recruitment/);
});
