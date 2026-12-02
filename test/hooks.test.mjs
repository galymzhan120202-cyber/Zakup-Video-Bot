import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {ROOT} from '../src/model.mjs';
import {loadHookBank,assignHooks,campaignLink,hookStatistics} from '../src/hooks.mjs';
const audiences=JSON.parse(await fs.readFile(new URL('../content/acquisition/audiences.json',import.meta.url),'utf8'));
const defs=JSON.parse(await fs.readFile(new URL('../content/library/categories.json',import.meta.url),'utf8'));
const {manifest,bank}=await loadHookBank(ROOT);
function cement(id='category-cement-kk'){
 const d=defs.find(d=>d.id==='cement');
 return {id,language:'kk',audience:'buyer',hookFamilyId:'cement',title:'Цемент',scenes:[{headline:'hook',narration:'hook'}, {narration:d.checks.kk[0]}, {narration:d.checks.kk.slice(1).join(' ')}, {narration:'CTA'}]};
}
test('all 45 families have twelve short, distinct openings in both languages',()=>{
 assert.equal(bank.size,45);
 for(const f of bank.values())for(const lang of ['kk','ru']){
  assert.equal(f.hooks.length,12);assert.equal(new Set(f.hooks.map(h=>h.screen[lang])).size,12);
 }
});
test('every assigned hook points at an answer contained in the scenario',()=>{
 const t=assignHooks(cement(),defs.find(d=>d.id==='cement'),bank,audiences);
 for(const h of t.hooks)assert.ok(t.scenes[h.payoffSceneIndex].narration.includes(h.payoff));
 assert.equal(t.scenes[0].narration,t.hooks[0].narration);
 const missing=cement();missing.scenes[2].narration='Unrelated text';
 assert.throws(()=>assignHooks(missing,defs.find(d=>d.id==='cement'),bank,audiences),/payoff missing/);
 const wrong=cement();wrong.audience='driver';
 assert.throws(()=>assignHooks(wrong,defs.find(d=>d.id==='cement'),bank,audiences),/Wrong audience/);
});
test('campaign links send stores to partners and delivery advice to the website',()=>{
 for(const audience of ['seller','driver']){
  const u=new URL(campaignLink(audience,'example','h03','instagram',audiences));
  assert.equal(u.origin,'https://prozakup.com.kz');assert.equal(u.pathname,audience==='seller'?'/partners/':'/');
  assert.equal(u.hash,audience==='seller'?'#sellers':'');
  assert.equal(u.searchParams.get('utm_content'),'example_h03');
  assert.equal(u.searchParams.get('utm_campaign'),'zakup_'+audience);
 }
 const buyer=new URL(campaignLink('buyer','example','h01','youtube',audiences));
 assert.equal(buyer.pathname,'/login/');assert.equal(buyer.searchParams.get('next'),'/catalog/');
 assert.throws(()=>campaignLink('buyer','x','h01','fake-platform',audiences));
});
test('reusing a category opening for products does not inflate unique hook counts',()=>{
 const d=defs.find(d=>d.id==='cement');
 const a=assignHooks(cement('product-a-kk'),d,bank,audiences),b=assignHooks(cement('product-b-kk'),d,bank,audiences);
 const stats=hookStatistics([a,b],manifest);
 assert.equal(stats.hookAssignments,24);assert.equal(stats.uniqueHookOpenings,12);
 assert.equal(a.hooks[0].measuredResults,null);
});
