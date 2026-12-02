export const TRIAL_SHA='96a9ce12a1873cdd1e36b24eec977a8240a378fe9a748c5603cf4bea5f005e36';
export const TRIAL_RELEASE='auto-reviewed-'+TRIAL_SHA.slice(0,20);
export function trialPublicationTime(value,now=new Date()){
 const time=Date.parse(value),delay=time-+now;
 if(!Number.isFinite(time)||delay<=120000||delay>3600000)throw new Error('Manual trial time must be between two and sixty minutes ahead');
 return new Date(Math.floor(time/1000)*1000).toISOString();
}

export function samePublicationTime(a,b){
 const first=Date.parse(a),second=Date.parse(b);
 return Number.isFinite(first)&&Number.isFinite(second)&&Math.floor(first/1000)===Math.floor(second/1000);
}
