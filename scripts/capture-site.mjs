import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const {default:puppeteer}=await import(process.env.PUPPETEER_MODULE||'puppeteer');
const root='https://prozakup.com.kz',dir='capture';
await fs.mkdir(dir,{recursive:true});
const browser=await puppeteer.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
const manifest={version:1,capturedAt:new Date().toISOString(),source:root,viewport:{width:430,height:620,deviceScaleFactor:3},assets:[],products:[],errors:[]};
try{
 for(const language of ['kk','ru']){
  const page=await browser.newPage();
  await page.setViewport(manifest.viewport);
  page.on('requestfailed',r=>manifest.errors.push({language,url:r.url().split('?')[0],networkError:r.failure()?.errorText}));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))manifest.errors.push({language,url:r.url().split('?')[0],status:r.status()});});
  await page.evaluateOnNewDocument(language=>localStorage.setItem('zk_lang',language),language);
  async function navigate(url){
   const response=await page.goto(url,{waitUntil:'networkidle2',timeout:60000});
   if(!response?.ok())throw new Error('Page HTTP '+response?.status());
   await page.evaluate(()=>document.fonts.ready);
   await new Promise(r=>setTimeout(r,1600));
   const blocked=await page.evaluate(()=>[...document.querySelectorAll('[role="dialog"]')].some(e=>/captcha|капч|робот|провер|тексер/i.test(e.innerText)));
   if(blocked)throw new Error('Verification dialog; capture stopped without bypass');
  }
  async function shot(id,scroll=0){
   await page.evaluate(y=>scrollTo(0,y),scroll);
   await page.evaluate(()=>Promise.all([...document.images].filter(x=>x.getBoundingClientRect().top<innerHeight&&x.getBoundingClientRect().bottom>0).map(x=>x.decode().catch(()=>{}))));
   await new Promise(r=>setTimeout(r,400));
   const data=await page.screenshot({type:'png',fullPage:false});
   const filename=id+'-'+language+'.png';await fs.writeFile(path.join(dir,filename),data);
   manifest.assets.push({id:id+'-'+language,file:filename,language,url:page.url(),scrollY:await page.evaluate(()=>scrollY),sha256:createHash('sha256').update(data).digest('hex'),capturedAt:manifest.capturedAt});
  }
  await navigate(root+'/');await shot('home');
  await navigate(root+'/catalog/');await shot('catalog');
  const categories=await page.$eval('a[href*="/c/?id="]',as=>as.map(a=>({name:a.textContent.trim(),url:a.href})));
  manifest['categories_'+language]=categories.slice(0,30);
  await navigate(root+'/delivery/');await shot('delivery');
  const calcY=await page.evaluate(()=>{const e=document.querySelector('input[type="range"]');return e?Math.max(0,e.getBoundingClientRect().top+scrollY-240):250;});
  await shot('delivery-calc',calcY);
  for(const [id,query] of [['cement','цемент'],['putty','шпаклевка'],['brick','кирпич']]){
   try{
    await navigate(root+'/search/?q='+encodeURIComponent(query));
    const links=await page.$eval('a[href*="/p/"],a[href*="/tovar/"]',as=>as.map(a=>({name:a.textContent.trim(),url:a.href})).filter(a=>a.name.length>5));
    if(!links.length)throw new Error('No public product results for '+query);
    await shot(id+'-search',150);
    const product=links[0];await navigate(product.url);
    const title=await page.$eval('h1',el=>el.textContent.trim());
    const text=await page.$eval('main',el=>el.innerText);
    const images=await page.$eval('main img',els=>els.filter(e=>e.naturalWidth>100).map(e=>({url:e.currentSrc||e.src,alt:e.alt})));
    await shot(id+'-product',150);
    manifest.products.push({id,language,title,url:page.url(),text:text.slice(0,10000),images});
    const buyY=await page.evaluate(()=>{const e=[...document.querySelectorAll('button')].find(e=>/корзин|себет/i.test(e.innerText));return e?Math.max(0,e.getBoundingClientRect().top+scrollY-350):350;});
    await shot(id+'-offers',buyY);
   }catch(error){manifest.errors.push({id,language,message:error.message});}
  }
  await page.close();
 }
}finally{
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 await browser.close();
}
console.log(JSON.stringify({assets:manifest.assets.length,products:manifest.products.map(({id,language,title,url})=>({id,language,title,url})),errors:manifest.errors},null,2));
