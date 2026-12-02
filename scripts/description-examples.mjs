import fs from 'node:fs/promises';
import {buildDescription,platforms} from '../src/descriptions.mjs';
import {postInput} from '../src/social/publisher.mjs';
import {uploadMetadata} from '../src/social/youtube.mjs';
import assert from 'node:assert/strict';
const sections=['# Zakup: six verified caption examples'];
for(const language of ['kk','ru'])for(const platform of platforms){
 const kk=language==='kk';
 const base=(kk?'Құрылыс дүкеніңіз бар ма? Zakup-қа қосылыңыз.\n\nДүкенді Zakup-қа қосу жолы. Шарттарын қарап, өтінім беріңіз.':'У вас строительный магазин? Присоединяйтесь к Zakup.\n\nУзнайте, как подключить магазин к Zakup. Ознакомьтесь с условиями и подайте заявку.')+'\n\nhttps://prozakup.com.kz/\nApp Store: https://apps.apple.com/kz/app/zakup-kz/id6771825532\nGoogle Play: https://play.google.com/store/apps/details?id=kz.zakup.app\n\n#Zakup '+(kk?'#құрылысматериалдары':'#стройматериалы')+'\n\n'+(kk?'Дүкенді қосыңыз: ':'Подключите магазин: ')+'https://prozakup.com.kz/partners/?utm_source='+platform+'&utm_medium=organic_video&utm_campaign=zakup_seller&utm_content=example-'+language+'#sellers';
 const text=buildDescription(base,{platform,language,strict:true});
 const info={status:'complete',title:kk?'Дүкенді Zakup-қа қосыңыз':'Подключите магазин к Zakup',language,captions:{[platform]:text}};
 const payload=platform==='youtube'?uploadMetadata(info,null,'private').snippet.description:postInput({info,publishAt:'2030-01-01T13:00:00Z'},platform,'example','https://res.cloudinary.com/example/video/upload/example.mp4',{draft:true}).text;
 assert.equal(text,payload);assert.equal(buildDescription(text,{platform,language,strict:true}),text);
 sections.push('## '+language+' — '+platform+'\n\n```text\n'+text+'\n```');
}
await fs.mkdir('docs',{recursive:true});await fs.writeFile('docs/DESCRIPTION_EXAMPLES.md',sections.join('\n\n')+'\n');
console.log('Six captions verified against YouTube/Buffer payloads; no network calls or publications.');
