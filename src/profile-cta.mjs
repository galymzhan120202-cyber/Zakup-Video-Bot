// Shared public wording for Reels, TikTok and Shorts; URLs in captions may be plain text.
const copy={
  "kk": {
    "label": "Сілтемелер профильде",
    "fallback": "Сілтеме ашылмаса, браузерге prozakup.com.kz деп жазыңыз.",
    "spoken": "Сілтемелер профильде, сайт мекенжайы экранда."
  },
  "ru": {
    "label": "Ссылки в профиле",
    "fallback": "Если ссылка не открывается, введите prozakup.com.kz в браузере.",
    "spoken": "Ссылки в профиле, адрес сайта — на экране."
  }
};
export function profileCTA(language){
 const value=copy[language];
 if(!value)throw new Error('Profile CTA language is required');
 return {...value,notice:value.label+'.\n'+value.fallback};
}
