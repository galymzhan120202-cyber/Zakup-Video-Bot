import brand from '../config/brand.json' with {type:'json'};
import {captionText} from './descriptions.mjs';
const size=value=>Buffer.byteLength(value,'utf8');
const links=()=>[brand.website,'App Store: '+brand.apps.ios,'Google Play: '+brand.apps.android].join('\n');
function shortHeading(value,max){
 const text=String(value||'Zakup').trim().replace(/\s+/g,' ');
 if(size(text)<=max)return text;
 let out='';
 for(const word of text.split(' ')){const next=(out?out+' ':'')+word;if(size(next+'…')>max)break;out=next;}
 if(!out)for(const char of text){if(size(out+char+'…')>max)break;out+=char;}
 return out+'…';
}
export function validateThreadsCaption(text){
 if(typeof text!=='string'||!text.trim()||size(text)>500)throw new Error('Threads caption must fit 500 UTF-8 bytes');
 const urls=text.match(/https:\/\/[^\s<>]+/g)||[];
 if(urls.length>5)throw new Error('Threads allows at most five links');
 for(const url of [brand.website,brand.apps.ios,brand.apps.android])if(!urls.includes(url))throw new Error('Threads caption lost an official site/app link');
 return text;
}
export function buildThreadsCaption(info){
 if(info.captions?.threads)return validateThreadsCaption(info.captions.threads);
 const kk=info.language==='kk';
 if(!['kk','ru'].includes(info.language))throw new Error('Threads caption language is required');
 const source=String(info.captions?.youtube||'');
 const title=captionText(info.title||source.split('\n').find(l=>l.trim())||'Zakup');
 const follow=kk?'Zakup-қа жазылыңыз.':'Подпишитесь на Zakup.';
 const disclosure=kk?'AI көмегімен жасалған.':'Создано с помощью ИИ.';
 const footer=[follow,links(),disclosure].join('\n\n');
 const heading=shortHeading(title,Math.min(130,500-size(footer)-4));
 let result=[heading,footer].join('\n\n');
 // Include complete spoken facts when they fit; never cut a URL or a factual sentence.
 for(const line of source.split('\n').filter(l=>l.startsWith('• '))){
  const candidate=[heading,line,footer].join('\n\n');
  if(size(candidate)<=500){result=candidate;break;}
 }
 return validateThreadsCaption(result);
}
