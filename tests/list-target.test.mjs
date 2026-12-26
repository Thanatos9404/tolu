import test from 'node:test';
import assert from 'node:assert/strict';
import { listKey, pendingKey, readList, writeList, totals, forBill, oneLess } from '../public/lib/list.js';
import { readMeasure, matchKey, startMatch, resumeMatch, keepMatch, targetFields, queueReview, takeReview } from '../public/lib/list-target.js';
import { languages } from '../public/lib/language.js';
import { tripWords } from '../public/lib/trip-words.js';
import { words } from '../public/packs/words.js';

const store=()=>{
  const map=new Map();
  return { getItem:k=>map.get(k)??null, setItem:(k,v)=>map.set(k,v), removeItem:k=>map.delete(k) };
};
const row=(name,qty=1,price=null)=>({name,qty,price,checked:false});
const list=()=>({
  budget:50000, sample:false, items:[
    {...row('Soap',1,3400),checked:true},
    {...row('Atta 7 kg'),keepQty:true},
    row('Milk',2,3100)
  ]
});
const selection=[row('Atta 5 kg',1,27800),row('Atta 2 kg',1,11900)];
function begin(l=list(),index=1){
  const s=store();
  writeList(s,l);
  startMatch(s,l,index);
  return [s,resumeMatch(s)];
}

test('plain words, product codes, ranges and mixed measurements do not establish a weight',()=>{
  for (const x of ['Tea','5 Star','2 Milk','Milk 2','Item 3.5','Flour 2-3 kg','R3 2 kg','Soap / 2 kg',
      'Milk 500 ml + 500 ml','1 kg rice 500g','5 kg 2 kg','Tea 0.5 g','Rice 0g','Milk 1.2001 L',
      'Tea packets 2 x 1 kg','1 kg','1.5kg','Milk a litre','Milk 1 mlb']) {
    assert.equal(readMeasure(x),null,x);
  }
});
test('explicit local measurements, both orders and native numerals use integer base units',()=>{
  for (const [name,unit,size,label] of [
    ['Atta 7 kg','kg',7000,'Atta'],['७ किलो आटा','kg',7000,'आटा'],['அரிசி ௨ கிலோ','kg',2000,'அரிசி'],
    ['Milk 500ML','ml',500,'Milk'],['दूध ५०० मिली','ml',500,'दूध'],['दूध 500 मिलीलीटर','ml',500,'दूध'],['1.25L Milk','L',1250,'Milk'],
    ['Flour 125.5 g','g',null,'Flour'],['ময়দা ৩ কেজি','kg',3000,'ময়দা'],
    ['2 కిలో పిండి','kg',2000,'పిండి'],['ಚಹಾ ೨೫೦ ಗ್ರಾಂ','g',250,'ಚಹಾ'],['Soap 4 pcs','pcs',4,'Soap']
  ]) assert.deepEqual(readMeasure(name),size?{name:label,unit,size}:null,name);
});
test('every unit already shown in the eleven interfaces is recognized',()=>{
  for (const lang of Object.keys(languages)) {
    const t=words(lang), ui=tripWords[lang];
    assert.ok(Object.keys(ui).length===6 && Object.values(ui).every(str=>str.trim()));
    assert.equal(ui.allowance.match(/\{amount\}/g)?.length,1);
    for(const unit of ['kg','g','L','ml','pcs']) assert.equal(readMeasure('Tolu 1 '+t[unit])?.unit,unit,lang+' '+t[unit]);
  }
});
test('at most one missing price gets a cap, including a zero balance',()=>{
  assert.deepEqual(targetFields(begin()[1]),{name:'Atta',need:'7',unit:'kg',budget:'404'});
  const trip=list();
  trip.items.push(row('Tea'));
  assert.equal(targetFields(begin(trip)[1]).budget,'');
  trip.items.pop();
  for (const [amount,result] of [[9599,'0'],[9600,'0'],[9615,'0.15'],[null,''],[999999999,'']]) {
    trip.budget=amount;
    assert.equal(targetFields(begin(trip)[1]).budget,result);
  }
});
test('counts multiply sizes once, preserving fractional quantities and safe manual blanks',()=>{
  const value=(name,qty)=>targetFields({row:row(name,qty),cap:null});
  assert.deepEqual(value('Milk 500ml',2),{name:'Milk',need:'1000',unit:'ml',budget:''});
  assert.equal(value('Flour 1 kg',0.25).need,'0.25');
  assert.equal(value('Soap',4).unit,'pcs');
  assert.equal(value('Soap',4).need,'4');
  assert.equal(value('Tea',1).need,'');
  assert.equal(value('5 Star',2).need,'');
  assert.equal(value('Soap',0.01).need,'');
  assert.equal(value('Tea 1 g',0.5).need,'');
  assert.equal(value('Tea 100 kg',2).need,'');
});
test('review is one-shot and read-only with replace and both projections',()=>{
  const [s,match]=begin(), before=s.getItem(listKey);
  keepMatch(s,match,{budget:'399'});
  assert.deepEqual(resumeMatch(s).draft,{budget:'399'});
  assert.equal(queueReview(s,match,selection),true);
  assert.equal(s.getItem(listKey),before);
  const change=takeReview(s,readList(s));
  assert.equal(s.getItem(listKey),before);
  assert.equal(s.getItem(pendingKey),null);
  assert.equal(takeReview(s,readList(s)),null);
  assert.equal(change.shortage,null);
  assert.equal(totals(change.replace).total,49300);
  assert.equal(totals(change.both).unpriced,1);
  assert.equal(change.replace.items[0].checked,true);
  assert.equal(change.replace.items[1].keepQty,true);
  assert.equal(change.replace.items[2].keepQty,true);
  assert.equal(change.replace.items.at(-1).keepQty,undefined);
  assert.deepEqual(forBill(change.replace).map(r=>r.name),['Soap','Atta 5 kg','Atta 2 kg','Milk']);
});
test('a cheaper but short basket is flagged against the original amount even if the picker target changed',()=>{
  const trip=list();
  trip.budget=40500;
  const [s,match]=begin(trip);
  queueReview(s,match,[row('Atta 2 kg',3,11900)]);
  const change=takeReview(s,trip);
  assert.deepEqual(change.shortage,{amount:1,unit:'kg'});
  assert.equal(oneLess(change.replace)?.index,undefined);
  assert.equal(oneLess({...change.replace,budget:45000}).price,3100);
});
test('a changed or checked row, stale tab or altered allowance blocks replacement',()=>{
  for (const mutate of [
    l=>l.items[1].name='Basmati 7 kg', l=>l.items[1].qty=2, l=>l.items[1].price=18500,
    l=>l.items[1].keepQty=false, l=>l.items.reverse()&&l.items.shift(), l=>l.budget=49999,
    l=>l.items[2].price=4100
  ]) {
    const [s,match]=begin(), l=list();
    mutate(l);writeList(s,l);
    assert.throws(()=>queueReview(s,match,selection),/expired/);
    assert.equal(s.getItem(pendingKey),null);
  }
  const [s,match]=begin();
  queueReview(s,match,selection);
  startMatch(s,list(),1);
  assert.throws(()=>keepMatch(s,match,{}),/expired/);
  assert.throws(()=>takeReview(s,readList(s)),/expired/);
  assert.equal(s.getItem(pendingKey),null);
  s.removeItem(matchKey);
  assert.equal(resumeMatch(s),null);
  assert.throws(()=>startMatch(s,list(),0),/expired/);
});
test('a full list cannot exceed the receipt limit and may still replace one row',()=>{
  const trip=list();
  for(let i=3;i<100;i++)trip.items.push(row('Tea '+i,1,50));
  const [s,match]=begin(trip);
  assert.equal(queueReview(s,match,selection),false);
  assert.equal(queueReview(s,match,[selection[0]]),true);
  const change=takeReview(s,trip);
  assert.ok(change.replace);
  assert.equal(change.both,null);
  assert.throws(()=>queueReview(s,match,[row('X')]),/invalid/);
});
