import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,billLimits,matchChoices} from '../public/lib/audit.js';
import {cleanDraft,ServiceError} from '../src/sarvam.js';

// Only invented items and model-shaped data. No credentials or requests.
const row=(name,price=6500)=>({name,qty:1,price});
const read=(...names)=>cleanDraft('bill',{items:names.map(name=>row(name,65)),total:names.length*65});
const suggest=(left,right,price=6500)=>matchChoices(row(left,price),[row(right)]).suggested;

test('keep distinguishing sizes within the billing limit and leave the shelf limit alone',()=>{
  const prefix='Wholegrain stone ground multigrain wheat flour value pack ';
  const labels=[prefix+'2 kg',prefix+'5 kg'];
  const draft=read(...labels);
  assert.deepEqual(draft.items.map(r=>r.name),labels);
  assert.equal(audit(draft).repeats.length,0);
  const boundary='A'.repeat(billLimits.name-5)+' 1 kg';
  assert.equal(read(boundary).items[0].name,boundary);
  assert.equal(cleanDraft('packs',{name:boundary,offers:[{price:65,size:1000}],unit:'g'}).name.length,55);
});

test('abbreviate only out-of-range labels, and do not collapse their distinct middle words',()=>{
  const prefix='Stone ground multigrain wheat flour for soft rotis ';
  const tail=' hand ground and sealed family saver pouch 2 kg';
  const a=prefix+'green'+tail, b=prefix+'yellow'+tail;
  const short=read(a).items[0].name;
  assert.ok(short.length<=billLimits.name);
  assert.match(short,/^Stone ground.* … .*2 kg$/);
  assert.equal(audit(read(a,a)).repeats.length,1);
  assert.deepEqual(read(a,short.replace('…','...')).items.map(r=>r.name),['','']);
  const multi=read(a,b.toUpperCase(),a);
  assert.deepEqual(multi.items.map(r=>r.name),['','','']);
  assert.equal(audit(multi).repeats.length,0);
  assert.throws(()=>audit({...multi,expected:[row('Atta 2 kg')]}),{code:'name'});
  assert.equal(read('X'.repeat(120)).items[0].name,'');
});

test('printed multipliers survive and match equivalent typography without losing pack count',()=>{
  const draft=read('Biscuits 3 × 170 g','BISCUITS ३x१७०g');
  assert.equal(draft.items[0].name,'Biscuits 3 × 170 g');
  assert.equal(audit(draft).repeats.length,1);
  assert.equal(audit(read('Biscuits 3 × 170 g','Biscuits 3 170 g')).repeats.length,0);
  assert.equal(audit(read('Oil 2 × 500 ml','Oil 500 ml')).repeats.length,0);
  assert.equal(suggest('Oil 2 x 500 ml','Oil 500 ml'),null);
  assert.equal(suggest('Oil 2 × 500 ml','Oil 1 L'),null);
  assert.equal(suggest('Oil 2 x 500 ml','Oil 2 L'),null);
});

test('only the dedicated discount can use either sign, exactly once',()=>{
  for(const discount of [-7.25,7.25]){
    const draft=cleanDraft('bill',{items:[row('Tea',84)],fees:2.50,discount,total:79.25});
    assert.equal(draft.discount,725);
    assert.equal(draft.fees,250);
    assert.equal(audit(draft).mathDelta,0);
  }
  for(const delta of [{fees:-3},{fees:0.001},{discount:1.001},{discount:'-10'},{discount:NaN}]){
    assert.throws(()=>cleanDraft('bill',{items:[row('Tea',84)],...delta}),
      e=>e instanceof ServiceError&&e.message==='unreadable');
  }
  const blank=cleanDraft('bill',{items:[row('Tea',-5)]});
  assert.equal(blank.items[0].price,null);
  assert.equal(blank.total,null);
  assert.equal(blank.discount,0);
  assert.equal(blank.fees,0);
});

test('never promote an equal price or a shared same-script measure into a shortcut',()=>{
  for(const [left,right] of [
    ['Soap','Salt'],['Oil 1 L','Milk 1 L'],['Milk 1 L','Milk 1 kg'],
    ['Wheat 1 kg','Wheat 500 g'],['Coffee 2','Rice 2'],
    ['Rice 1 kg','500 g'],['Rice 1 kg','Rice'],
    ['दूध १ लीटर','तेल १ लीटर'],['दूध १ लीटर','दूध १ किलो'],
    ['ಚಹಾ 100 g','ಸಕ್ಕರೆ 100 g'],['Milk Lite 1 L','Milk 1 L'],
    ['A2 Milk 500 ml','A2 Curd 500 ml'],['Tea पत्ती 100 g','Tea पत्ती 200 g'],
    ['दूध','Milk'],['Oil 0 L','Oil 0 ml']
  ]){
    const result=matchChoices(row(left),[row(right)]);
    assert.equal(result.suggested,null,left+' / '+right);
    assert.deepEqual(result.choices,[right]);
  }
  assert.equal(suggest('Oil 1 L','Milk 1 L',12000),null);
});

test('named equivalents suggest a link only after unit conversion and never auto-link',()=>{
  for(const [left,right] of [
    ['Rice 1000 g','Rice 1 kg'],['Oil 0.5 L','Oil 500 ml'],
    ['Tea 100 g','TEA 100 grams'],['दूध ५०० मिली','Milk 500 ml'],
    ['आटा २ किलो','Atta 2 kg'],['Rice 1.001 kg','Rice 1001 g']
  ]){
    assert.equal(suggest(left,right,6700),right,left);
    const result=audit({items:[row(left)],expected:[row(right)],total:6500});
    assert.equal(result.links.length,0);
    assert.deepEqual(result.differences.map(r=>r.kind),['unplanned','missing']);
  }
  const choices=[row('Atta 2 kg'),row('Millet 2 kg')];
  assert.equal(matchChoices(row('आटा २ किलो'),choices).suggested,null);
  assert.equal(matchChoices(row('Rice 1000 g'),[row('Rice 1 kg',7000),row('चावल 1 kg')]).suggested,'Rice 1 kg');
});

import {dictionaries} from '../public/packs/words.js';
test('only an unambiguous built-in name gets a cross-language shortcut',()=>{
  for(const a of Object.values(dictionaries))for(const b of Object.values(dictionaries)){
    for (const k of ['milk','flour','soap']) {
      const target=b[k]+' 1 kg';
      assert.equal(suggest(a[k]+' 1000 g',target,2700),target);
    }
    assert.equal(suggest(a.flour+' 1 kg',b.milk+' 1 kg'),null);
    assert.equal(suggest(a.soap+' 1 kg',b.flour+' 1 kg'),null);
    assert.equal(suggest('Unbranded 1 kg',b.flour+' 1 kg'),null);
  }
  assert.equal(suggest('तेल १ लीटर','Milk 1 L'),null);
  assert.equal(suggest('चावल २ किलो','Atta 2 kg'),null);
  assert.equal(matchChoices(row('आटा २ किलो'),[row('Atta 2 kg'),row('Flour 2 kg',900)]).suggested,null);
});
