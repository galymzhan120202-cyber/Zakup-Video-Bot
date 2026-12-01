import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {captionCues} from './model.mjs';
const fonts=new Set(),W=1080,H=1920;
const clamp=n=>Math.max(0,Math.min(1,n));
const rect=(c,x,y,w,h,r,fill)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
const line=(c,points,color,width=8)=>{c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();};
const dot=(c,x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
export function fitText(ctx,text,{width,height,size,min=30,weight=700,family='ZakupInter'}){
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
  if(!bad&&rows.length*s*1.18<=height)return {rows,size:s,height:rows.length*s*1.18,weight,family};
 }
 throw new Error('Text overflows safe area: '+text);
}
function paint(c,l,x,y,color){c.font=l.weight+' '+l.size+'px '+l.family;c.textAlign='left';c.textBaseline='top';c.fillStyle=color;l.rows.forEach((t,i)=>c.fillText(t,x,y+i*l.size*1.18));}
function label(c,t,x,y,size,color,weight=700){paint(c,{rows:[t],size,weight,family:'ZakupInter'},x,y,color);}
function icon(c,type,theme,t){
 const {ink,primary,line:stroke,accent,white}=theme.colors;
 c.save();c.translate(310,1000+Math.sin(t*1.4)*5);
 if(type==='delivery'){
  rect(c,-90,10,350,205,22,ink);rect(c,270,80,175,135,22,primary);
  rect(c,294,98,116,70,12,white);line(c,[[-130,65],[-60,65]],primary,12);line(c,[[-165,110],[-60,110]],primary,12);
  dot(c,0,230,47,ink);dot(c,340,230,47,ink);dot(c,0,230,20,accent);dot(c,340,230,20,accent);
 }else if(type==='cart'){
  line(c,[[-85,5],[-30,5],[25,190],[325,190],[370,55],[0,55]],ink,14);
  rect(c,38,76,108,85,10,primary);rect(c,167,76,108,85,10,accent);
  dot(c,75,247,28,ink);dot(c,293,247,28,ink);
 }else if(type==='compare'){
  for(let i=0;i<3;i++){
   const x=-115+i*190;rect(c,x,0,165,280,20,i===1?ink:stroke);
   rect(c,x+25,28,115,100,14,i===1?primary:white);
   line(c,[[x+30,168],[x+132,168]],i===1?white:ink,8);
   line(c,[[x+30,198],[x+105,198]],i===1?primary:ink,8);
   dot(c,x+82,242,12,i===1?accent:primary);
  }
 }else if(type==='location'){
  c.fillStyle=primary;c.beginPath();c.moveTo(154,310);c.bezierCurveTo(40,155,15,130,15,65);c.arc(154,65,139,Math.PI,Math.PI*2);c.bezierCurveTo(293,130,267,155,154,310);c.fill();
  dot(c,154,65,55,ink);dot(c,154,65,25,white);line(c,[[60,330],[248,330]],stroke,12);
 }else{
  for(let i=0;i<6;i++){const x=-105+(i%3)*190,y=Math.floor(i/3)*158;rect(c,x,y,165,135,18,i===1?ink:stroke);rect(c,x+35,y+30,95,76,12,i===1?primary:i%2?accent:white);}
 }
 c.restore();
}
export function makeRenderer(theme,timeline,{width=1080,height=1920,fontPath,captions=true,assets=new Map()}={}){
 if(!Number.isInteger(width)||width<180||width>2160||width%18||height!==width*16/9)throw new Error('Invalid 9:16 dimensions');
 if(!fonts.has(fontPath)){if(!GlobalFonts.registerFromPath(fontPath,'ZakupInter'))throw new Error('Font registration failed');fonts.add(fontPath);}
 const canvas=createCanvas(width,height),ctx=canvas.getContext('2d'),c=theme.colors;
 const layouts=timeline.scenes.map(s=>({
  label:fitText(ctx,s.label,{width:816,height:55,size:30,min:24}),
  title:fitText(ctx,s.headline,{width:816,height:310,size:88,min:62,weight:800}),
  body:fitText(ctx,s.body,{width:800,height:160,size:40,min:32,weight:500})
 }));
 const cues=captions?captionCues(timeline).map(v=>({...v,layout:fitText(ctx,v.text,{width:760,height:120,size:46,min:34})})):[];
 function draw(frame){
  const s=timeline.scenes.find(s=>frame>=s.startFrame&&frame<s.endFrame);if(!s)throw new Error('Frame outside timeline');
  const local=(frame-s.startFrame)/timeline.fps,enter=.65+.35*(1-(1-clamp(local/.45))**3),l=layouts[s.index],isCta=s.kind==='cta';
  ctx.resetTransform();ctx.clearRect(0,0,width,height);ctx.scale(width/W,height/H);
  rect(ctx,0,0,W,H,0,c.background);
  rect(ctx,0,0,W,250,0,c.ink);
  const logo=assets.get('logo');if(logo){const ratio=Math.min(112/logo.width,112/logo.height);ctx.drawImage(logo,96,88,logo.width*ratio,logo.height*ratio);}
  label(ctx,'Zakup',238,106,62,c.white,800);
  label(ctx,theme.language==='ru'?'СТРОЙМАТЕРИАЛЫ':'ҚҰРЫЛЫС МАТЕРИАЛДАРЫ',96,202,21,c.primary);
  const step=(816-12*(timeline.scenes.length-1))/timeline.scenes.length;
  timeline.scenes.forEach((v,i)=>{const x=96+i*(step+12);rect(ctx,x,278,step,6,3,c.line);const p=clamp((frame-v.startFrame)/(v.endFrame-v.startFrame));if(p)rect(ctx,x,278,step*p,6,3,c.primary);});
  ctx.save();ctx.globalAlpha=enter;ctx.translate(0,28*(1-enter));
  paint(ctx,l.label,96,335,c.muted);paint(ctx,l.title,96,412,c.ink);
  paint(ctx,l.body,96,760,c.muted);
  rect(ctx,96,950,816,460,32,isCta?c.ink:c.white);
  if(isCta){
   label(ctx,'prozakup.com.kz',145,1028,57,c.white,800);
   rect(ctx,144,1154,720,135,18,c.primary);
   const a=fitText(ctx,s.action||s.body,{width:646,height:92,size:43,min:32});
   paint(ctx,a,177,1177,c.ink);
   line(ctx,[[750,1345],[815,1345],[797,1327]],c.accent,7);
  }else icon(ctx,s.visual,theme,local);
  ctx.restore();
  const now=frame/timeline.fps,cue=cues.find(v=>now>=v.start&&now<v.end);
  if(cue){rect(ctx,96,1485,816,158,20,c.ink);paint(ctx,cue.layout,124,1510,c.white);}
  label(ctx,'prozakup.com.kz',96,1710,31,c.ink);
  label(ctx,String(s.index+1).padStart(2,'0')+' / '+String(timeline.scenes.length).padStart(2,'0'),760,1713,25,c.muted);
  return canvas;
 }
 return {canvas,ctx,width,height,draw};
}
export function contactSheet(renderer,timeline){
 const thumbW=270,thumbH=480,canvas=createCanvas(thumbW*timeline.scenes.length,thumbH),ctx=canvas.getContext('2d');
 timeline.scenes.forEach((s,i)=>{renderer.draw(Math.min(s.endFrame-1,s.startFrame+timeline.fps));ctx.drawImage(renderer.canvas,i*thumbW,0,thumbW,thumbH);});
 return canvas.toBuffer('image/png');
}
