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
 // Recognize our two-line notice anywhere, including older saved captions.
 const header=/^(?:Сілтемелер профильде|Ссылки в профиле|Сілтемелер Instagram профилінде: @[A-Za-z0-9._]+|Ссылки в профиле Instagram: @[A-Za-z0-9._]+|Сайт: prozakup\.com\.kz)\.$/;
 const lines=text.split(/\r?\n/),out=[];
 for(let i=0;i<lines.length;i++){
  if(header.test(lines[i])&&Object.values(copy).some(c=>c.fallback===lines[i+1])){i++;continue;}
  out.push(lines[i]);
 }
 return out.join('\n').trim();
}
