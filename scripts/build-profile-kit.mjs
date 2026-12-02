import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {requireSocialLinks} from '../src/descriptions.mjs';
const read=async p=>JSON.parse(await fs.readFile(p,'utf8')),json=o=>JSON.stringify(o,null,2)+'\n';
const cfg=await read('config/profile-kit.json'),channels=await read('config/channels.json'),brand=await read('config/brand.json'),audiences=await read('content/acquisition/audiences.json');
requireSocialLinks(channels);
assert.equal(cfg.version,1);assert.ok(['kk','ru'].includes(cfg.defaultLanguage));
assert.equal(channels.website,brand.website,'Website differs between brand and channels');
const repo='galymzhan120202-cyber/Zakup-Video-Bot',raw='https://raw.githubusercontent.com/'+repo+'/main/';
const urls={website:channels.website,catalog:new URL('/catalog/',channels.website).href,registration:audiences.buyer.url,
 android:brand.apps.android,ios:brand.apps.ios,seller:audiences.seller.url,driver:audiences.driver.url,
 instagram:channels.instagram,tiktok:channels.tiktok,youtube:channels.youtube};
for(const url of Object.values(urls)){const u=new URL(url);assert.equal(u.protocol,'https:');assert.ok(!u.username&&!u.password);}
assert.equal(new URL(urls.android).searchParams.get('id'),'kz.zakup.app');
assert.ok(new URL(urls.ios).pathname.endsWith('/id6771825532'));
assert.equal(new URL(urls.seller).hash,'#sellers');assert.equal(new URL(urls.driver).hash,'#drivers');
const logoBytes=await fs.readFile(cfg.logoSource);
assert.equal(logoBytes.subarray(1,4).toString(),'PNG');
const width=logoBytes.readUInt32BE(16),height=logoBytes.readUInt32BE(20);
assert.equal(width,height);assert.ok(width>=98);
const logo={path:'profile-kit/zakup-logo.png',downloadUrl:raw+'profile-kit/zakup-logo.png',sourcePath:cfg.logoSource,
 sha256:createHash('sha256').update(logoBytes).digest('hex'),width,height,mimeType:'image/png',originalUnmodified:true};
const links=cfg.clientLinkOrder.map((id,index)=>({id,priority:index+1,title:cfg.linkLabels[id],url:urls[id]}));
const link=(id,lang)=>({id,title:cfg.linkLabels[id][lang],url:urls[id]});
const outputs=new Map(),profiles={},counts=[];
outputs.set('profile-kit/zakup-logo.png',logoBytes);
outputs.set('profile-kit/links.json',json({version:1,links}));
outputs.set('profile-kit/links.csv',[['id','title_kk','title_ru','url'],...links.map(l=>[l.id,l.title.kk,l.title.ru,l.url])].map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
for(const [platform,p]of Object.entries(cfg.platforms)){
 profiles[platform]={profileUrl:urls[platform],displayName:cfg.displayName,avatar:logo.downloadUrl,website:urls.website,
  localized:{},fieldGuidance:cfg.usage[platform],applicationStatus:p.applicationStatus||'prepared-not-applied',
  ...(p.applicationNote?{applicationNote:p.applicationNote}:{}),
  ...(p.websiteAvailable===false?{websiteAvailable:false}:{} )};
 for(const lang of cfg.languages){
  const description=(p.websiteAvailable===false?p.noWebsiteBio[lang]:p.bio[lang])+(p.descriptionLinkOrder?'\n\n'+p.descriptionLinkOrder.map(id=>cfg.linkLabels[id][lang]+': '+urls[id]).join('\n'):'');
  const count=[...description].length;assert.ok(count<=p.bioBudget,platform+'/'+lang+' exceeds editorial budget: '+count);
  if(p.noWebsiteBio)assert.ok([...p.noWebsiteBio[lang]].length<=p.bioBudget);
  const planned=p.profileLinkOrder.map(id=>link(id,lang));
  const selected=p.websiteAvailable===false?[]:planned;
  profiles[platform].localized[lang]={description,characters:count,editorialCharacterBudget:p.bioBudget,
   ...(p.noWebsiteBio?{descriptionWhenWebsiteUnavailable:p.noWebsiteBio[lang]}:{}),
   profileLinks:selected,
   ...(p.websiteAvailable===false?{descriptionWhenWebsiteAvailable:p.bio[lang],profileLinksWhenWebsiteAvailable:planned}:{}),
   otherNetworks:['instagram','tiktok','youtube'].filter(p=>p!==platform).map(id=>link(id,lang))};
  outputs.set('profile-kit/'+platform+'/'+lang+'-bio.txt',description+'\n');
  outputs.set('profile-kit/'+platform+'/'+lang+'-links.txt',selected.map(l=>l.title+'\n'+l.url).join('\n\n')+'\n');
  if(p.noWebsiteBio)outputs.set('profile-kit/'+platform+'/'+lang+'-bio-no-website.txt',p.noWebsiteBio[lang]+'\n');
  counts.push({platform,language:lang,characters:count,budget:p.bioBudget,profileLinks:selected.length});
 }
 outputs.set('profile-kit/'+platform+'/profile.json',json(profiles[platform]));
}
const manifest={version:1,brand:cfg.displayName,defaultLanguage:cfg.defaultLanguage,
 purpose:'Profile setup assets and copy, not video captions or a profile-changing API.',
 sourceFiles:['config/profile-kit.json','config/channels.json','config/brand.json','content/acquisition/audiences.json',cfg.logoSource],
 logo,links,profiles,
 applicationStatus:'prepared-not-applied',
 automationPolicy:'Profile preparation does not enable video generation or social publishing.',
 docs:cfg.sourceDocs};
outputs.set('profile-kit/manifest.json',json(manifest));
outputs.set('profile-kit/VALIDATION.json',json({version:1,platforms:3,languages:cfg.languages,uniqueLinks:links.length,counts,
 logo:{sha256:logo.sha256,width,height,originalUnmodified:true},urlValidation:'Syntax, expected destinations and canonical source consistency; HTTP evidence in LINK-CHECKS.json.',
 liveProfilesChanged:false}));
const example=['# Zakup AI — профиль жинағы','',
 'Instagram, TikTok және YouTube профильдеріне арналған бірдей түпнұсқа логотип, қазақша/орысша био және клиент сілтемелері. Бұл файлдар дайын. Профильге енгізу күйі manifest.json ішінде бөлек көрсетілген; иесінің хабарламасы агенттің тексеруімен тең емес.','',
 '[Логотипті жүктеу]('+logo.downloadUrl+') · [Агентке арналған manifest.json](manifest.json) · [Барлық сілтемелер](links.json) · [Енгізу тапсырмасы](APPLY-INSTRUCTIONS.md)','',
 '## Негізгі сілтемелер','',
 '| Мақсат | Мекенжай |','|---|---|',
 ...links.map(l=>'| '+l.title.kk+' | ['+l.url+']('+l.url+') |'),'',
 '## Дайын сипаттамалар','',
 ...Object.entries(profiles).flatMap(([platform,p])=>[
  '### '+platform,'',
  'Профиль: '+p.profileUrl,'',
  'Атау: '+p.displayName,'',
  'Қолданылу күйі: '+p.applicationStatus,'',
  ...(p.applicationNote?[p.applicationNote,'']:[]),
  'Қазақша ('+p.localized.kk.characters+' таңба):','',
  '~~~text',p.localized.kk.description,'~~~','',
  'Орысша ('+p.localized.ru.characters+' таңба):','',
  '~~~text',p.localized.ru.description,'~~~','',
  '['+platform+' JSON]('+platform+'/profile.json) · [KK мәтін]('+platform+'/kk-bio.txt) · [RU мәтін]('+platform+'/ru-bio.txt)','',
  cfg.usage[platform],''
 ]),
 '## Қолдану','',
 'Негізгі тіл — қазақша. Екі тілді қысқа биоға қатар жапсырмаңыз; орысша нұсқа ауыстыруға немесе YouTube аударма өрісіне арналған.',
 'Instagram үшін сайт, Android, iPhone, TikTok және YouTube сілтемелері кезекпен дайын. Дүкен/жүргізуші қосылуы сайттағы Серіктестер бөлімінде.',
 'TikTok үшін қазір kk-bio.txt және kk-bio-no-website.txt Instagram @zakup.ai профиліне бағыттайды. Website өрісі қолжетімсіз болғандықтан profileLinks бос; болашақ сайт сілтемесі profileLinksWhenWebsiteAvailable ішінде. Өріс ашылып тексерілгенде config/profile-kit.json арқылы режимді өзгертіп, жинақты қайта жасаңыз.',
 'YouTube-та сайт бірінші, одан кейін қосымшалар, каталог, тіркелу, серіктестер және басқа әлеуметтік желілер қойылады.',
 '256×256 PNG — сайттағы түпнұсқа логотиптің өзгермеген көшірмесі. Үш платформада бір файлды жүктеп, дөңгелек қиылуын тексеріңіз; бұл жаңадан салынған немесе үлкейтілген логотип емес.',
 'Ағымдағы handle/username және channel ID өзгертілмейді. Ақпарат тек тиісті Zakup аккаунтына енгізіледі.','',
 '## Қайта құрастыру','',
 '~~~sh','node scripts/build-profile-kit.mjs','node scripts/build-profile-kit.mjs --check','~~~','',
 'Желі URL-дері тек config/channels.json ішінде; мобильді қосымшалар config/brand.json ішінде; мәтіндер config/profile-kit.json ішінде басқарылады. Генератор сыртқы аккаунттарға кірмейді, API кілтін қолданбайды.',''
];
outputs.set('profile-kit/README.md',example.join('\n'));
const check=process.argv.includes('--check');
for(const [file,data]of outputs){
 const expected=Buffer.isBuffer(data)?data:Buffer.from(data);
 if(check){assert.deepEqual(await fs.readFile(file),expected,'Stale generated file: '+file);}
 else{await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,expected);}
}
console.log(json({mode:check?'checked':'built',files:outputs.size,links:links.length,counts,logo:{width,height,sha256:logo.sha256}}));
