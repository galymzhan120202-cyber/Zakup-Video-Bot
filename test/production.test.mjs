import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,chooseCandidate,productionKey,reserveRequest,productionTopic} from '../src/production.mjs';
import {evaluateQuality} from '../src/quality.mjs';
const topics=['buyer','seller','driver'].flatMap(a=>['kk','ru'].map(language=>({
 id:a+'-'+language,audience:a,language,scenes:[],hooks:[{id:'h01'},{id:'h02'}]
})));
test('rotation includes each audience/language and never repeats a completed variant',()=>{
 const state=initialState(),seen=new Set();
 for(let i=0;i<topics.length*2;i++){
  const c=chooseCandidate(topics,state);assert.ok(c);assert.ok(!seen.has(c.key));seen.add(c.key);
  if(i<6)assert.equal(c.topic.audience,['buyer','seller','driver','buyer','seller','driver'][i]);
  state.completed[c.key]={};state.cursor++;
 }
 assert.equal(chooseCandidate(topics,state),null);
});
test('pending work resumes the exact hook after a quota stop and rejects changed sources',()=>{
 const state=initialState(),c=chooseCandidate(topics,state);
 state.pending={topicId:c.topic.id,hookId:c.hook.id,key:c.key};
 state.cursor=5;assert.equal(chooseCandidate(topics,state).key,c.key);
 assert.throws(()=>chooseCandidate(topics,state,{topicId:'seller-kk'}),/pending/);
 const copy=structuredClone(topics);copy[0].scenes=[{narration:'changed'}];
 assert.throws(()=>chooseCandidate(copy,state),/source changed/);
});
test('daily budget includes attempted calls and resets only on the next date',()=>{
 const state=initialState();
 reserveRequest(state,{date:'2026-12-02',limit:1});
 assert.throws(()=>reserveRequest(state,{date:'2026-12-02',limit:1}),e=>e.code==='DAILY_BUDGET');
 reserveRequest(state,{date:'2026-12-03',limit:1});assert.equal(state.requestsByDay['2026-12-03'],1);
});
test('quality gate rejects silent, clipped, missing-voice and non-HD output',()=>{
 const good={width:1080,height:1920,fps:30,integratedLoudness:-16,truePeak:-1.5,duration:28,hasNarration:true};
 assert.equal(evaluateQuality(good).passed,true);
 for(const change of [{hasNarration:false},{width:540},{integratedLoudness:-Infinity},{truePeak:.2},{fps:24},{fps:NaN},{fps:Infinity},{duration:3},{duration:NaN},{duration:undefined},{integratedLoudness:-21},{truePeak:-.4},{codec:'hevc'},{sampleRate:24000}])
  assert.equal(evaluateQuality({...good,...change}).passed,false);
});
test('selected hook moves its payoff first and replaces platform attribution',()=>{
 const scene=(kind,narration)=>({kind,narration,headline:'Тақырып',label:'ZAKUP',body:narration,visual:kind==='cta'?'cta':'catalog',duration:4,action:'Өтінім'});
 const hooks=[{id:'h01',screen:'Бірінші',narration:'Бірінші',bodySceneOrder:[1,2],campaignLinks:{}},{id:'h02',screen:'Екінші',narration:'Екінші',bodySceneOrder:[2,1],campaignLinks:{}}];
 for(const p of ['instagram','tiktok','youtube']){hooks[0].campaignLinks[p]='https://prozakup.com.kz/?hook=h01&platform='+p;hooks[1].campaignLinks[p]='https://prozakup.com.kz/?hook=h02&platform='+p;}
 const source={id:'campaign-seller-kk',title:'Бірінші',description:'Сипаттама',audience:'seller',language:'kk',tags:['Zakup'],sourceRefs:['https://prozakup.com.kz/'],hooks,scenes:[scene('hook','Бірінші'),scene('feature','Бір'),scene('feature','Екі'),scene('cta','Қосылыңыз')],captions:Object.fromEntries(Object.keys(hooks[0].campaignLinks).map(p=>[p,'Бірінші '+hooks[0].campaignLinks[p]]))};
 const t=productionTopic(source,hooks[1]);
 assert.equal(t.scenes[1].narration,'Екі');assert.equal(t.scenes[0].narration,'Екінші');
 for(const c of Object.values(t.captions)){assert.ok(c.includes('h02'));assert.ok(!c.includes('h01'));}
 assert.equal(source.scenes[1].narration,'Бір');
});

for(const version of ['zakup-auto-v1','zakup-auto-v2','zakup-auto-v3'])test('renderer upgrades preserve completed and pending '+version+' content',()=>{
 const state=initialState(),topic=topics[0],hook=topic.hooks[0],old=productionKey(topic,hook,version);
 state.completed[old]={};
 assert.notEqual(chooseCandidate(topics,state).key,productionKey(topic,hook));
 state.pending={topicId:topic.id,hookId:hook.id,key:old};
 assert.equal(chooseCandidate(topics,state).key,productionKey(topic,hook));
});

test('daily language overrides rotation without repeating completed content',()=>{
 const state=initialState();state.cursor=3;const seen=new Set(),audiences=new Set();
 for(let i=0;i<12;i++){
  const language=i%2?'ru':'kk',candidate=chooseCandidate(topics,state,{language});
  assert.equal(candidate.topic.language,language);assert.ok(!seen.has(candidate.key));
  seen.add(candidate.key);audiences.add(candidate.topic.audience+':'+language);
  state.completed[candidate.key]={};state.cursor++;
 }
 assert.equal(audiences.size,6);
 assert.equal(chooseCandidate(topics,state,{language:'kk'}),null);
 assert.equal(chooseCandidate(topics,state,{language:'ru'}),null);
});
test('pending audio waits for its own language slot without being discarded',()=>{
 const state=initialState(),candidate=chooseCandidate(topics,state,{language:'kk'});
 state.pending={topicId:candidate.topic.id,hookId:candidate.hook.id,key:candidate.key};
 const before=JSON.stringify(state);
 assert.throws(()=>chooseCandidate(topics,state,{language:'ru'}),e=>e.code==='LANGUAGE_PENDING');
 assert.equal(JSON.stringify(state),before);
 assert.equal(chooseCandidate(topics,state,{language:'kk'}).key,candidate.key);
});
test('an exhausted language never falls back to the other language',()=>{
 const state=initialState();
 for(const topic of topics.filter(t=>t.language==='kk'))for(const hook of topic.hooks)state.completed[productionKey(topic,hook)]={};
 assert.equal(chooseCandidate(topics,state,{language:'kk'}),null);
 assert.equal(chooseCandidate(topics,state,{language:'ru'}).topic.language,'ru');
 assert.throws(()=>chooseCandidate(topics,state,{language:'invalid'}),/Unsupported/);
});
