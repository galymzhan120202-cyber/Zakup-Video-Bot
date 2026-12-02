import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
const {default:puppeteer}=await import(process.env.PUPPETEER_MODULE);
const root=path.resolve('library'),files=await fs.readdir(path.join(root,'scripts'));
const topics=await Promise.all(files.filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await fs.readFile(path.join(root,'scripts',f),'utf8'))));
const candidates=[
 topics.find(t=>t.id==='category-cement-kk'),
 topics.find(t=>t.kind==='product'&&t.visual.photo&&!t.visual.smallSource&&t.language==='kk'),
 topics.find(t=>t.kind==='product'&&t.visual.photo&&t.visual.smallSource&&t.language==='kk'),
 topics.find(t=>t.kind==='product'&&!t.visual.photo&&t.language==='kk'),
 topics.filter(t=>t.language==='ru').sort((a,b)=>b.hooks[0].screen.length-a.hooks[0].screen.length)[0],
 topics.find(t=>t.id==='service-order-kk'),
 topics.find(t=>t.id==='campaign-seller-join-kk'),
 topics.find(t=>t.id==='campaign-driver-join-ru')
];
for(const t of topics){
 if(t.hooks.length!==12)throw new Error('Missing hook variants');
 for(const h of t.hooks){
  if(!t.scenes[h.payoffSceneIndex].narration.includes(h.payoff))throw new Error('Unfulfilled hook promise');
  const u=new URL(h.primaryDestination);
  if(t.audience==='seller'&&u.hash!=='#sellers')throw new Error('Wrong store CTA');
  if(t.audience==='driver'&&(u.pathname!=='/'||u.hash))throw new Error('Delivery advice must lead to the website, not driver registration');
 }
}
for(const t of topics)for(const caption of Object.values(t.captions)){
 if(!caption.includes('https://prozakup.com.kz/')||!caption.includes('https://apps.apple.com/kz/app/zakup-kz/id6771825532')||!caption.includes('https://play.google.com/store/apps/details?id=kz.zakup.app'))throw new Error('Missing campaign link');
}
const types={'.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ttf':'font/ttf'};
const server=http.createServer(async(req,res)=>{
 try{
  const target=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!target.startsWith(root+path.sep))throw new Error('Bad path');
  res.setHeader('Content-Type',types[path.extname(target)]||'application/octet-stream');
  res.end(await fs.readFile(target));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(7070,'127.0.0.1',r));
const browser=await puppeteer.launch({headless:true,executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
await fs.mkdir('review',{recursive:true});
try{
 const page=await browser.newPage();await page.setViewport({width:1080,height:1920,deviceScaleFactor:1});
 const failures=[];page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failures.push({url:r.url(),status:r.status()});});
 for(const [i,t] of candidates.entries()){
  await page.goto('http://127.0.0.1:7070/'+t.cover,{waitUntil:'networkidle0'});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'review/'+String(i+1)+'-'+t.id+'.png'});
 }
 if(failures.length)throw new Error(JSON.stringify(failures));
 await fs.writeFile('review/report.json',JSON.stringify({scripts:topics.length,captionsChecked:topics.length*3,previews:candidates.map(t=>t.id),missingResources:failures},null,2));
}finally{await browser.close();server.close();}
