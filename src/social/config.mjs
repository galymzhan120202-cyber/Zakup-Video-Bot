export function config(env=process.env){return {
 repository:env.GITHUB_REPOSITORY||'galymzhan120202-cyber/Zakup-Video-Bot',
 enabled:env.ZAKUP_PUBLISH_ENABLED==='true',
 publishTime:env.ZAKUP_PUBLISH_TIME||'18:00',
 youtube:{clientFile:'.secrets/youtube-client.json',tokenFile:'.state/youtube-token.json',expectedChannelId:env.YOUTUBE_CHANNEL_ID||'UC71FKcCk0X_i7nfBGZ0IrJQ'},
 buffer:{channels:{instagram:env.BUFFER_INSTAGRAM_CHANNEL_ID||'6b0fdd3f8541f09ecb198887',tiktok:env.BUFFER_TIKTOK_CHANNEL_ID||'6b0fdd708541f09ecb1989c5',...(env.BUFFER_THREADS_CHANNEL_ID?{threads:env.BUFFER_THREADS_CHANNEL_ID}:{})}},
 credentials:{bufferToken:env.BUFFER_API_TOKEN,cloudName:env.CLOUDINARY_CLOUD_NAME,cloudKey:env.CLOUDINARY_API_KEY,cloudSecret:env.CLOUDINARY_API_SECRET}
};}
export function publicationTime(time,now=new Date()){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('ZAKUP_PUBLISH_TIME must be HH:MM in Asia/Almaty');
 const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const due=new Date(localDate+'T'+time+':00+05:00');
 if(+due<=+now+15*60000)due.setUTCDate(due.getUTCDate()+1);
 return due.toISOString();
}
