export const TRIAL_SHA='96a9ce12a1873cdd1e36b24eec977a8240a378fe9a748c5603cf4bea5f005e36';
export const TRIAL_RELEASE='auto-reviewed-'+TRIAL_SHA.slice(0,20);
export function trialPublicationTime(value,now=new Date()){
 const time=Date.parse(value),delay=time-+now;
 if(!Number.isFinite(time)||delay<=120000||delay>3600000)throw new Error('Manual trial time must be between two and sixty minutes ahead');
 return new Date(time).toISOString();
}
