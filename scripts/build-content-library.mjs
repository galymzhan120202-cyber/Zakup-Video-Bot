import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,GlobalFonts,loadImage} from '@napi-rs/canvas';
import {fitText} from '../src/draw.mjs';
import {validateCatalog} from '../src/model.mjs';

const out='prepared-content',read=async p=>JSON.parse(await fs.readFile(p,'utf8')),sha=s=>createHash('sha256').update(s).digest('hex');
const source=await read('content/library/products.json'),defs=await read('content/library/categories.json'),stories=await read('content/stories.json'),brand=await read('config/brand.json');
await fs.mkdir(out,{recursive:true});
for(const dir of ['assets/photos','assets/fonts','assets/brand','scripts','captions','covers'])await fs.mkdir(path.join(out,dir),{recursive:true});
await fs.copyFile('assets/fonts/Manrope.ttf',path.join(out,'assets/fonts/Manrope.ttf'));
await fs.copyFile('assets/fonts/Manrope-OFL.txt',path.join(out,'assets/fonts/Manrope-OFL.txt'));
await fs.copyFile('assets/brand/zakup-mark.png',path.join(out,'assets/brand/zakup-mark.png'));
const urls=[...new Set(source.products.flatMap(p=>p.images))],photos=[],errors=[];
let cursor=0;
async function worker(){
 while(cursor<urls.length){
  const url=urls[cursor++];
  try{
   const u=new URL(url);assert.equal(u.origin,'https://prozakup.com.kz');assert.ok(u.pathname.startsWith('/media/zakup/products/'));
   const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('HTTP '+r.status);
   assert.match(r.headers.get('content-type')||'',/^image\//);
   const bytes=Buffer.from(await r.arrayBuffer()),img=await loadImage(bytes),ext=u.pathname.split('.').at(-1).toLowerCase();
   assert.ok(['png','jpg','jpeg','webp'].includes(ext));
   const file='assets/photos/'+sha(url).slice(0,20)+'.'+ext;
   await fs.writeFile(path.join(out,file),bytes);
   photos.push({url,file,sha256:sha(bytes),width:img.width,height:img.height,bytes:bytes.length,small:Math.min(img.width,img.height)<500});
  }catch(e){errors.push({url,error:e.message});}
 }
}
await Promise.all([worker(),worker(),worker()]);
const images=new Map(photos.map(p=>[p.url,p])),topics=[];
const short=(t,n=82)=>t.length<=n?t:t.slice(0,n).replace(/\s+\S*$/,'').trim();
const cta=lang=>structuredClone(stories.topics.find(t=>t.language===lang).scenes.at(-1));
const base=(id,language,title,kind,sources,category)=>({id,language,title:short(title,98),kind,category,sourceRefs:sources,tags:['Zakup',language==='kk'?'құрылысматериалдары':'стройматериалы'],description:language==='kk'?'Таңдауға арналған қысқа кеңес. Zakup-қа жазылыңыз.':'Короткий совет по выбору. Подпишитесь на Zakup.',status:'script-template',requiresEditorialReview:true});
function makeScenes(def,lang,hook,product){
 const kk=lang==='kk',checks=def.checks[lang],label=def.label[lang];
 const intro=product?(kk?'Каталогтағы '+short(product.name,78)+' нұсқасын қарастырайық.':'Посмотрим на '+short(product.name,78)+' в каталоге.'):hook;
 return [
  {kind:'hook',label,headline:short(hook,145),body:product?short(product.name,155):(kk?'Сатып аларда сақтап алыңыз.':'Сохраните перед покупкой.'),narration:intro,visual:'catalog',duration:5,shot:product?'Actual product photo with complete source name; use text card when no photo exists.':'Native Zakup black hook card, large white headline, mint accent.'},
  {kind:'feature',label:kk?'БІРІНШІ ТЕКСЕРУ':'ПЕРВАЯ ПРОВЕРКА',headline:kk?'Қолдану мақсатын\nтексеріңіз':'Проверьте\nназначение',body:checks[0],narration:checks[0],visual:'compare',duration:8,shot:'Product label close-up or typography checklist. Do not fabricate specifications.'},
  {kind:'feature',label:kk?'САЛЫСТЫРУ':'СРАВНЕНИЕ',headline:kk?'Мәліметтерді\nнақтылаңыз':'Уточните\nдетали',body:short(checks[1],150),narration:checks.slice(1).join(' '),visual:'compare',duration:8,shot:'Two animated checklist items; show units only when present in the source.'},
  {...cta(lang),shot:'Native mint CTA; subscribe; website, App Store and Google Play. All URLs in caption.'}
 ];
}
for(const def of defs){
 const products=source.products.filter(p=>p.category===def.category);
 assert.ok(products.length,'Category has no product sources');
 for(const lang of ['kk','ru']){
  const kk=lang==='kk',hook=def.hook[lang],t=base('category-'+def.id+'-'+lang,lang,hook,'category',[products[0].url],def.category);
  t.scenes=makeScenes(def,lang,hook);t.productIds=products.map(p=>p.id);
  t.hooks=[{screen:hook,narration:hook},{screen:def.label[lang]+(kk?': үш тексеру':': три проверки'),narration:kk?'Сатып аларда осы үш тармақты тексеріңіз.':'Перед покупкой проверьте эти три пункта.'},{screen:kk?'Бағасын көрдіңіз.\nСипаттамасын ше?':'Цену увидели.\nА характеристики?',narration:kk?'Бағасын көрдіңіз. Енді қолданылуы мен сипаттамасын тексеріңіз.':'Вы увидели цену. Теперь проверьте назначение и характеристики.'}];
  t.visual={type:'brand-checklist',photo:null};topics.push(t);
 }
}
for(const p of source.products){
 const def=defs.find(d=>d.category===p.category);assert.ok(def);
 for(const lang of ['kk','ru']){
  const kk=lang==='kk',hook=kk?short(p.name,74)+': нені тексеру керек?':short(p.name,74)+': что проверить?';
  const t=base('product-'+p.id+'-'+lang,lang,hook,'product',[p.url],p.category);
  t.product={id:p.id,name:p.name,url:p.url};t.scenes=makeScenes(def,lang,hook,p);
  t.hooks=[{screen:hook,narration:t.scenes[0].narration},{screen:kk?'Алар алдында\n3 деректі тексеріңіз':'Три проверки\nперед покупкой',narration:kk?short(p.name,78)+' алар алдында үш деректі тексеріңіз.':'Перед покупкой '+short(p.name,78)+' проверьте три вещи.'},{screen:kk?'Тауар ұнады.\nСәйкес келе ме?':'Товар понравился.\nА подходит ли он?',narration:kk?short(p.name,78)+' сіздің жұмысыңызға сәйкес келе ме?':'Подходит ли '+short(p.name,78)+' для вашей задачи?'}];
  const photo=p.images.map(u=>images.get(u)).find(Boolean);
  t.visual={type:photo?'product-photo':'brand-text-card',photo:photo?.file||null,sourceImage:photo?.url||null,smallSource:photo?.small||false,width:photo?.width||0,height:photo?.height||0};
  t.pronunciationReview=true;topics.push(t);
 }
}
for(const sourceTopic of stories.topics.filter(t=>t.category==='service')){
 const t=structuredClone(sourceTopic);t.id='service-'+t.id;t.kind='service';t.status='script-template';t.requiresEditorialReview=true;
 const kk=t.language==='kk';
 t.hooks=[{screen:t.scenes[0].headline,narration:t.scenes[0].narration},{screen:kk?'Тапсырысты\nосыдан бастаңыз':'Начните заказ\nс этого',narration:kk?'Тапсырыс берерде мына қадамды тексеріңіз.':'При оформлении заказа проверьте этот шаг.'},{screen:kk?'Сатып аларда\nсақтап алыңыз':'Сохраните\nперед покупкой',narration:kk?'Құрылысқа тапсырыс берсеңіз, осы кеңесті сақтап алыңыз.':'Если заказываете материалы для стройки, сохраните этот совет.'}];
 t.visual={type:'brand-checklist',photo:null};topics.push(t);
}
validateCatalog({version:1,topics});
assert.equal(new Set(topics.map(t=>t.id)).size,topics.length);
assert.equal(topics.length,(defs.length+source.products.length+4)*2);
const links='https://prozakup.com.kz/\nApp Store: '+brand.apps.ios+'\nGoogle Play: '+brand.apps.android;
const narrationKeys=new Set(),variantKeys=new Set();
for(const t of topics){
 for(const s of t.scenes)narrationKeys.add(JSON.stringify([t.language,s.narration]));
 for(const h of t.hooks)variantKeys.add(JSON.stringify([t.language,h.narration]));
}
for(const key of narrationKeys)variantKeys.add(key);
let cached=new Set();try{cached=new Set(await fs.readdir('.cache/voice'));}catch{}
const requestNeeded=keys=>[...keys].filter(k=>{const [lang,text]=JSON.parse(k);return !cached.has(sha(JSON.stringify(['gemini-3.8-flash-tts','Kore',lang,text]))+'.wav');}).length;
GlobalFonts.registerFromPath('assets/fonts/Manrope.ttf','ZakupManrope');
const ctx=createCanvas(1080,1920).getContext('2d');
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function svgText(text,x,y,w,h,size,min,color='#FFFFFF',weight=800){
 const l=fitText(ctx,text,{width:w,height:h,size,min,weight,family:'ZakupManrope'});
 return l.rows.map((row,i)=>'<text x="'+x+'" y="'+(y+l.size+i*l.size*1.16)+'" fill="'+color+'" font-size="'+l.size+'" font-weight="'+weight+'">'+esc(row)+'</text>').join('');
}
function cover(t){
 const photo=t.visual.photo,kk=t.language==='kk';
 let body='';
 if(photo){
  const r=Math.min(400/t.visual.width,500/t.visual.height,1.5),w=t.visual.width*r,h=t.visual.height*r;
  body='<image href="../'+esc(photo)+'" x="'+(120+(400-w)/2)+'" y="'+(808+(500-h)/2)+'" width="'+w+'" height="'+h+'" preserveAspectRatio="xMidYMid meet"/>';
  body+=svgText(kk?'Сатып аларда\nтексеріңіз':'Перед\nпокупкой',555,850,325,180,46,30,'#0B0F0E');
  body+=svgText(kk?'Қолданылуы\nӨлшемі\nҚаптамасы':'Назначение\nРазмер\nУпаковка',555,1060,325,240,36,26,'#00694F',600);
 }else{
  const def=defs.find(d=>d.category===t.category);
  const checks=def?.checks[t.language]||t.scenes.slice(1,3).map(s=>s.body);
  checks.forEach((text,i)=>{body+='<rect x="112" y="'+(822+i*166)+'" width="796" height="148" rx="12" fill="'+(i%2?'#E3F7F0':'#F2F4F3')+'"/>'+svgText(text,140,834+i*166,730,124,38,24,'#0B0F0E',700);});
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><style>@font-face{font-family:ZakupManrope;src:url(../assets/fonts/Manrope.ttf)}text{font-family:ZakupManrope,Arial,sans-serif}</style></defs><rect width="1080" height="1920" fill="#0B0F0E"/><image href="../assets/brand/zakup-mark.png" x="80" y="90" width="80" height="80"/><text x="180" y="150" fill="#FFFFFF" font-size="52" font-weight="800">ZAKUP<tspan fill="#00C896">.KZ</tspan></text><rect x="80" y="244" width="850" height="5" fill="#00C896"/>'+svgText(defs.find(d=>d.category===t.category)?.label[t.language]||t.category,80,284,840,96,30,24,'#00C896',700)+svgText(t.hooks[0].screen,80,380,840,332,92,42)+'<rect x="80" y="790" width="850" height="600" rx="16" fill="#FFFFFF"/>'+body+'<rect x="80" y="1470" width="850" height="142" rx="12" fill="#00C896"/>'+svgText(kk?'Zakup-қа жазылыңыз':'Подпишитесь на Zakup',112,1496,786,95,54,36,'#0B0F0E')+'<text x="80" y="1730" fill="#FFFFFF" font-size="40" font-weight="800">prozakup.com.kz</text><text x="80" y="1788" fill="#FFFFFF" font-size="28">App Store · Google Play</text></svg>';
}
const csv=[['sequence','id','kind','language','category','cover','voice','editorialReview']];
const index=['# Zakup контент қоры','', 'Толық сценарий үлгілері, 3 hook, кадр жоспары, сипаттама және SVG мұқаба. Жариялауға дейін деректер мен айтылымды қарау қажет.','', '| ID | Тақырып | Түрі | Тілі |','|---|---|---|---|'];
for(const [i,t] of topics.entries()){
 const caption=(t.product?t.product.name+'\n\n':'')+t.title+'\n\n'+t.description+'\n\n'+links+'\n\n'+t.tags.map(x=>'#'+x).join(' ');
 t.captions={instagram:caption,tiktok:caption,youtube:caption};
 t.cover='covers/'+t.id+'.svg';
 t.sceneDurationNote='5 / 8 / 8 / 7 seconds are planning values; final timing follows recorded speech.';
 await fs.writeFile(path.join(out,'scripts',t.id+'.json'),JSON.stringify(t,null,2)+'\n');
 const text=t.scenes.map((s,i)=>(i+1)+'. '+s.label+'\nЭкран: '+s.headline+'\nДиктор: '+s.narration+'\nКадр: '+(s.shot||s.visual)).join('\n\n');
 await fs.writeFile(path.join(out,'scripts',t.id+'.txt'),t.title+'\n\n'+text+'\n\n'+links+'\n');
 for(const p of ['instagram','tiktok','youtube'])await fs.writeFile(path.join(out,'captions',t.id+'-'+p+'.txt'),caption+'\n');
 await fs.writeFile(path.join(out,t.cover),cover(t));
 csv.push([i+1,t.id,t.kind,t.language,t.category,t.cover,'not-generated','required']);
 index.push('| '+t.id+' | '+t.title.replaceAll('|','/')+' | '+t.kind+' | '+t.language+' |');
}
const counts={
 sourceProducts:source.products.length,materialCategories:defs.length,serviceTopics:4,
 productScriptTemplates:source.products.length*2,categoryScriptTemplates:defs.length*2,serviceScriptTemplates:8,
 baseScriptTemplates:topics.length,hookVariantsPerTemplate:3,videoVariants:topics.length*3,
 covers:topics.length,platformCaptions:topics.length*3,uniquePhotoUrls:urls.length,downloadedPhotos:photos.length,
 productsWithPhotos:source.products.filter(p=>p.images.some(u=>images.has(u))).length,
 productsUsingTextCards:source.products.filter(p=>!p.images.some(u=>images.has(u))).length,
 smallSourcePhotos:photos.filter(p=>p.small).length,
 ttsUniqueRequestsForBaseScripts:narrationKeys.size,ttsBaseRequestsNotCached:requestNeeded(narrationKeys),
 ttsUniqueRequestsWithAllHooks:variantKeys.size,ttsAllVariantRequestsNotCached:requestNeeded(variantKeys),
 dailyFreeVideoLimit:null,generatedAudio:0,generatedVideos:0
};
assert.equal(counts.baseScriptTemplates,488);assert.equal(counts.videoVariants,1464);
await fs.writeFile(path.join(out,'COUNTS.json'),JSON.stringify(counts,null,2)+'\n');
await fs.writeFile(path.join(out,'INDEX.md'),index.join('\n')+'\n');
await fs.writeFile(path.join(out,'posting-queue.csv'),csv.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
await fs.writeFile(path.join(out,'assets/manifest.json'),JSON.stringify({snapshotDate:source.snapshotDate,photos,errors},null,2)+'\n');
await fs.writeFile(path.join(out,'README.txt'),[
 'Zakup content library: '+topics.length+' bilingual script templates; '+topics.length*3+' hook variants.',
 'These are editable production materials, not rendered MP4 files.',
 'scripts/: complete four-scene scripts, narration, source references and three hooks.',
 'covers/: editable 1080x1920 SVG covers. Keep assets/ next to covers/ for images and Manrope.',
 'captions/: platform-specific text files. Website, App Store and Google Play in every file.',
 'assets/: original public product photos, font, logo, source manifest and resolution flags.',
 'No API key used by this build. No social publishing or production server mutation.',
 '29 products have no source photo; their covers use native brand text cards.',
 'Product names and images come from a public-site snapshot; current prices, stock and technical claims are not inferred.',
 'Review product spelling/pronunciation and source-card consistency before recording or publishing.',
 'Video variants reuse the body with a different hook. They are not 1464 different product topics.',
 'Daily free API capacity cannot be calculated without the project RPM/RPD/TPM quotas.',
 'All counts are machine checked in COUNTS.json.'
].join('\n')+'\n');
console.log(JSON.stringify(counts,null,2));
