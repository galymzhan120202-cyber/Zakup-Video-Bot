import brand from '../config/brand.json' with {type:'json'};
import {profileCTA,stripProfileNotice} from './profile-cta.mjs';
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
 const cta=profileCTA(language,{platform,links});
 const lines=String(text||'').split(/\r?\n/),kept=[];
 // Remove only our social footer, retaining text/hashtags after it.
 for(let i=0;i<lines.length;i++){
  if(/^(?:Біз басқа желілерде:|Мы также здесь:)\s*$/.test(lines[i])){
   while(i+1<lines.length&&/^(?:(?:Instagram|TikTok|YouTube): https:\/\/\S+|\s*)$/.test(lines[i+1]))i++;
   continue;
  }
  kept.push(lines[i]);
 }
 let base=stripProfileNotice(kept.join('\n'));
 const oldPhrases=language==='kk'?['Қосымша сілтемелері сипаттамада','Сілтемелер сипаттамада']:['Ссылки на приложение в описании','Ссылки в описании'];
 for(const old of oldPhrases)base=base.replaceAll(old,'');
 if(platform==='tiktok')base=base.replace(/Сілтемелер профильде|Ссылки в профиле(?! Instagram:)/g,()=>cta.label);
 const seen=new Set();
 base=base.replace(/https:\/\/[^\s<>]+/g,url=>{const key=canonical(url);if(seen.has(key))return '';seen.add(key);return url;});
 const content=[],references=[],hashtags=[];
 for(const raw of base.split('\n')){
  const line=raw.trim();
  if(/^[.\s]*$/.test(line)){content.push('');continue;}
  if(/^(?:#[\p{L}\p{N}_]+\s*)+$/u.test(line)){hashtags.push(...line.split(/\s+/));continue;}
  if(/https:\/\//.test(line)){references.push(line.startsWith(brand.website)?(language==='kk'?'Сайт: ':'Сайт: ')+line:line);continue;}
  content.push(line);
 }
 const body=content.join('\n').replace(/\n{3,}/g,'\n\n').trim();
 if(strict&&!body)throw new Error('Description must include content before links');
 const rows=platforms.filter(p=>p!==platform&&validProfile(p,links[p])&&!seen.has(canonical(links[p]))).map(p=>labels[p]+': '+links[p]);
 const heading=language==='ru'?'Мы также здесь:':'Біз басқа желілерде:';
 const tags=[...new Set(hashtags)];
 if(strict&&platform==='instagram'&&tags.length>5)throw new Error('Instagram caption exceeds five hashtags');
 const result=[body,cta.notice,references.join('\n'),rows.length?heading+'\n'+rows.join('\n'):'',tags.join(' ')].filter(Boolean).join('\n\n');
 if(strict&&result.length>({instagram:2200,tiktok:4000,youtube:5000}[platform]))throw new Error('Description exceeds '+platform+' limit');
 return result;
}
// Keep the spoken pronunciation in audio; use the brand spelling in captions.
export const captionText=text=>text.replace(/Закуп(тағы|қа|тың|тан|та|пен|ты)(?=$|[^\p{L}])/giu,(_,suffix)=>'Zakup-'+suffix.toLowerCase()).replace(/Закуп(?=$|[^\p{L}])/giu,'Zakup');
// Caption facts come only from the exact feature narration for this video.
export function buildTopicDescription(topic,{platform,hook,links=channels,strict=true}={}){
 const kk=topic.language==='kk',selected=hook||topic.hooks?.[0];
 const heading=selected?.screen||topic.scenes[0].headline||topic.title;
 const facts=[...new Set(topic.scenes.filter(s=>s.kind==='feature').flatMap(s=>[...new Intl.Segmenter(topic.language,{granularity:'sentence'}).segment(s.narration)].map(p=>captionText(p.segment.trim())).filter(Boolean)))];
 const follow=kk?'Пайдалы кеңестер үшін Zakup-қа жазылыңыз.':'Подпишитесь на Zakup за полезными советами.';
 const product=topic.product?(kk?'Видеодағы тауар: ':'Товар в видео: ')+topic.product.name:'';
 const action=selected?.campaignLinks?.[platform];
 const references=[brand.website,'App Store: '+brand.apps.ios,'Google Play: '+brand.apps.android,action?(topic.scenes.at(-1).action||'Zakup')+': '+action:''].filter(Boolean).join('\n');
 return buildDescription([heading,product,facts.map(t=>'• '+t).join('\n'),follow,references,(topic.tags||[]).map(t=>'#'+t.replace(/\s/g,'')).join(' ')].filter(Boolean).join('\n\n'),{platform,language:topic.language,links,strict});
}

export function publicationDescription(info,{platform}={}){
 const full=buildDescription(info.captions?.[platform],{platform,language:info.language,strict:true});
 if(info.captionStyle!=='profile')return full;
 const kk=info.language==='kk',lines=stripProfileNotice(full).split('\n'),body=[],tags=[];
 for(const raw of lines){
  const line=raw.trim();
  if(/https?:\/\//.test(line)||/^(Біз басқа желілерде:|Мы также здесь:)$/.test(line))continue;
  if(/^(?:#[\p{L}\p{N}_]+\s*)+$/u.test(line)){tags.push(line);continue;}
  body.push(captionText(line));
 }
 const notice=platform==='instagram'
  ?(kk?'Сайт, қосымша және тіркелу сілтемелері — профильде.':'Сайт, приложение и регистрация — по ссылкам в профиле.')
  :(kk?'Сайт, қосымша және тіркелу сілтемелері — Instagram профилінде: @zakup.ai.':'Сайт, приложение и регистрация — в профиле Instagram: @zakup.ai.');
 const result=[body.join('\n').replace(/\n{3,}/g,'\n\n').trim(),notice,tags.join(' ')].filter(Boolean).join('\n\n');
 if(result.length>({instagram:2200,tiktok:4000,youtube:5000}[platform]))throw new Error('Compact description exceeds platform limit');
 return result;
}
