import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {packText,guardMeasures,guardNote,onlyShelfSizes} from '../src/pack-text.js';
import {normalizeMoney,cleanDraft} from '../src/sarvam.js';
import {questions} from '../public/lib/questions.js';
import {reviewOf,reasons} from '../public/lib/review.js';
import {languages} from '../public/lib/language.js';
import {cases,compare} from './language-bench/bench.mjs';
import {trial,report} from './shelf-bench/score.mjs';
const data={name:'Rice',unit:'g',need:2000,budget:null,offers:[{size:500,price:3000},{size:1000,price:5600}]};
const check=(text,draft=data)=>guardNote(draft,packText(normalizeMoney(text)));

test('Questions cover all screen languages with separate copy for actions',()=>{
  assert.deepEqual(Object.keys(languages).sort(),Object.keys(questions).sort());
  for(const [lang,q] of Object.entries(questions)){
    assert.deepEqual(Object.keys(q).sort(),[...reasons.slice(1),'manual','revise'].sort(),lang);
    assert.equal(new Set(Object.values(q)).size,reasons.length+1);
    assert.ok(Object.values(q).every(s=>s.trim()&&s===s.trim()));
  }
});
test('A review is a small fixed category, never model-generated display text',()=>{
  const unit={name:'T',unit:'ml',need:500,budget:20,offers:[{price:8,size:200}]};
  assert.equal(cleanDraft('packs',{...unit,review:'invent'}).review,'unclear');
  assert.equal(reviewOf(cleanDraft('packs',{...unit,review:'clear'})),null);
  for(const review of reasons.slice(1))assert.equal(reviewOf({...unit,review}),review);
  assert.equal(reviewOf({...data,caution:true}), 'unclear');
  assert.equal(reviewOf(data,{unchecked:true}),'unclear');
  assert.equal(reviewOf(data,{mixed:true}),'mixed');
  assert.equal(reviewOf(data,{conditions:true}),'condition');
  assert.equal(reviewOf({...data,need:null},null,true),null);
  assert.equal(reviewOf({...data,need:null},null,false),'amount');
});
test('Literal compound measures keep the original meaning of price, count, and separate offers',()=>{
  for(const [input,result] of [
    ['2 किलो १०० ग्राम चाहिए','2100 g चाहिए'],['2 litres 75 ml needed','2075 ml needed'],
    ['1 kg 250 g of tea','1250 g of tea'],['१ किलो ५०० ग्राम','1500 g'],
    ['5 kg 2 kg','5 kg 2 kg'],['1 kg, 500 g','1 kg, 500 g'],
    ['2 × 1 kg 200 g','2 × 1 kg 200 g'],['2 kg 150 ml','2 kg 150 ml'],
    ['1 kg 500 g ₹25','1 kg 500 g ₹25'],['80 kg 1 g','80001 g'],
    ['0.5 kg 200 g','0.5 kg 200 g']
  ])assert.equal(packText(input).text,result,input);
  assert.deepEqual(packText('₹35 kg, Rs. 10 L, ₹12 किलो, 3 kg').measures,[{unit:'g',n:3000}]);
});
test('Never turn a list of pack weights or household size into the requested amount',()=>{
  for (const note of ['Rice for 4 people. 1 kg ₹56, 500 g ₹30.', '500 g ₹30. 1 kg ₹56. Cheapest?',
    'চিঁড়ে ৫০০ গ্রাম ৩০ টাকা আর ১ কেজি ৫৬ টাকা। বাড়িতে চারজন।', 'घर में ५ लोग हैं। १ किलो ५६ और ५०० ग्राम ३०']){
    assert.equal(onlyShelfSizes(data,packText(note)),true,note);
    assert.equal(reviewOf(check(note)),'amount');
    assert.equal(reviewOf(check(note,{...data,need:1000})),'amount');
  }
  for (const note of ['I need 2 kg for 5 people. 1 kg ₹56, 500 g ₹30.',
    '2 kg. One kilo at ₹56 and 500 g at ₹30.','Rice two kilos. 1 kg ₹56, 500 g ₹30.',
    'दो किलो चाहिए। १ किलो ५६ और ५०० ग्राम ३०', 'I need two kilograms. 500 g ₹30, 1 kg ₹56.'])
    assert.equal(onlyShelfSizes(data,packText(note)),false,note);
});
test('Do not discard duplicated prices, mixed goods, unit changes, missing budgets or stock information',()=>{
  const note='Need 2 kg rice. 1 kg ₹56, 500 g ₹30.';
  assert.equal(reviewOf(check(note)),null);
  assert.equal(reviewOf(check(note+' Is ₹100 enough?')),'budget');
  assert.equal(reviewOf(check(note+' Budget ₹100.',{...data,budget:10000})),null);
  assert.equal(reviewOf(check(note+' 100 ml at ₹15.')),'unit');
  assert.equal(reviewOf(check(note+' Only one is left.')),'stock');
  assert.equal(reviewOf(check(note+' A third pack ₹13.')),'price');
  assert.equal(reviewOf(check(note,{...data,budget:0})),'budget');
  assert.equal(reviewOf(check(note+' Budget ₹0.',{...data,budget:0})),null);
  assert.equal(reviewOf(check(note,{...data,name:'Rice & salt'})),'mixed');
  assert.equal(reviewOf(check(note,{...data,offers:[...data.offers,{size:500,price:3400}]})),'price');
  const advisory=check(note,{...data,caution:true,review:'unit'});
  assert.equal(reviewOf(advisory),null);
  assert.equal(advisory.advisory,'unit');
  assert.equal(reviewOf(advisory,{mixed:true}),'mixed');
  const wrong={...data,offers:[{size:750,price:3000},data.offers[1]]};
  const held=guardMeasures(wrong,packText(note));
  assert.equal(held.offers[0].size,null);
  assert.equal(reviewOf(held),null); // repair a missing field in the numerical editor
});
test('First-run metrics stay distinct from checking the same saved answers again',()=>{
  const stats=name=>{
    const r=report(name);return [r.attempted,r.unavailable,r.exactAvailable,r.incorrectAvailable,r.held,r.warningOnly,r.unflagged];
  };
  assert.deepEqual(stats('pilot'),[36,0,20,3,3,6,3]);
  assert.deepEqual(stats('rerun'),[36,0,23,0,12,0,0]);
  assert.deepEqual(stats('fresh'),[20,0,12,0,7,1,0]);
  assert.equal(trial('fresh').find(r=>r.id==='FS-03').shown,true);
  for(const name of ['rerun','fresh']){
    const rows=trial(name,{current:true});
    for (const r of rows) {
      assert.ok(!r.unavailable);
      if(r.kind==='review')assert.equal(r.shown,false,r.id);
      if(r.shown)assert.equal(r.exact,true,r.id);
      if(r.exact)assert.equal(r.shown,true,r.id);
    }
    if(name==='fresh')assert.equal(rows.find(r=>r.id==='FS-03').reason,'amount');
  }
});
test('The 23 recorded notes remain available after the local clarifications',()=>{
  const rows=JSON.parse(readFileSync(new URL('language-bench/with-review.json',import.meta.url)));
  assert.equal(rows.length,23);
  for(const c of cases){
    const {draft,terms}=rows.find(r=>r.lang===c.lang);
    assert.ok(compare(draft,terms).exact,c.lang);
    assert.equal(reviewOf(check(c.text,draft),terms),null,c.lang);
  }
});
