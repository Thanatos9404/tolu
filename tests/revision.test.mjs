import test from 'node:test';
import assert from 'node:assert/strict';
import { listKey, pendingKey, preparePick, readList, writeList, takePending, totals, forBill, revision } from '../public/lib/list.js';
import { languages } from '../public/lib/language.js';
import { billLimits } from '../public/lib/audit.js';
import { listWords, localItem } from '../public/list/words.js';
const large = {name:'Atta 5 kg',qty:1,price:27800,presetKey:'atta/g/5000'};
const small = {name:'Atta 2 kg',qty:1,price:11900,presetKey:'atta/g/2000'};
const revised = [{...small,qty:3}];
const tab = () => {
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
};
function original() {
  const store=tab();
  assert.equal(preparePick(store,[large,small]),'added');
  return store;
}
test('A smaller budget offers a choice and never automatically doubles the flour',()=>{
  const store=original(),before=store.getItem(listKey);
  assert.equal(preparePick(store,revised),'review');
  assert.equal(store.getItem(listKey),before);
  const plan=takePending(store,readList(store));
  assert.equal(totals(plan.replace).total,35700);
  assert.equal(totals(plan.both).total,75400);
  assert.equal(totals(readList(store)).total,39700);
  assert.equal(takePending(store,readList(store)),null);
  assert.equal(store.getItem(pendingKey),null);
  assert.deepEqual(forBill(plan.replace),[{name:'Atta 2 kg',qty:3,price:11900}]);
});
test('A subset, a price change and an alternative size all require a decision',()=>{
  const list=readList(original());
  assert.equal(revision(list,[small]).replace.items.length,1);
  assert.equal(totals(revision(list,[large,{...small,price:10700}]).replace).total,38500);
  assert.equal(revision(list,[{...small,name:'Atta 1 kg',presetKey:'flour/g/1000'}]).previous.length,2);
  assert.equal(revision(list,[{...small,name:'आटा 2 किलो'},large]).same,true);
});
test('Checked groceries survive a change, unrelated rows stay in order and keep the trip budget',()=>{
  const store=original(), before=readList(store);
  before.items.unshift({name:'Fruit',qty:2,price:3000,checked:true});
  before.items.push({name:'Atta 5 kg',qty:1,price:12400,checked:false});
  before.budget=60000;
  writeList(store,before);
  const offer=revision(before,revised);
  assert.deepEqual(offer.replace.items.map(o=>o.name),['Fruit','Atta 2 kg','Atta 5 kg']);
  assert.equal(offer.replace.budget,60000);
  assert.equal(offer.replace.items[0].checked,true);
  before.items[1].checked=true;
  const locked=revision(before,revised);
  assert.equal(locked.locked,true);
  assert.equal(locked.replace,null);
  assert.deepEqual(locked.both.items.slice(0,4),before.items);
  assert.equal(locked.both.items.at(-1).checked,false);
});
test('Unrelated brands, custom names and units do not silently overwrite each other',()=>{
  const store=tab();
  const edit = name=>({name,fromPicker:true,qty:1,price:2590});
  assert.equal(preparePick(store,[edit('Basmati 500 g')]),'added');
  assert.equal(preparePick(store,[edit('Sona Masoori 500 g')]),'added');
  assert.equal(preparePick(store,[edit('Basmati 1 L')]),'added');
  assert.equal(preparePick(store,[edit('Basmati 1 kg')]),'review');
  const pick=takePending(store,readList(store));
  assert.equal(pick.previous.length,1);
  assert.equal(pick.previous[0].name,'Basmati 500 g');
  assert.deepEqual(pick.replace.items.map(x=>x.name),['Basmati 1 kg','Sona Masoori 500 g','Basmati 1 L']);
  assert.equal(preparePick(store,[edit('Basmati 500 g')]),'same');
  assert.equal(store.getItem(pendingKey),null);
});
test('An overfull list can replace a plan without offering an impossible second copy',()=>{
  const list=readList(original());
  while(list.items.length<billLimits.rows)list.items.push({name:'Other',price:1234,qty:1,checked:false});
  const offer=revision(list,revised);
  assert.equal(offer.both,null);
  assert.equal(offer.replace.items.length,billLimits.rows-1);
});
test('A corrupted handoff cannot write to a saved list and is consumed once',()=>{
  const store=original(), before=store.getItem(listKey);
  store.setItem(pendingKey,'{"x":');
  assert.throws(()=>takePending(store,readList(store)));
  assert.equal(store.getItem(listKey),before);
  assert.equal(store.getItem(pendingKey),null);
});
test('Changing scripts translates only known presets, leaving editable text alone',()=>{
  for(const language of Object.keys(languages)){
    assert.match(localItem(large,language).name,/5 /);
    for(const key of ['revise','both','locked','replace','previous','latest'])assert.ok(listWords(language)[key].length);
    const custom={name:'My own atta 2 kg',fromPicker:true};
    assert.equal(localItem(custom,language).name,custom.name);
  }
  assert.match(localItem(small,'hi').name,/आटा 2 किलो/);
  assert.equal(localItem(small,'en').name,'Atta 2 kg');
});
