import channels from '../config/channels.json' with {type:'json'};
// One shared video names Instagram explicitly because TikTok has no website field yet.
const copy={
  "kk": {
    "label": "Сілтемелер профильде",
    "fallback": "Сілтеме ашылмаса, браузерге prozakup.com.kz деп жазыңыз.",
    "spoken": "Сілтемелер Инстаграмдағы профилімізде. Аккаунт атауы мен сайт мекенжайы экранда."
  },
  "ru": {
    "label": "Ссылки в профиле",
    "fallback": "Если ссылка не открывается, введите prozakup.com.kz в браузере.",
    "spoken": "Ссылки в нашем профиле в Инстаграме. Имя аккаунта и адрес сайта — на экране."
  }
};
export function profileCTA(language,{platform,links=channels}={}){
 const value=copy[language];
 if(!value)throw new Error('Profile CTA language is required');
 const username=/^https:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?$/.exec(links.instagram||'')?.[1];
 const handle=username&&!/(?:example|placeholder|your[_-]|changeme|todo)/i.test(username)?'@'+username:null;
 const label=platform==='tiktok'
  ?handle?(language==='kk'?'Сілтемелер Instagram профилінде: ':'Ссылки в профиле Instagram: ')+handle:'Сайт: prozakup.com.kz'
  :value.label;
 return {...value,label,destination:handle?'Instagram: '+handle:'prozakup.com.kz',notice:label+'.\n'+value.fallback};
}
export function stripProfileNotice(text){
 // Recognize former own-profile notices and previous Instagram handles in saved captions.
 const header=/^(?:Сілтемелер профильде|Ссылки в профиле|Сілтемелер Instagram профилінде: @[A-Za-z0-9._]+|Ссылки в профиле Instagram: @[A-Za-z0-9._]+|Сайт: prozakup\.com\.kz)\.$/;
 let result=text;
 while(true){
  const lines=result.split(/\r?\n/);
  if(!header.test(lines[0])||!Object.values(copy).some(c=>c.fallback===lines[1]))return result;
  result=lines.slice(2).join('\n').trimStart();
 }
}
