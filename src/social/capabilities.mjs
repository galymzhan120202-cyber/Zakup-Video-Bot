export function instagramConnection(channel){
 const scopes=(channel.scopes||[]).filter(s=>typeof s==='string');
 if(scopes.includes('instagram_basic'))return 'facebook';
 if(scopes.some(s=>s.startsWith('instagram_business_')))return 'instagram-login';
 return 'unknown';
}
export function assertAutomaticChannel(channel,{platform,collaborators=[]}={}){
 if(channel.service!==platform||channel.isDisconnected||channel.isLocked||channel.isQueuePaused)throw new Error('Buffer channel unavailable: '+platform);
 if(Array.isArray(channel.allowedActions)&&!channel.allowedActions.includes('scheduleUpdates'))throw new Error('Buffer account cannot schedule posts: '+platform);
 if(platform==='instagram'){
  if(channel.metadata?.defaultToReminders)throw new Error('Instagram requires notification publishing');
  if(collaborators.length&&instagramConnection(channel)!=='facebook')throw Object.assign(new Error('Instagram collab requires Link Account to Facebook in Buffer. Preserve the existing channel and its drafts.'),{code:'COLLAB_RECONNECT_REQUIRED'});
 }
 return channel;
}
