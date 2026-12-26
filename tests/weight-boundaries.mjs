import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {parseMoney,parseQuantity,lineAmount,normalDigits,thousandths,audit} from '../public/lib/audit.js';
import {readMeasure,targetFields} from '../public/lib/list-target.js';
import {solveLoose} from '../public/lib/loose.js';
import {reviewWeight} from '../public/lib/weigh-order.js';
import {totals,readList,forBill} from '../public/lib/list.js';
import {due,generate} from './weight-oracle.mjs';

const start=performance.now();
const summary={scripts:0,parsed:0,rejected:0,quantities:0,roundedLines:0,ties:0,checkedQuotes:0,quotesOverCap:0,quotesEmpty:0,partial:0,consents:0};
const zeros=[0x0030,0x0966,0x09E6,0x0A66,0x0AE6,0x0B66,0x0BE6,0x0C66,0x0CE6,0x0D66,0x0660,0x06F0,0xABF0,0x1C50,0xFF10];
for(const zero of zeros){
  summary.scripts++;
  const digits=text=>text.replace(/[0-9]/g,x=>String.fromCodePoint(zero+Number(x)));
  assert.equal(normalDigits(digits('0123456789')),'0123456789');
  for(const [str,paise] of [['₹62.30',6230],['0.01',1],['₹10,00,000',100000000],
      ['₹10,00,000.01',100000001],['9,999,999.99',999999999],['१0,००,0००',100000000],
      ['0',0],['0.1',10],['0٫50',50],['1٬250٫50',125050],['Rs. 62.50',6250]]){
    assert.equal(parseMoney(digits(str)),paise);
    summary.parsed++;
  }
  for(const [str,qty] of [['.001',.001],['1.001',1.001],['100.000',100],['1,00,000',100000],
      ['100000.000',100000],['99999.999',99999.999],['0٫050',.05]]){
    assert.equal(parseQuantity(digits(str)),qty);
    summary.parsed++;
  }
  for(const [str,grams] of [['1.001 kg',1001],['1.250 kg',1250],['100 kg',100000],['100000 g',100000]]){
    const named='Rice '+digits(str);
    assert.equal(readMeasure(named).size,grams);
    const found=targetFields({row:{name:named,qty:1},cap:null});
    assert.equal(Math.round(Number(found.need)*(found.unit==='kg'?1000:1)),grams);
    summary.parsed++;
  }
  for(const str of ['0.001','-1.00','1e3','10,00,0000','12,34','10,000,000.00']){
    assert.throws(()=>parseMoney(digits(str)));
    summary.rejected++;
  }
  for(const str of ['0','0.0001','-1','100000.001','1e5','1,50']){
    assert.throws(()=>parseQuantity(digits(str)));
    summary.rejected++;
  }
}
for(let grams=1;grams<=100000;grams++){
  const text=Math.trunc(grams/1000)+'.'+String(grams%1000).padStart(3,'0');
  const qty=parseQuantity(text);
  assert.equal(thousandths(qty),grams);
  summary.quantities++;
  for(const rate of [499,500,501,1250,6201,6230,6250,9999999]){
    assert.equal(lineAmount(qty,rate),due(grams,rate));
    summary.roundedLines++;
    if((grams*rate)%1000===500)summary.ties++;
  }
}
assert.throws(()=>lineAmount(100,10000000),e=>e.code==='large');
const {choose,pick}=generate(880002);
const tab=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
for(let trial=0;trial<3500;trial++){
  const unit='g',step=pick([1,5,10,25,50,75,100,250,500]);
  const minimum=step*(1+choose(3)),need=1+choose(2600);
  const loose={rate:pick([6200,6230,6250,500,100000000]),step,minimum,stock:pick([null,0,minimum-1,choose(3000)])};
  const offers=Array.from({length:1+choose(4)},()=>({
    size:pick([50,100,250,333,500,750,1000,2000]),
    price:pick([1,200,3000,5500,100000000]),
    limit:pick([0,1,2,4,null])
  }));
  const q={unit,need,budget:pick([null,0,7100,7050,choose(8000),100000000]),
    name:'चावल',looseLabel:'तौलकर',example:false,allowMix:choose(2)>0,offers,loose};
  const result=solveLoose(q);
  const plan=result.withinBudget?result.best:result.affordable;
  if(!plan?.quantity){
    assert.throws(()=>reviewWeight(q),/empty-order/);
    summary.quotesEmpty++;
    continue;
  }
  if(plan.cost>999999999){
    assert.throws(()=>reviewWeight(q),e=>e.code==='large');
    summary.quotesOverCap++;
    continue;
  }
  const r=reviewWeight(q),s=tab(),p=r.list(s);
  assert.equal(r.quantity,plan.quantity);
  assert.equal(r.cost,plan.cost);
  assert.throws(()=>p.save(q,{}),/confirm/);
  assert.throws(()=>r.toBill(s,q,{}),/confirm/);
  assert.equal(s.getItem('tolu.cart.v1'),null);
  assert.equal(s.getItem('tolu.list.v1'),null);
  summary.consents+=2;
  if(plan.quantity<need){
    assert.throws(()=>p.save(q,{confirmed:true}),/confirm-short/);
    assert.throws(()=>r.toBill(s,q,{confirmed:true}),/confirm-short/);
    summary.consents+=2;
    summary.partial++;
  }
  const consent={confirmed:true,acceptShort:true};
  p.save(q,consent);
  r.toBill(s,q,consent);
  const list=readList(s);
  assert.equal(totals(list).total,plan.cost);
  const cart=JSON.parse(s.getItem('tolu.cart.v1'));
  assert.deepEqual(cart,forBill(list));
  assert.equal(audit({items:cart,expected:cart,total:plan.cost}).mathDelta,0);
  assert.equal(list.items.reduce((n,row)=>n+row.weigh.grams,0),plan.quantity);
  assert.equal(r.list(s).save(q,consent),'same');
  summary.checkedQuotes++;
}
console.log('PASS conversion and handoff',JSON.stringify({...summary,seconds:Number(((performance.now()-start)/1000).toFixed(3))}));
