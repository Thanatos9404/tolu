import test from 'node:test';
import assert from 'node:assert/strict';
import {guardWeighed,listKey,pendingKey,preparePick,readList,revision,savePick,totals,writeList} from '../public/lib/list.js';
import {reviewWeight} from '../public/lib/weigh-order.js';
import {weightRow} from '../public/lib/weigh-row.js';
import {looseWords} from '../public/lib/loose-words.js';
import {words} from '../public/packs/words.js';

function tab(items=[],budget=null,sample=false){
  const data=new Map();
  const s={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  writeList(s,{items,budget,sample});
  return s;
}
function rice(extra={}){
  return {unit:'g',name:'Rice',looseLabel:'Loose',example:false,need:1250,budget:7100,
    allowMix:true,offers:[{size:1000,price:5500},{size:500,price:3000}],loose:{rate:6200,step:50},...extra};
}
function packed(name,extra={}){
  return [ {name:name+' 1 kg',qty:1,price:5500,fromPicker:true,...extra},
           {name:name+' 500 g',qty:1,price:3000,fromPicker:true,...extra} ];
}
const ok={confirmed:true};
const conflict=e=>e.code==='weighed';
const save=(s,q)=>reviewWeight(q).list(s).save(q,ok);

test('An ordinary pack edit cannot leave a loose remainder on a ₹90 trip',()=>{
  const s=tab([],9000),q=rice();
  save(s,q);
  const raw=s.getItem(listKey);
  const proposed=packed('rice');
  for(const fn of [preparePick,savePick]){
    assert.throws(()=>fn(s,proposed),conflict);
    assert.equal(s.getItem(listKey),raw);
    assert.equal(s.getItem(pendingKey),null);
    assert.equal(totals(readList(s)).total,7050);
  }
  assert.throws(()=>revision(readList(s),proposed),conflict);
  assert.throws(()=>guardWeighed(readList(s),proposed),conflict);
  assert.throws(()=>preparePick(s,[{name:'Rice 500 g',qty:1,price:3000}]),conflict);
  assert.throws(()=>savePick(s,reviewWeight(q).rows),conflict);
  assert.equal(preparePick(s,packed('Red rice')),'added');
  assert.equal(preparePick(s,[{name:'Rice 1 L',qty:1,price:5500,fromPicker:true}]),'added');
});

test('Existing ordinary picks and numbered brands cannot silently merge with weighed orders',()=>{
  for(const name of ['Rice','Rice No 1121','Rice / അരി','बासमती चावल']){
    const s=tab([],10000),q=rice({name});
    assert.equal(preparePick(s,packed(name)),'added');
    const raw=s.getItem(listKey);
    assert.throws(()=>reviewWeight(q).list(s),conflict);
    assert.equal(s.getItem(listKey),raw);
    const other=tab();save(other,q);
    assert.throws(()=>preparePick(other,packed(name)),conflict);
  }
});

test('Changing the language of a preset never duplicates or unlocks a picked order',()=>{
  for(const kind of ['rice','atta','flour']){
    const s=tab(),canonical=kind==='rice'?'rice':'atta';
    const q=rice({preset:kind,name:kind==='rice'?'Rice':'Atta',example:true});
    save(s,q);
    const old=readList(s);
    old.items[1].checked=true;
    writeList(s,old);
    for(const [code,t] of Object.entries(looseWords)){
      const name=canonical==='rice'?t.rice:words(code).flour;
      const current={...q,preset:canonical,name,looseLabel:t.weighed};
      assert.equal(save(s,current),'same');
      const saved=readList(s);
      assert.equal(saved.items.length,2);
      assert.equal(totals(saved).total,7050);
      assert.equal(saved.items[1].checked,true);
      assert.ok(saved.items.every(row=>row.weigh.preset===canonical));
      const changed={...current,loose:{rate:6210,step:50}};
      const p=reviewWeight(changed).list(s);
      assert.equal(p.locked,true);assert.throws(()=>p.save(changed,ok),/picked/);
      const localized=weightRow({...saved.items[1].weigh,source:name,label:t.weighed});
      assert.equal(localized.name,name+' · '+t.weighed+' /kg');
      const ordinary=[{name:name+' 1 '+words(code).kg,presetKey:kind+'/g/1000',qty:1,price:5500}];
      assert.throws(()=>preparePick(s,ordinary),conflict);
      const reverse=tab();
      assert.equal(preparePick(reverse,ordinary),'added');
      assert.throws(()=>reviewWeight(q).list(reverse),conflict);
    }
  }
});

test('Explicitly entered matching lines require consent, unrelated dimensions stay separate',()=>{
  const items=['Rice 1 kg','Rice','Rice 1 L','Red Rice','Rice 2 pcs'].map(name=>({name,qty:1,checked:false,price:null}));
  const s=tab(items),q=rice();
  const p=reviewWeight(q).list(s);
  assert.deepEqual(p.similar,[0,1]);
  assert.throws(()=>p.save(q,ok),/confirm-existing/);
  assert.deepEqual(readList(s).items,items);
  p.save(q,{...ok,allowAlongside:true});
  assert.equal(readList(s).items.length,7);
  assert.throws(()=>preparePick(s,packed('Rice')),conflict);
});

test('Verified replacement of the entire sample clears the example badge',()=>{
  const q=rice({example:true,preset:'rice'}),s=tab();
  save(s,q);
  assert.equal(readList(s).sample,true);
  const actual={...q,example:false};
  assert.equal(save(s,actual),'replace');
  assert.equal(readList(s).sample,false);
  assert.ok(readList(s).items.every(r=>!r.example));
  const other=tab([{name:'Tea',qty:1,checked:false,price:50,example:true}]);
  save(other,q);save(other,actual);
  assert.equal(readList(other).sample,true);
});

test('Changing or removing a preset expires a pending order, and invalid preset names are rejected',()=>{
  const q=rice({preset:'rice'}),r=reviewWeight(q),s=tab();
  const p=r.list(s);
  for(const preset of ['atta',null,undefined]){
    assert.throws(()=>p.save({...q,preset},ok),/expired/);
    assert.throws(()=>r.toBill(s,{...q,preset},ok),/expired/);
  }
  for(const preset of ['milk','soap','MY_LABEL',false,0,{}]) {
    assert.throws(()=>reviewWeight({...q,preset}),/invalid/);
  }
  assert.equal(s.getItem('tolu.cart.v1'),null);
  assert.equal(readList(s).items.length,0);
});
