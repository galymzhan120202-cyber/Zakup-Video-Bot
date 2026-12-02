import test from 'node:test';
import assert from 'node:assert/strict';
import {featureDetails} from '../src/feature-details.mjs';
import {makeCaptionTiming} from '../src/caption-timing.mjs';
test('every spoken condition gets a readable feature page, including the final sentence',()=>{
 const narration='Шарттарын тексеріңіз. Құжаттарды жіберіңіз. Тексеруден кейін тапсырыс ашылады.';
 const scene={narration,duration:10,speechDuration:9,captionTiming:makeCaptionTiming(narration,9,[{start:.2,end:2},{start:3,end:5},{start:6,end:8.8}])};
 const pages=featureDetails(scene);
 assert.equal(pages.length,3);assert.equal(pages.map(p=>p.text).join(' '),narration);
 assert.equal(pages[0].start,0);assert.equal(pages[1].start,3);assert.equal(pages[2].start,6);assert.equal(pages[2].end,10);
});
test('sentence pages preserve decimal measurements and complete Russian narration',()=>{
 const narration='Слой 2.5 миллиметра. Уточните расход и доставку.';
 const pages=featureDetails({narration,duration:8});
 assert.equal(pages.length,2);assert.equal(pages[0].text,'Слой 2.5 миллиметра.');
 assert.equal(pages.map(p=>p.text).join(' '),narration);
 assert.ok(pages[1].start>0);
});
