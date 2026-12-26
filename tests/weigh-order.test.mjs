import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewWeight} from '../public/lib/weigh-order.js';
import {checkedList,forBill,readList,writeList,oneLess,totals,listText} from '../public/lib/list.js';
import {startMatch,resumeMatch} from '../public/lib/list-target.js';
import {audit} from '../public/lib/audit.js';
const ok={confirmed:true},partial={...ok,acceptShort:true};
const rice=()=>({
  unit:'g',name:'Rice',looseLabel:'Loose',example:false,need:1250,budget:7100,allowMix:true,
  offers:[{size:1000,price:5500},{size:500,price:3000}],loose:{rate:6200,step:50}
});
function local(items=[],budget=null){
  const data=new Map(),s={
    getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),
    removeItem:k=>data.delete(k)
  };
  writeList(s,{items,budget,sample:false});
  return s;
}
const row=(name,price=null,qty=1)=>({name,price,qty,checked:false});
const cart=s=>JSON.parse(s.getItem('tolu.cart.v1'));

test('Bill receives a separate fractional kg rate row, no budget or confirmation metadata',()=>{
  const q=rice(),s=local();
  q.loose.rate=6230;
  const r=reviewWeight(q);
  assert.equal(r.cost,7058);
  assert.equal(r.quantity,1250);
  assert.throws(()=>r.toBill(s,q,{}),/confirm/);
  assert.equal(cart(s),null);
  r.toBill(s,q,ok);
  const expected=cart(s);
  assert.deepEqual(expected,[
    {name:'Rice 1 kg',qty:1,price:5500},
    {name:'Rice · Loose /kg',qty:.25,price:6230}
  ]);
  const items=structuredClone(expected);
  items[1].qty=.3;
  const a=audit({items,expected,total:7369});
  assert.equal(a.itemDelta,311);
  assert.equal(a.mathDelta,0);
  assert.equal(a.differences[0].plannedQty,.25);
  assert.equal(a.differences[0].quantity,.3);
  assert.equal(a.differences[0].kind,'extra');
  assert.equal(readList(s).items.length,0);
});

test('Partial plan needs a second explicit decision and reports both gaps',()=>{
  const q={...rice(),budget:7000,example:true},s=local(),r=reviewWeight(q);
  assert.equal(r.cost,6740);assert.equal(r.missing,50);
  assert.equal(r.result.shortfall,50);
  assert.throws(()=>r.toBill(s,q,ok),/confirm-short/);
  const p=r.list(s);
  assert.throws(()=>p.save(q,ok),/confirm-short/);
  assert.deepEqual(readList(s).items,[]);
  r.toBill(s,q,partial);
  assert.ok(cart(s).every(row=>row.example));
  assert.equal(p.save(q,partial),'add');
  assert.equal(readList(s).sample,true);
  assert.equal(totals(readList(s)).total,6740);
});

test('Edits, including compensating edits with the same total, invalidate a pending decision',()=>{
  const q=rice(),s=local(),r=reviewWeight(q);
  const p=r.list(s);
  const swapped=rice();
  swapped.offers[0].price+=1;swapped.loose.rate-=4;
  assert.equal(reviewWeight(swapped).cost,r.cost);
  for(const change of [
    {name:'Flour'},{example:true},{looseLabel:'खुला'},{budget:7150},{need:1249},{allowMix:false},
    {loose:{...q.loose,step:25}},{loose:{...q.loose,stock:250}},swapped
  ]){
    const updated={...q,...change};
    assert.throws(()=>r.toBill(s,updated,ok),/expired/);
    assert.throws(()=>p.save(updated,ok),/expired/);
  }
  assert.equal(cart(s),null);assert.deepEqual(readList(s).items,[]);
  r.plan.cost=1;r.rows[1].qty=1;p.next.items.length=0;
  r.toBill(s,q,ok);p.save(q,ok);
  assert.equal(cart(s)[1].qty,.25);assert.equal(totals(readList(s)).total,7050);
});

test('A revised source group needs review, repeated taps are harmless and picked rows stay put',()=>{
  const s=local([row('Tea',1000)]),q=rice(),r=reviewWeight(q);
  const first=r.list(s);
  assert.equal(first.save(q,ok),'add');
  assert.throws(()=>first.save(q,ok),/expired/);
  assert.equal(r.list(s).save(q,ok),'same');
  assert.equal(readList(s).items.length,3);
  const tight={...q,budget:7000},t=reviewWeight(tight);
  const revise=t.list(s);
  assert.equal(revise.action,'replace');
  assert.equal(revise.previous.length,2);
  assert.equal(revise.sums.total,7740);
  assert.equal(totals(readList(s)).total,8050);
  const picked=readList(s);picked.items[1].checked=true;writeList(s,picked);
  assert.throws(()=>revise.save(tight,partial),/expired/);
  assert.equal(t.list(s).locked,true);
  assert.throws(()=>t.list(s).save(tight,partial),/picked/);
  assert.equal(r.list(s).save(q,ok),'same');
  assert.ok(readList(s).items[1].checked);
  picked.items[1].checked=false;writeList(s,picked);
  assert.equal(t.list(s).save(tight,partial),'replace');
  assert.equal(totals(readList(s)).total,7740);
  assert.equal(readList(s).items[0].name,'Tea');
  assert.equal(readList(s).items.length,3);
});

test('A last unpriced grocery retains its own original quantity and the rest of the budget',()=>{
  const s=local([row('Tea',1000),row('चावल १.५ किलो')],8100);
  startMatch(s,readList(s),1);const {id}=resumeMatch(s);
  const q={...rice(),name:'चावल',looseLabel:'खुला'},r=reviewWeight(q);
  assert.equal(r.missing,0);
  const p=r.list(s,id);
  assert.equal(p.shortage,250);
  assert.equal(p.sums.balance,50);
  assert.equal(p.overBy,0);assert.equal(p.action,'replace');
  assert.throws(()=>p.save(q,ok),/confirm-short/);
  assert.equal(readList(s).items.length,2);
  assert.equal(p.save(q,partial),'replace');
  const list=readList(s);
  assert.equal(list.items.length,3);
  assert.equal(list.items[2].name,'चावल · खुला /kg');
  assert.equal(list.items[2].qty,.25);
  assert.equal(totals(list).total,8050);
  assert.equal(forBill(list)[2].price,6200);
  assert.equal(list.items[0].name,'Tea');
});

test('Stale target, unrelated name, incompatible units, unknown mass and conflicting quote cannot replace a need',()=>{
  const q=rice(),r=reviewWeight(q);
  for(const [name,error] of [['Milk 1 kg',/different-item/],['Rice 1 L',/unknown-weight/],['Rice',/unknown-weight/]]){
    const s=local([row(name)]);startMatch(s,readList(s),0);
    assert.throws(()=>r.list(s,resumeMatch(s).id),error);
  }
  const s=local([row('Rice 1 kg')]);
  startMatch(s,readList(s),0);
  const p=r.list(s,resumeMatch(s).id);
  startMatch(s,readList(s),0);
  assert.throws(()=>p.save(q,ok),/expired/);
  const a=r.list(s);
  assert.deepEqual(a.similar,[0]);
  assert.throws(()=>a.save(q,ok),/confirm-existing/);
  a.save(q,{...ok,allowAlongside:true});
  startMatch(s,readList(s),0);
  assert.throws(()=>r.list(s,resumeMatch(s).id),/existing-order/);
});

test('Known overspend blocks a list change, pending prices leave the final total unknown',()=>{
  const q=rice(),r=reviewWeight(q),s=local([row('Soap',1000),row('Tea')],8000);
  const p=r.list(s);
  assert.equal(p.sums.subtotal,8050);assert.equal(p.sums.total,null);
  assert.equal(p.overBy,50);assert.equal(p.canSave,false);
  assert.throws(()=>p.save(q,ok),/over-budget/);
  assert.equal(readList(s).items.length,2);
  const changed=readList(s);changed.budget=8200;writeList(s,changed);
  assert.throws(()=>p.save(q,ok),/expired/);
  const good=r.list(s);
  assert.equal(good.overBy,0);assert.equal(good.sums.balance,null);
  good.save(q,ok);
  assert.equal(totals(readList(s)).unpriced,1);
});

test('Protected loose minimum and step survive a round trip and whole kilos never become pack-count suggestions',()=>{
  const q={...rice(),need:2000,budget:12000,offers:[{size:500,price:3100,limit:0}],loose:{step:250,minimum:1500,rate:5000,stock:2000}};
  const r=reviewWeight(q),s=local();
  r.list(s).save(q,ok);
  const saved=readList(s);
  assert.equal(saved.items[0].qty,2);
  saved.budget=9000;
  assert.equal(oneLess(saved),null);
  delete saved.items[0].keepQty;
  assert.equal(oneLess(saved),null);
  assert.equal(checkedList(saved).items[0].keepQty,true);
  assert.equal(saved.items[0].weigh.minimum,1500);
  for(const delta of [
    {qty:1},{price:999},{name:'Another item'},
    {qty:1.75,weigh:{...saved.items[0].weigh,grams:1751}},
    {weigh:{...saved.items[0].weigh,minimum:1375}},
    {weigh:{...saved.items[0].weigh,stock:1999}}
  ])assert.throws(()=>checkedList({...saved,items:[{...saved.items[0],...delta}]}));
  const pack={...q,offers:[{size:500,price:1000,limit:4}]};
  const packStore=local();reviewWeight(pack).list(packStore).save(pack,ok);
  const packList=readList(packStore),line=packList.items[0];
  packList.budget=3000;
  assert.equal(line.qty,4);assert.equal(oneLess(packList),null);
  for(const delta of [{qty:3},{qty:4.5},{weigh:{...line.weigh,stock:3}}]){
    assert.throws(()=>checkedList({...packList,items:[{...line,...delta}]}));
  }
});

test('Caps, example flags, missing prices, impossible baskets and blocked storage fail without an automatic cart',()=>{
  const q=rice(),r=reviewWeight(q);
  for(const change of [{example:undefined},{name:' '},{name:'a'.repeat(80)},{name:'Tea\nRice'},
    {looseLabel:' '},{budget:0},{offers:[{size:500,price:null}]},
    {budget:null,need:100000,offers:[{size:1,price:100000000}],loose:{step:1,rate:100000000}}
  ])assert.throws(()=>reviewWeight({...q,...change}));
  const s=local(Array.from({length:99},()=>row('Tea',1)));
  assert.throws(()=>r.list(s),/rows/);
  assert.equal(readList(s).items.length,99);
  const deny={getItem:()=>null,setItem:()=>{throw Error('storage denied')}};
  assert.throws(()=>r.toBill(deny,q,ok),/storage denied/);
  assert.throws(()=>r.list(deny).save(q,ok),/storage denied/);
});

test('Bilingual rice and a flat line total keep their weight, amount and privacy in a mixed basket',()=>{
  const q={unit:'g',name:'Rice / അരി',looseLabel:'തൂക്കി',example:false,
    need:3000,allowMix:true,offers:[{size:1000,price:4500,limit:1}],
    loose:{rate:5000,minimum:500,step:250,stock:3000}};
  const s=local([row('Soap',1200,2)],18000);
  const r=reviewWeight(q);
  r.list(s).save(q,ok);
  const list=readList(s);
  const text=listText(list,{title:'List',total:'Total'});
  assert.ok(text.includes('Rice / അരി · തൂക്കി /kg · 2 kg × ₹50 = ₹100'));
  assert.ok(!text.includes('₹180')&&!text.includes('stock'));
  const expected=forBill(list),items=structuredClone(expected);
  items[2]={name:items[2].name,qty:3,basis:'line',price:null,lineAmount:15000};
  const bill=audit({items,expected,total:21900});
  assert.equal(bill.calculated,21900);
  assert.equal(bill.expected,16900);
  assert.equal(bill.itemDelta,5000);
  assert.equal(bill.mathDelta,0);
  assert.equal(bill.differences.length,1);
  assert.equal(bill.differences[0].lineBased,true);
  assert.equal(bill.differences[0].plannedQty,2);
  assert.equal(bill.differences[0].quantity,3);
  assert.equal(bill.hasLineAmounts,true);
  // A slash is ambiguous in a free-text request. Preserve the original
  // unpriced need rather than assuming the two labels are interchangeable.
  const ambiguous=local([row('Rice / അരി 3 kg')]);
  startMatch(ambiguous,readList(ambiguous),0);
  assert.throws(()=>r.list(ambiguous,resumeMatch(ambiguous).id),/different-item|unknown-weight/);
  assert.equal(readList(ambiguous).items[0].price,null);
});

test('Duplicate size offers retain independent stock limits and rates',()=>{
  const q={...rice(),need:2400,budget:null,
    offers:[{size:1000,price:4000,limit:1},{size:1000,price:4100,limit:1}],
    loose:{rate:6201,step:100,minimum:200,stock:400}};
  const s=local(),r=reviewWeight(q);
  assert.equal(r.cost,10580);
  r.list(s).save(q,ok);
  const list=readList(s);
  assert.deepEqual(list.items.map(x=>[x.qty,x.weigh.stock,x.price]),[[1,1,4000],[1,1,4100],[.4,400,6201]]);
  assert.equal(r.list(s).save(q,ok),'same');
  assert.equal(totals(readList(s)).total,10580);
  const expected=forBill(list);
  const bill=audit({items:expected,expected,total:10580});
  assert.equal(bill.differences.length,0);
  assert.equal(bill.mathDelta,0);
});

test('Every whole-gram fraction of one kilogram matches the receipt and list to the paisa',()=>{
  // The fixed pack is out of stock. Each gram quantity is the first legal
  // loose purchase, so the check is independent of the pack search.
  for(let grams=1;grams<=1000;grams++){
    const rate=grams%2===1?6250:6230;
    const q={unit:'g',name:'Rice',looseLabel:'Loose',example:false,
      need:grams,allowMix:false,offers:[{size:grams,price:1,limit:0}],
      loose:{rate,step:grams,stock:grams}};
    const due=Number((BigInt(grams)*BigInt(rate)+500n)/1000n);
    const s=local(),r=reviewWeight(q);
    assert.equal(r.cost,due);
    r.toBill(s,q,ok);
    const items=cart(s);
    assert.equal(items[0].qty,grams/1000);
    assert.equal(audit({items,total:due}).mathDelta,0);
    r.list(s).save(q,ok);
    assert.equal(totals(readList(s)).total,due);
  }
});
