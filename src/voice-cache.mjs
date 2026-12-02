// Bound durable narration storage. Old completed audio is expendable; request history is not.
export function selectVoiceCache(entries,previous=[],limit=64*1024*1024){
 const byName=new Map(entries.map(x=>[x.name,x]));
 if(entries.some(x=>!Number.isSafeInteger(x.size)||x.size<0||x.size>32*1024*1024))throw new Error('Invalid narration cache file size');
 const known=new Set(previous),order=[...previous.filter(n=>byName.has(n)),...entries.map(x=>x.name).filter(n=>!known.has(n))];
 let size=0;const kept=[];
 for(const name of [...new Set(order)].reverse()){
  const item=byName.get(name);
  if(size+item.size>limit)continue;
  size+=item.size;kept.push(name);
 }
 return {names:kept.reverse(),bytes:size};
}
