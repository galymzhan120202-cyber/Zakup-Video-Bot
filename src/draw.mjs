import {featureDetails} from './feature-details.mjs';
import {profileCTA} from './profile-cta.mjs';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {fileURLToPath} from 'node:url';
import {captionCues} from './model.mjs';
const fonts=new Set(),W=1080,H=1920,F='ZakupManrope, ZakupInter';
const fallbackFontPath=fileURLToPath(new URL('../assets/fonts/InterVariable.ttf',import.meta.url));
const clamp=n=>Math.max(0,Math.min(1,n)),ease=n=>1-(1-clamp(n))**3;
const rect=(c,x,y,w,h,r,fill)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
const line=(c,points,color,width=6)=>{c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();};
export function fitText(ctx,text,{width,height,size,min=30,weight=700,family=F}){
 for(let s=size;s>=min;s-=2){
  ctx.font=weight+' '+s+'px '+family;
  let rows=[],bad=false;
  for(const para of text.split('\n')){
   let row='';
   for(const word of para.split(/\s+/)){
    if(ctx.measureText(word).width>width){bad=true;break;}
    const next=row?row+' '+word:word;
    if(ctx.measureText(next).width>width){rows.push(row);row=word;}else row=next;
   }
   rows.push(row);
  }
  if(!bad&&rows.length*s*1.16<=height)return {rows,size:s,height:rows.length*s*1.16,weight,family};
 }
 throw new Error('Text overflows safe area: '+text);
}
function paint(c,l,x,y,color){c.font=l.weight+' '+l.size+'px '+l.family;c.textAlign='left';c.textBaseline='top';c.fillStyle=color;l.rows.forEach((t,i)=>c.fillText(t,x,y+i*l.size*1.16));}
function label(c,t,x,y,size,color,weight=700){paint(c,{rows:[t],size,weight,family:F},x,y,color);}
function contain(c,img,x,y,w,h,scaleLimit=Infinity){
 const r=Math.min(w/img.width,h/img.height,scaleLimit);
 c.drawImage(img,x+(w-img.width*r)/2,y+(h-img.height*r)/2,img.width*r,img.height*r);
}
function wordmark(c,assets,x,y,light=true,size=46){
 const logo=assets.get('logo'),r=size/46;
 if(logo)contain(c,logo,x,y-14*r,80*r,80*r);
 const left=x+100*r;
 label(c,'ZAKUP',left,y,size,light?'#FFFFFF':'#0B0F0E',800);
 const width=c.measureText('ZAKUP').width;
 label(c,'.KZ',left+width,y,size,'#00C896',800);
}
export function makeRenderer(theme,timeline,{width=1080,height=1920,fontPath,captions=true,assets=new Map()}={}){
 if(!Number.isInteger(width)||width<180||width>2160||width%18||height!==width*16/9)throw new Error('Invalid 9:16 dimensions');
 if(!fonts.has(fontPath)){
  if(!GlobalFonts.registerFromPath(fontPath,'ZakupManrope')||!GlobalFonts.registerFromPath(fallbackFontPath,'ZakupInter'))throw new Error('Font registration failed');
  fonts.add(fontPath);
 }
 const canvas=createCanvas(width,height),ctx=canvas.getContext('2d'),c=theme.colors,kk=theme.language==='kk';
 const layouts=timeline.scenes.map(s=>({
  label:fitText(ctx,s.label,{width:820,height:48,size:28,min:24}),
  title:fitText(ctx,s.headline,{width:820,height:260,size:s.kind==='cta'?100:94,min:46,weight:800}),
  body:fitText(ctx,s.body,{width:810,height:118,size:37,min:26,weight:500}),
 }));
 const cues=captions?captionCues(timeline).map(v=>({...v,layout:fitText(ctx,v.text,{width:760,height:128,size:52,min:40})})):[];
 const detailPages=timeline.scenes.map(s=>s.kind==='feature'&&s.card?featureDetails(s).map(p=>({...p,layout:fitText(ctx,p.text,{width:736,height:304,size:56,min:36,weight:700})})):[]);
 const asset=id=>{const img=assets.get(id);if(!img)throw new Error('Missing visual asset: '+id);return img;};
 function productCard(s,local){
  rect(ctx,80,790,850,586,16,c.white);
  const id=s.asset,cement=id==='cement',img=asset(id),z=1+.045*clamp(local/Math.max(1,s.duration));
  if(s.index===2){
   const items=id==='cement'?(kk?['Маркасы бірдей ме?','Қап салмағы бірдей ме?','Жеткізуі қанша?']:['Одинаковая марка?','Одинаковая масса?','Сколько стоит доставка?']):
    id==='putty'?(kk?['Қандай бетке жағылады?','Қабат қалыңдығы қандай?','Шығыны қанша?']:['Для какого основания?','Какая толщина слоя?','Какой расход?']):
    (kk?['Плиткаға сәйкес пе?','Негізге сәйкес пе?','Нұсқаулықты тексеріңіз']:['Подходит вашей плитке?','Подходит основанию?','Проверьте инструкцию']);
   items.forEach((t,i)=>{
    const reveal=ease((local-i*.16)/.4);ctx.save();ctx.globalAlpha=.5+.5*reveal;ctx.translate(16*(1-reveal),0);
    rect(ctx,112,824+i*158,786,136,12,i===1?c.tint:c.background);
    rect(ctx,136,860+i*158,54,54,8,c.primary);
    line(ctx,[[149,886+i*158],[159,896+i*158],[179,874+i*158]],c.ink,5);
    const l=fitText(ctx,t,{width:640,height:98,size:41,min:32});
    paint(ctx,l,218,852+i*158,c.ink);ctx.restore();
   });
   label(ctx,kk?'Сатып аларда сақтап алыңыз':'Сохраните перед покупкой',116,1332,29,c.muted,500);
   return;
  }
  ctx.save();ctx.beginPath();ctx.roundRect(96,806,818,554,12);ctx.clip();
  if(cement){
   label(ctx,'50',120,825,160,c.ink,800);label(ctx,kk?'кг / қап':'кг / мешок',124,1010,32,c.muted);
   contain(ctx,img,630,845,220,330,1.8);
   rect(ctx,120,1126,470,88,10,c.primary);label(ctx,'СЕМЕЙ · М450',146,1152,34,c.ink,800);
  }else{
   contain(ctx,img,106-5*z,810-8*z,420*z,500*z,1.1);
   label(ctx,'25 кг',565,842,76,c.ink,800);
   const facts=id==='putty'?(kk?['2 в 1','Ішкі жұмыс']:['2 в 1','Внутри']):(kk?['Плиткаға','Ішкі / сыртқы']:['Для плитки','Внутри / снаружи']);
   facts.forEach((t,i)=>{const l=fitText(ctx,t,{width:330,height:100,size:38,min:30});paint(ctx,l,558,974+i*126,i?c.muted:c.mintInk);});
  }
  label(ctx,kk?'Zakup каталогындағы тауар':'Товар из каталога Zakup',120,1310,27,c.muted,500);
  ctx.restore();
 }
 function websiteCard(s,local){
  const id=(s.visual==='delivery'||s.visual==='location'?'delivery':'home')+'-'+theme.language,img=asset(id);
  rect(ctx,80,760,850,616,16,c.white);
  ctx.save();ctx.beginPath();ctx.roundRect(80,760,850,616,16);ctx.clip();
  // Crop at the source aspect ratio; never stretch a website screenshot.
  const cropH=Math.min(img.height,img.width*616/850),cropW=cropH*850/616;
  const cropY=Math.min(Math.max(0,img.height-cropH),(id.startsWith('home')?380:360)+Math.min(28,local*4));
  ctx.drawImage(img,(img.width-cropW)/2,cropY,cropW,cropH,80,760,850,616);
  ctx.restore();
  rect(ctx,104,1320,802,56,8,c.primary);
  label(ctx,kk?'Сайттан көрініс · prozakup.com.kz':'На сайте · prozakup.com.kz',124,1336,24,c.ink);
 }
 function selectionCard(s,local){
  rect(ctx,80,790,850,586,16,c.white);
  const names=kk?['Тауар','Қаптама','Жеткізу']:['Товар','Упаковка','Доставка'];
  const ids=['putty','putty'];
  ids.forEach((id,i)=>{
   const x=114+i*290;
   contain(ctx,asset(id),x,834,260,350,1);
  });
  const enter=ease(local/.7);
  ctx.save();ctx.globalAlpha=enter;ctx.translate(18*(1-enter),0);
  names.forEach((t,i)=>{rect(ctx,698,868+i*125,190,90,10,i===1?c.primary:c.tint);const l=fitText(ctx,t,{width:160,height:65,size:30,min:26});paint(ctx,l,714,889+i*125,c.ink);});
  ctx.restore();
  label(ctx,kk?'Таңдау алдында салыстырыңыз':'Сравните перед покупкой',118,1296,34,c.ink,700);
 }
 function ctaCard(s,local){
  rect(ctx,80,780,850,596,18,c.ink);
  wordmark(ctx,assets,122,822,true,48);
  label(ctx,'prozakup.com.kz',124,914,48,c.white,800);
  rect(ctx,122,1000,766,96,12,c.primary);
  paint(ctx,fitText(ctx,s.action,{width:690,height:64,size:44,min:34,weight:800}),152,1024,c.ink);
  const destination=profileCTA(theme.language);
  paint(ctx,fitText(ctx,destination.destination,{width:766,height:62,size:48,min:32,weight:800}),124,1130,c.white);
  label(ctx,destination.label,124,1192,34,'#C4D2CB',500);
  rect(ctx,122,1270,366,70,10,'#25312C');rect(ctx,510,1270,378,70,10,'#25312C');
  label(ctx,'App Store',158,1288,30,c.white);label(ctx,'Google Play',540,1288,30,c.white);
 }

 function audienceSymbol(a,x,y,scale=1){
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  const p=c.primary,d=c.ink;
  if(a==='driver'){
   rect(ctx,0,24,214,130,14,p);rect(ctx,222,60,92,94,12,p);
   rect(ctx,236,73,62,38,6,c.white);
   for(const xx of [60,255]){ctx.fillStyle=d;ctx.beginPath();ctx.arc(xx,166,27,0,Math.PI*2);ctx.fill();ctx.fillStyle=c.white;ctx.beginPath();ctx.arc(xx,166,11,0,Math.PI*2);ctx.fill();}
   line(ctx,[[-44,66],[-12,66]],p,7);line(ctx,[[-60,102],[-12,102]],p,7);
  }else if(a==='seller'){
   rect(ctx,10,64,270,154,12,p);rect(ctx,38,106,112,112,5,c.white);rect(ctx,172,108,78,56,5,c.white);
   for(let i=0;i<6;i++)rect(ctx,10+i*45,22,45,60,5,i%2?p:c.ink);
   rect(ctx,40,0,210,16,5,c.accent);
  }else{
   rect(ctx,28,18,248,180,12,p);
   for(let i=0;i<3;i++){rect(ctx,52,47+i*48,28,28,5,c.ink);line(ctx,[[58,60+i*48],[64,66+i*48],[76,52+i*48]],c.white,3);rect(ctx,98,52+i*48,144,16,5,c.white);}
  }
  ctx.restore();
 }
 function productionCard(s,local){
  rect(ctx,80,790,850,586,18,c.white);
  const card=s.card,enter=ease(local/.45);
  ctx.save();ctx.beginPath();ctx.roundRect(96,806,818,554,12);ctx.clip();
  if(s.kind==='hook'){
   const img=assets.get('production-photo');
   if(img){
    const zoom=1+.035*clamp(local/s.duration);
    const scale=Math.min(754/img.width,390/img.height,1.5)*zoom;
    ctx.drawImage(img,505-img.width*scale/2,1013-img.height*scale/2,img.width*scale,img.height*scale);
   }else{
    audienceSymbol(card.audience,330+12*(1-enter),850,1.2);
   }
   const title=card.productName||(
    card.audience==='seller'?(kk?'Тауар • Баға • Қалдық':'Товар • Цена • Остаток'):
    card.audience==='driver'?(kk?'Көлік • Құжат • Өтінім':'Машина • Документы • Заявка'):
    (kk?'Таңдауды тексеруден бастаңыз':'Начните выбор с проверки'));
   const layout=fitText(ctx,title,{width:742,height:130,size:40,min:26,weight:700});
   paint(ctx,layout,128,1214,c.ink);
   rect(ctx,128,1370,742,5,2,c.primary);
  }else{
   const pages=detailPages[s.index],pageIndex=Math.max(0,pages.findLastIndex(p=>local>=p.start)),page=pages[pageIndex];
   rect(ctx,120,830,88,88,16,c.primary);
   label(ctx,String(card.step).padStart(2,'0'),138,847,46,c.ink,800);
   label(ctx,kk?'НАЗАР АУДАРЫҢЫЗ':'ОБРАТИТЕ ВНИМАНИЕ',236,855,27,c.mintInk);
   const reveal=ease((local-page.start)/.18);
   ctx.save();ctx.globalAlpha=.8+.2*reveal;
   paint(ctx,page.layout,128,958+8*(1-reveal),c.ink);ctx.restore();
   const gap=12,barWidth=(736-gap*(pages.length-1))/pages.length;
   pages.forEach((p,i)=>rect(ctx,128+i*(barWidth+gap),1292,barWidth,6,3,i<=pageIndex?c.primary:c.line));
   label(ctx,(kk?'КЕҢЕС ':'СОВЕТ ')+(pageIndex+1)+' / '+pages.length,128,1320,25,c.mintInk);

  }
  ctx.restore();
 }

 function draw(frame){
  const s=timeline.scenes.find(s=>frame>=s.startFrame&&frame<s.endFrame);if(!s)throw new Error('Frame outside timeline');
  const local=(frame-s.startFrame)/timeline.fps,enter=ease(local/.34),l=layouts[s.index],dark=s.kind==='hook',cta=s.kind==='cta';
  const bg=dark?c.ink:cta?c.primary:c.background,fg=dark?c.white:c.ink;
  ctx.resetTransform();ctx.clearRect(0,0,width,height);ctx.scale(width/W,height/H);
  rect(ctx,0,0,W,H,0,bg);
  if(!dark)rect(ctx,0,0,W,212,0,c.ink);
  wordmark(ctx,assets,80,110);
  label(ctx,'KK'===theme.language.toUpperCase()?'ҚАЗ':'РУС',818,124,24,c.white);
  rect(ctx,80,244,850,5,2,dark?'#25312C':c.line);
  rect(ctx,80,244,850*clamp(frame/(timeline.frames-1)),5,2,dark?c.primary:c.ink);
  paint(ctx,l.label,80,290,dark?c.primary:cta?c.ink:c.mintInk);
  ctx.save();ctx.globalAlpha=dark?1:.8+.2*enter;ctx.translate(0,dark?0:16*(1-enter));
  paint(ctx,l.title,80,365,fg);paint(ctx,l.body,80,650,dark?'#ABB9B2':c.muted);
  if(cta)ctaCard(s,local);
  else if(s.card)productionCard(s,local);
  else if(s.asset)productCard(s,local);
  else if(['catalog','delivery','location'].includes(s.visual))websiteCard(s,local);
  else selectionCard(s,local);
  ctx.restore();
  const cue=cues.find(v=>frame/timeline.fps>=v.start&&frame/timeline.fps<v.end);
  if(cue){
   rect(ctx,80,1404,850,176,12,dark?'#1E2924':c.ink);
   rect(ctx,80,1404,6,176,3,c.primary);
   paint(ctx,cue.layout,110,1428,c.white);
  }
  label(ctx,'prozakup.com.kz',80,1690,34,fg,800);
  label(ctx,'App Store · Google Play',80,1740,25,dark?'#ABB9B2':c.ink,500);
  label(ctx,String(s.index+1).padStart(2,'0')+' / '+String(timeline.scenes.length).padStart(2,'0'),806,1698,23,dark?'#ABB9B2':c.muted);
  return canvas;
 }
 return {canvas,ctx,width,height,draw};
}
export function contactSheet(renderer,timeline){
 const thumbW=270,thumbH=480,canvas=createCanvas(thumbW*timeline.scenes.length,thumbH),ctx=canvas.getContext('2d');
 timeline.scenes.forEach((s,i)=>{renderer.draw(Math.min(s.endFrame-1,s.startFrame+timeline.fps));ctx.drawImage(renderer.canvas,i*thumbW,0,thumbW,thumbH);});
 return canvas.toBuffer('image/png');
}
