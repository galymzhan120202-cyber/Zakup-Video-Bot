import fs from 'node:fs/promises';
import {loadProject} from '../src/model.mjs';
import {voiceTopic} from '../src/voice.mjs';
const {catalog}=await loadProject();
const selected=process.env.TOPIC||'cement-kk';
const topics=selected==='all'?catalog.topics:catalog.topics.filter(t=>t.id===selected);
if(!topics.length)throw new Error('Unknown topic');
for(const topic of topics){
 console.log('Voicing '+topic.id);
 await voiceTopic(topic);
 console.log('Voice ready '+topic.id);
}
