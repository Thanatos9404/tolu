import assert from 'node:assert/strict';
import test from 'node:test';
import {checkedList, oneLess, readList, writeList, totals, forBill, savePick} from '../public/lib/list.js';
import {languages} from '../public/lib/language.js';
import {localItem, listWords} from '../public/list/words.js';

const row=(name, qty, price, extra={})=>({name,qty,price,checked:false,...extra});
const milk=row('Milk 500 ml',2,3100), tea=row('Tea 100 g',1,6800), soap=row('Soap',1,3400);
const keep = item => ({...item,keepQty:true});
const picked = item => ({...item,checked:true});
const trip=(...items)=>({items,budget:16000,sample:false});
const store=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};

test('The ₹164 request keeps both pouches only when the shopper asks',()=>{
 const flex=trip(milk,tea,soap), required=trip(keep(milk),tea,soap);
 assert.deepEqual(oneLess(flex),{index:0,qty:1,price:3100,total:13300});
 assert.equal(oneLess(required),null);
 assert.equal(oneLess(trip(picked(milk),tea,soap)),null);
 assert.equal(totals(required).balance,-400);
 assert.equal(required.items[0].qty,2);
});

test('Skip picked and required candidates, choose least saving that suffices, keep stable ties',()=>{
 const list=trip(keep(milk),picked(row('Lemons',2,500)),row('Tea',2,3200),row('Soap A',2,1800),row('Soap B',2,1800));
 list.budget=totals(list).total-400;
 const saved=structuredClone(list);
 assert.deepEqual(oneLess(list),{index:3,qty:1,price:1800,total:19000});
 assert.deepEqual(list,saved);
 list.budget=totals(list).total-1801;
 assert.equal(oneLess(list).index,2);
});

test('An unchecked, unpriced required item leaves only a subtotal. A genuine zero completes the total',()=>{
 const pending=trip(milk,tea,soap,keep(row('Bag',2,null)));
 assert.equal(totals(pending).subtotal,16400);
 assert.equal(totals(pending).balance,null);
 assert.equal(oneLess(pending),null);
 assert.throws(()=>forBill(pending),{code:'unpriced'});
 pending.items[3].price=0;
 assert.equal(totals(pending).total,16400);
 assert.equal(oneLess(pending).index,0);
 assert.equal(forBill(pending)[3].price,0);
});

test('Opt-in survives storage and relabelling, is absent in bills, ignores unrelated metadata',()=>{
 const storage=store();
 const required=trip(keep({...milk,presetKey:'milk/ml/500'}),tea,soap);
 writeList(storage,required);
 const saved=readList(storage);
 assert.deepEqual(saved,required);
 assert.equal(localItem(saved.items[0],'hi').keepQty,true);
 assert.deepEqual(forBill(saved)[0],{name:milk.name,qty:2,price:3100});
 assert.equal(oneLess(saved),null);
 for(const val of [false,1,'true',null,undefined]) assert.deepEqual(checkedList(trip({...milk,keepQty:val})),trip(milk));
 const other=store();
 assert.ok(savePick(other,[keep(milk)]));
 assert.deepEqual(readList(other).items,[milk]);
});

test('For each combination of two rows, skip protected rows and preserve existing choices otherwise',()=>{
 let cases=0;
 const states=[{}, {checked:true}, {keepQty:true}, {checked:true,keepQty:true}];
 for(const a of states)for(const b of states)for(const qty of [1,1.5,2,3])for(const price of [0,1,100,3100])for(const budget of [null,0,1,100,199,1200,3100,6199,6200,6400,16000]){
   const list={...trip(row('A',qty,price,a),row('B',2,100,b)),budget};
   const before=structuredClone(list);
   const total=Math.round(qty*price)+200; // A fractional line rounds to whole paise.
   const candidates=list.items.flatMap((item,index)=>
     !item.keepQty && !item.checked && Number.isInteger(item.qty) && item.qty>=2 &&
     budget!==null && total>budget && total-item.price<=budget
       ? [{index,qty:item.qty-1,price:item.price,total:total-item.price}] : []);
   const best=candidates.sort((a,b)=>b.total-a.total)[0] ?? null;
   const result=oneLess(list);
   assert.deepEqual(result,best);
   if(result){
     const selected=list.items[result.index];
     assert.ok(!selected.checked&&!selected.keepQty&&result.qty>=1&&result.total<=budget);
   }
   assert.deepEqual(list,before);
   cases++;
 }
 assert.equal(cases,2816);
});
test('The two actions include their distinct quantities in every language',()=>{
 for(const code of Object.keys(languages)){
   const t=listWords(code);
   for(const phrase of [t.apply,t.keepCurrent])assert.equal(phrase.split('{qty}').length,2,code);
   assert.notEqual(t.apply,t.keepCurrent,code);
   for(const label of [t.keepQty,t.keepHint,t.qtyKept])assert.ok(label.trim(),code);
 }
});
