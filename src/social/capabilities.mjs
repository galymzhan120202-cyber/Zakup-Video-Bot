export function instagramConnection(channel){
 const scopes=(channel.scopes||[]).filter(s=>typeof s==='string');
 if(scopes.includes('instagram_basic'))return 'facebook';
 if(scopes.some(s=>s.startsWith('instagram_business_')))return 'instagram-login';
 return 'unknown';
}
export function assertAutomaticChannel(channel,{platform}={}){
 if(channel.service!==platform||channel.isDisconnected||channel.isLocked||channel.isQueuePaused)throw new Error('Buffer channel unavailable: '+platform);
 if(!Array.isArray(channel.allowedActions)||!channel.allowedActions.includes('scheduleUpdates'))throw new Error('Buffer account cannot schedule posts: '+platform);
 const scopes=(channel.scopes||[]).filter(s=>typeof s==='string');
 if(platform==='instagram'){
  if(channel.metadata?.defaultToReminders)throw new Error('Instagram requires notification publishing');
  // Buffer supports collaborators with both Instagram Login and Facebook Login.
  // Test publishing permission itself; the login route is not a collab restriction.
  if(!scopes.some(s=>['instagram_business_content_publish','instagram_content_publish'].includes(s)))throw Object.assign(new Error('Instagram automatic publishing permission is missing; refresh the existing Buffer channel.'),{code:'INSTAGRAM_PUBLISH_PERMISSION'});
 }
 if(platform==='tiktok'&&!scopes.includes('video.publish'))throw new Error('TikTok automatic publishing permission is missing');
 if(platform==='threads'&&!['threads_basic','threads_content_publish'].every(s=>scopes.includes(s)))throw new Error('Threads automatic publishing permission is missing');
 return channel;
}
