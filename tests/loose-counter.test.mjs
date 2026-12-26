import test from 'node:test';
import {strict as assert} from 'node:assert';
import {counterOrder,weighQuestion} from '../public/packs/counter.js';
import {priceCard} from '../public/lib/counter-questions.js';
import {languages,allLanguages} from '../public/lib/language.js';
import {looseWords} from '../public/lib/loose-words.js';

const quote=()=>({unit:'g',rows:[{count:1,size:1000,price:5500}],
  loose:{grams:250,rate:6200,cost:1550},name:null,partial:false,tag:'sample'});

test('The card totals one sealed bag plus one loose purchase from selected quantities only',()=>{
  const q=quote();
  q.loose.cost=7000000;
  const display=counterOrder({...q,budget:250000,shortfall:799,payment:'hidden',total:999999});
  assert.deepEqual(display,{...quote(),amount:1250,total:7050});
  q.rows[0].price=1;q.loose.grams=700;
  assert.equal(display.rows[0].price,5500);
  assert.equal(display.loose.grams,250);
});

test('Mixed and loose-only quotes round just once, including at half a paisa',()=>{
  const q=quote();
  q.loose.rate=6230;
  const mixed=counterOrder(q);
  assert.equal(mixed.total,7058);
  assert.equal(mixed.loose.cost,1558);
  const only=counterOrder({...q,rows:[],partial:true,tag:'draft'});
  assert.deepEqual([only.amount,only.total,only.partial,only.tag],[250,1558,true,'draft']);
  for(let grams=1;grams<=1000;grams++){
    const rate=grams%2===1?1250:6230;
    const result=counterOrder({unit:'g',rows:[],loose:{grams,rate}});
    const rounded=Number((BigInt(grams)*BigInt(rate)+500n)/1000n);
    assert.equal(result.total,rounded);
    assert.equal(result.loose.cost,rounded);
  }
  assert.equal(counterOrder({unit:'g',rows:[],loose:{grams:1,rate:500}}).total,1);
});

test('Private fields, custom names and translated-key lookalikes cannot enter the card',()=>{
  const q=quote();
  q.rows[0].name='family note';q.loose.label='family note';
  for(const name of ['family note','budget','__proto__','milk','constructor','sample']){
    const card=counterOrder({...q,name,tag:name==='sample'?'not-a-tag':name,budget:901235,private:'family note'});
    assert.equal(card.name,null);
    assert.equal(card.tag,null);
    assert.doesNotMatch(JSON.stringify(card),/family note|budget|901235|__proto__|constructor/);
  }
  const plain=counterOrder({unit:'pcs',rows:[{count:1,size:2,price:100}],name:'family note'});
  assert.equal(plain.name,null);
});

test('Empty, inconsistent, out-of-range or unpriceable rows hide the card',()=>{
  const q=quote();
  for(const bad of [null,{}, {unit:'g',rows:[]},{...q,unit:'ml'}, {...q,unit:'pcs'}, {...q,rows:null},
    {...q,rows:Array(6).fill(q.rows[0])},{...q,rows:[null]}, {...q,loose:0},
    ...[{count:0},{count:1.5},{size:100001},{price:0},{price:Infinity},{price:'5500'}].map(
      edit=>({...q,rows:[{...q.rows[0],...edit}]})),
    ...[{grams:0},{grams:-1},{grams:1.1},{grams:100001},{rate:NaN},{rate:100000001},{rate:0},
      {rate:'6200'},{grams:1,rate:499}].map(edit=>({...q,loose:{...q.loose,...edit}}))
  ])assert.equal(counterOrder(bad),null);
});

test('Pack-only examples, limited partial plans and the largest existing price keep the old arithmetic',()=>{
  for(const [unit,name,count,size,price,amount,total] of [
    ['ml','milk',3,400,2530,1200,7590],
    ['pcs','soap',5,1,950,5,4750],
    ['g','flour',3,2000,11900,6000,35700],
    ['g',null,100000,1,100000000,100000,10000000000000]
  ]){
    const card=counterOrder({unit,name,rows:[{count,size,price}],partial:true,tag:'sample'});
    assert.deepEqual([card.name,card.unit,card.amount,card.total,card.partial,card.tag,card.loose],
      [name,unit,amount,total,true,'sample',null]);
  }
  const six=counterOrder({unit:'g',rows:Array.from({length:6},(_,i)=>({count:1,size:100*(i+1),price:1250}))});
  assert.equal(six.total,7500);assert.equal(six.amount,2100);
});

test('All 23 counter languages use a non-pack prompt, with dedicated weight wording where available',()=>{
  assert.equal(Object.keys(allLanguages).length,23);
  for(const code of Object.keys(allLanguages)){
    const request=weighQuestion(code);
    assert.ok(request&&request.trim().length>5,code);
    assert.notEqual(request,priceCard(code),code);
    assert.doesNotMatch(request,/\d|₹|\{.*?\}/u,code);
    if(Object.hasOwn(languages,code))assert.equal(request,looseWords[code].cashier);
  }
});
