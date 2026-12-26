import assert from 'node:assert/strict';
import test from 'node:test';
import {familyErrand} from '../public/lib/errand.js';
import {familyWords} from '../public/family/family-words.js';
import {homeWords} from '../public/landing-words.js';
import {totals,oneLess,forBill} from '../public/lib/list.js';
import {languages} from '../public/lib/language.js';

test('all 11 family stories open the same ₹160 errand, with both milk pouches protected',()=>{
  assert.deepEqual(Object.keys(familyWords).sort(),Object.keys(languages).sort());
  for (const [lang,t] of Object.entries(familyWords)) {
    assert.equal(t.title,homeWords[lang].family);
    for(const key of Object.keys(familyWords.en))assert.ok(t[key]?.trim());
    assert.match(t.cap,/\{amount\}/);assert.match(t.over,/\{amount\}/);
    const a=familyErrand(lang), b=familyErrand(lang,'fit'), c=familyErrand(lang,'gap');
    assert.equal(a.budget,16000);
    assert.equal(a.items.at(-1).price,null);
    assert.equal(a.items[0].keepQty,true);
    assert.deepEqual(a.items.map(x=>x.qty),[2,1,1]);
    assert.equal(totals(a).subtotal,9600);
    assert.throws(()=>forBill(a),/unpriced/);
    assert.equal(totals(b).total,16000);
    assert.equal(totals(c).balance,-500);
    assert.equal(oneLess(c),null);
    assert.deepEqual(forBill(c).map(x=>x.price),[3100,3400,6900]);
  }
});
test('the demo link can only address fixed public examples',()=>{
  for (const s of ['160','milk','00','constructor','__proto__'])assert.throws(()=>familyErrand('en',s),/Unknown example/);
  assert.deepEqual(familyErrand('zz'),familyErrand('en'));
});
