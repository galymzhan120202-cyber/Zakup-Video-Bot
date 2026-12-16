export const DAILY_LANGUAGES={'14:30':'kk','20:30':'ru'};
export const DAILY_TIMES=Object.keys(DAILY_LANGUAGES);
export const localDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const at=(day,time)=>Date.parse(day+'T'+time+':00+05:00');
const slotsFor=day=>DAILY_TIMES.map(time=>({id:day+'T'+time,publishAt:new Date(at(day,time)).toISOString(),language:DAILY_LANGUAGES[time]}));
export const nextLocalDay=day=>localDay(new Date(at(day,'12:00')+86400000));
export function daySlots(now=new Date()){
 return slotsFor(localDay(now));
}
// Prepare today's remaining slots and all of tomorrow's at any hour; platform queues own the exact
// publication time, so one scheduler wake per day is enough to keep both daily videos on time.
export function dailySlots(now=new Date()){
 const day=localDay(now);
 return [...(+now<at(day,'23:00')?slotsFor(day):[]),...slotsFor(nextLocalDay(day))];
}
export function dailySlot(now=new Date(),{records={}}={}){
 return dailySlots(now).find(slot=>!records[slot.id]?.submittedAt)||null;
}
// Only use for work that has no publishing job yet. Existing jobs keep their pinned time.
export function nextPublicationTime(slot,{now=new Date(),jobs={},leadMinutes=30}={}){
 const day=slot.id.slice(0,10);
 const today=localDay(now);
 if((day!==today&&day!==nextLocalDay(today))||!Number.isFinite(leadMinutes)||leadMinutes<3)throw new Error('Invalid daily scheduling context');
 let due=Math.max(Date.parse(slot.publishAt),+now+leadMinutes*60000);
 if(!Number.isFinite(due))throw new Error('Invalid daily publication time');
 const occupied=Object.values(jobs).filter(j=>!j.smoke&&localDay(new Date(j.publishAt))===day).map(j=>Date.parse(j.publishAt)).sort((a,b)=>a-b);
 for(const time of occupied)if(Math.abs(due-time)<3600000)due=time+3600000;
 due=Math.ceil(due/1000)*1000;
 return due<=at(day,'23:00')?new Date(due).toISOString():null;
}
export function dailyCoverage(state,now=new Date(),{day=localDay(now)}={}){
 return slotsFor(day).map(slot=>{
  const record=state.dailySlots?.[slot.id],job=record?.sha256?state.jobs?.[record.sha256]:null;
  const status=job?.delivery?.allLive?'live':record?.submittedAt?'scheduled':job?'incomplete':record?.release?'ready':'not-prepared';
  return {...slot,publishAt:job?.publishAt||record?.publishAt||slot.publishAt,status,overdue:Date.parse(slot.publishAt)<=+now&&!['live','scheduled'].includes(status)};
 });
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

export function dailyPublicationTime(value,now=new Date()){
 const time=Date.parse(value),today=localDay(now),day=Number.isFinite(time)?localDay(new Date(time)):'';
 if(!Number.isFinite(time)||time-+now<=120000||(day!==today&&day!==nextLocalDay(today))||time<at(day,'08:00')||time>at(day,'23:00'))throw new Error('Daily publication must be in the future, today or tomorrow in Almaty, between 08:00 and 23:00');
 return new Date(Math.floor(time/1000)*1000).toISOString();
}
export function canReviewPreparation({requested=false,eventName,record,job,retry}={}){
 return Boolean(requested&&eventName==='workflow_dispatch'&&!job&&retry?.kind==='attention'&&/^auto-/.test(record?.release||'')&&/^[a-f0-9]{64}$/.test(record?.sha256||''));
}
