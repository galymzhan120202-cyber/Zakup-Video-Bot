export const DAILY_LANGUAGES={'14:30':'kk','20:30':'ru'};
export const DAILY_TIMES=Object.keys(DAILY_LANGUAGES);
export function dailySlot(now=new Date()){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 for(const time of DAILY_TIMES){
  const publishAt=new Date(day+'T'+time+':00+05:00').toISOString(),remaining=Date.parse(publishAt)-+now;
  if(remaining>10*60000&&remaining<=60*60000)return {id:day+'T'+time,publishAt,language:DAILY_LANGUAGES[time]};
 }
 return null;
}
export function generationReservation(state,slot){
 if(!slot)return null;
 if(!/^(\d{4}-\d{2}-\d{2}T(?:14:30|20:30)|trial:[a-zA-Z0-9-]+)$/.test(slot))throw new Error('Invalid production slot');
 const r=state.productionSlots?.[slot];
 return r?.key&&state.completed[r.key]?state.completed[r.key]:null;
}
export function reserveGeneration(state,slot,candidate){
 if(!slot)return;
 generationReservation(state,slot);state.productionSlots||={};
 const existing=state.productionSlots[slot];
 if(existing&&existing.key!==candidate.key)throw new Error('Production slot is already reserved for another video');
 state.productionSlots[slot]={key:candidate.key};
}

export function publicationsOnDay(jobs,day){
 return Object.values(jobs).filter(j=>!j.smoke&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(j.publishAt))===day).length;
}

export function assertSlotLanguage(slot,language){
 if(slot.language&&language!==slot.language)throw new Error('Video language does not match the daily publication slot');
}
