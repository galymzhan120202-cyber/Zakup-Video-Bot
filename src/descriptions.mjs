import {profileCTA} from './profile-cta.mjs';
import channels from '../config/channels.json' with {type:'json'};
export const platforms=['instagram','tiktok','youtube'];
const labels={instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube'};
const patterns={instagram:/^https:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/,tiktok:/^https:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9._]+\/?$/,youtube:/^https:\/\/(?:www\.)?youtube\.com\/(?:@[A-Za-z0-9._-]+|channel\/UC[A-Za-z0-9_-]{22})\/?$/};
export function validProfile(platform,url){return typeof url==='string'&&patterns[platform]?.test(url)&&!/(?:example|placeholder|your[_-]|changeme|todo)/i.test(url);}
export function requireSocialLinks(links=channels){
 for(const p of platforms)if(!validProfile(p,links[p]))throw new Error('Configure a verified '+p+' profile in config/channels.json before publishing');
}
const canonical=url=>url.replace('://www.', '://').replace(/\/$/,'');
export function buildDescription(text,{platform,language,links=channels,strict=false}={}){
 if(!platforms.includes(platform)||!['kk','ru'].includes(language))throw new Error('Description platform/language is required');
 if(strict)requireSocialLinks(links);
 if(strict&&(typeof text!=='string'||!text.trim()))throw new Error('Description text is required');
 // Remove our previous appended block, allowing config changes to update generated captions.
 let base=String(text||'').split(/\n\s*(?:Біз басқа желілерде:|Мы также здесь:)\s*\n/)[0].trim();
 // Rebuilding or publishing a saved caption must not repeat the profile notice.
 for(const lang of ['kk','ru']){
  const notice=profileCTA(lang).notice;
  while(base.startsWith(notice))base=base.slice(notice.length).trimStart();
 }
 base=base.replaceAll('Қосымша сілтемелері сипаттамада','Қосымша сілтемелері профильде')
  .replaceAll('Сілтемелер сипаттамада','Сілтемелер профильде')
  .replaceAll('Ссылки на приложение в описании','Ссылки на приложение в профиле')
  .replaceAll('Ссылки в описании','Ссылки в профиле');
 if(strict&&!base)throw new Error('Description text is required');
 const seen=new Set();
 base=base.replace(/https:\/\/[^\s<>]+/g,url=>{const key=canonical(url);if(seen.has(key))return '';seen.add(key);return url;}).replace(/[ \t]+$/gm,'').trim();
 const rows=platforms.filter(p=>p!==platform&&validProfile(p,links[p])&&!seen.has(canonical(links[p]))).map(p=>labels[p]+': '+links[p]);
 const heading=language==='ru'?'Мы также здесь:':'Біз басқа желілерде:';
 const result=profileCTA(language).notice+'\n\n'+base+(rows.length?'\n\n'+heading+'\n'+rows.join('\n'):'');
 if(strict&&result.length>({instagram:2200,tiktok:4000,youtube:5000}[platform]))throw new Error('Description exceeds '+platform+' limit');
 return result;
}
