import fs from 'node:fs/promises';
import path from 'node:path';
const csv=rows=>rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
export async function exportHookKit(out,topics,counts,audiences,bank){
 const root=path.join(out,'hooks');await fs.mkdir(root,{recursive:true});await fs.mkdir(path.join(root,'by-audience'),{recursive:true});
 const rows=[['topic','audience','language','hook_id','opening','spoken','context','payoff','payoff_scene','body_scene_order','first_shot','action','instagram_link','tiktok_link','youtube_link','editorial_shortlist','results']];
 const shortlist=['# Материалдар, дүкендер және жеткізу туралы hook қоры','','Hook — алғашқы 2–4 секундқа арналған жоспар. Мәтін ұзақтығын нақты дыбыспен тексеріңіз. Негізгі ойды алғашқы сөйлемнен көрсетіп, жауап беретін көріністі бірден жалғаңыз.',''];
 const represented=new Set(),measure=[['audience','topic','hook_id','platform','date','views','views_3_seconds','completed_views','link_clicks','buyer_registrations','app_installs','applications','verified_partners','notes']];
 for(const t of topics){
  const txt=[t.title,'Аудитория: '+t.audience,'Контекст: '+(t.product?.name||t.category),''];
  for(const h of t.hooks){
   rows.push([t.id,t.audience,t.language,h.id,h.screen,h.narration,h.context,h.payoff,h.payoffSceneIndex,h.bodySceneOrder.join(' → '),h.firstShot,h.primaryAction,h.campaignLinks.instagram,h.campaignLinks.tiktok,h.campaignLinks.youtube,h.editorialShortlist,'']);
   txt.push(h.id+' — '+h.screen,'Диктор: '+h.narration,'Жауап: '+h.payoff,'Көрініс реті: hook → '+h.bodySceneOrder.join(' → ')+' → CTA','Алғашқы кадр: '+h.firstShot,'Әрекет: '+h.primaryAction,'Сілтеме: '+h.primaryDestination,'');
  }
  await fs.writeFile(path.join(root,t.id+'.txt'),txt.join('\n')+'\n');
  const key=t.hookFamilyId+'|'+t.language;
  if(!represented.has(key)&&t.kind!=='product'){
   represented.add(key);shortlist.push('## '+t.audience+' / '+t.language+' / '+t.title,'');
   for(const h of t.hooks.filter(h=>h.editorialShortlist))shortlist.push('- **'+h.id+'** '+h.screen+' → '+h.primaryAction);
   shortlist.push('');
  }
  if(['order','cement','seller-join','seller-offers','driver-join','driver-mobile'].includes(t.hookFamilyId)&&t.kind!=='product'){
   for(const h of t.hooks.filter(h=>h.editorialShortlist))measure.push([t.audience,t.id,h.id,'','','','','','','','','','','']);
  }
 }
 await fs.writeFile(path.join(root,'ALL-HOOKS.csv'),csv(rows));
 for(const a of ['buyer','seller','driver'])await fs.writeFile(path.join(root,'by-audience',a+'.csv'),csv([rows[0],...rows.slice(1).filter(r=>r[1]===a)]));
 await fs.writeFile(path.join(root,'SHORTLIST.md'),shortlist.join('\n')+'\n');
 await fs.writeFile(path.join(root,'MEASUREMENT.csv'),csv(measure));
 await fs.writeFile(path.join(root,'AUDIENCES.json'),JSON.stringify(audiences,null,2)+'\n');
 await fs.writeFile(path.join(root,'SOURCE-HOOKS.json'),JSON.stringify([...bank.values()],null,2)+'\n');
 await fs.writeFile(path.join(root,'HOW-TO.txt'),[
  '1. Бір аудиторияны таңдаңыз: сатып алушы, дүкен немесе жеткізу кеңесі.',
  '2. SHORTLIST.md ішіндегі үш бастапқы нұсқаның бірін таңдаңыз. Бұл — редактор таңдауы, нәтиже өлшенген жоқ.',
  '3. Hook-ті оқып, дәл сол сұраққа жауап беретін payoff көрінісін бірден қойыңыз. bodySceneOrder осы ретті көрсетеді.',
  '4. Бір негізгі әрекет қалдырыңыз: каталогты қарау, дүкен қосу немесе сайт пен қосымшаға өту.',
  '5. Сайт пен App Store / Google Play сілтемелерін сипаттамада сақтаңыз.',
  '6. Бір сценарийдің hook нұсқаларын салыстырғанда қалған мәтін, ұзақтық және аудиторияны бірдей ұстаңыз.',
  '7. Көрілім, бастапқы ұстап қалу, сілтеме басу және өтінім көрсеткіштерін MEASUREMENT.csv ішіне нақты дерекпен енгізіңіз. Белгісізін бос қалдырыңыз.',
  '8. UTM сілтемелері атауларды ажыратады; өлшеу үшін қолжетімді аналитика немесе платформаның есептері қажет. Бұл жинақ деректі өздігінен жинамайды.',
  '9. Дүкенге табыс немесе тапсырыс саны туралы уәде қоспаңыз. Жеткізу видеосында жүргізуші ретінде тіркелуге шақырмаңыз.',
  '10. Қазақша/орысша мәтінді және бренд атауларының айтылуын жариялау алдында қарап шығыңыз.',
  '',
  'Қор: '+counts.baseScriptTemplates+' сценарий; '+counts.hookAssignments+' hook қолданымы; '+counts.uniqueHookOpenings+' бірегей ашылу мәтіні.'
 ].join('\n')+'\n');
}
