import assert from 'node:assert/strict';
import test from 'node:test';
import {solveLoose} from '../public/lib/loose.js';
import {packIndex,solve} from '../public/lib/optimizer.js';
import {lineAmount,audit} from '../public/lib/audit.js';
import {checkedList,totals,forBill} from '../public/lib/list.js';

const example={
  need:1250,unit:'g',budget:7100,
  offers:[{size:1000,price:5500},{size:500,price:3000}],
  loose:{rate:6200,step:50}
};

test('Mixing must be explicitly approved, both standalone options remain visible',()=>{
  const plain=solveLoose(example);
  const mixed=solveLoose({...example,allowMix:true});
  assert.equal(plain.withinBudget,false);
  assert.deepEqual(plain.best,{counts:[0,0],loose:1250,looseCost:7750,cost:7750,quantity:1250});
  assert.equal(plain.packOnly.cost,8500);
  assert.equal(plain.packOnly.quantity,1500);
  assert.equal(plain.shortfall,650);
  assert.equal(plain.affordable.quantity,1100);
  assert.equal(plain.affordable.cost,6820);
  assert.equal(mixed.withinBudget,true);
  assert.deepEqual(mixed.best,{counts:[1,0],loose:250,looseCost:1550,cost:7050,quantity:1250});
  assert.equal(mixed.shortfall,0);
  assert.deepEqual(mixed.looseOnly,plain.looseOnly);
  assert.deepEqual(mixed.packOnly,plain.packOnly);
});

test('When ₹71 becomes ₹70, 1.2 kg for ₹67.40 leaves a 50 g shortfall',()=>{
  const result=solveLoose({...example,allowMix:true,budget:7000});
  assert.equal(result.withinBudget,false);
  assert.equal(result.shortfall,50);
  assert.deepEqual(result.affordable,{counts:[1,0],loose:200,looseCost:1240,cost:6740,quantity:1200});
});

test('Round the loose line once. Compare to the actual list and bill arithmetic',()=>{
  const loose={rate:6230,step:50};
  const p=solveLoose({...example,loose,allowMix:true}).best;
  assert.equal(p.loose,250);
  assert.equal(p.looseCost,1558);
  assert.equal(lineAmount(p.loose/1000,loose.rate),p.looseCost);
  assert.equal(lineAmount(.05,loose.rate)*5,1560);
  const plan=checkedList({sample:false,budget:example.budget,items:[
    {name:'Rice 1 kg',price:5500,qty:1,checked:false},
    {name:'Loose rice / kg',price:loose.rate,qty:p.loose/1000,checked:false}
  ]});
  assert.equal(totals(plan).total,p.cost);
  const expected=forBill(plan);
  const actual=structuredClone(expected);
  actual[1].qty=.3;
  const receipt=audit({items:actual,expected,total:7369});
  assert.equal(receipt.itemDelta,311);
  assert.equal(receipt.mathDelta,0);
});

test('Stock cap, no budget and minimums still give an honest partial quantity',()=>{
  const limited={...example,budget:null,allowMix:true,offers:[{size:1000,price:5500,limit:1}]};
  const short=solveLoose({...limited,loose:{rate:6200,step:50,stock:249}});
  assert.equal(short.best,null);
  assert.equal(short.shortfall,null);
  assert.equal(short.affordable.quantity,1200);
  const soldOut=solveLoose({...limited,loose:{rate:6200,step:50,stock:249,minimum:250}});
  assert.equal(soldOut.affordable.quantity,1000);
  assert.equal(soldOut.affordable.loose,0);
  const enough=solveLoose({...limited,loose:{rate:6200,step:50,stock:500,minimum:500}});
  assert.equal(enough.best.loose,500);
  assert.equal(enough.best.quantity,1500);
  assert.equal(enough.looseOnly,null);
  const nothing=solveLoose({...example,budget:0,allowMix:true});
  assert.equal(nothing.affordable.cost,0);
  assert.equal(nothing.affordable.quantity,0);
});

test('Invalid or ambiguous entries fail closed',()=>{
  for(const patch of [{unit:'ml'},{unit:'kg'},{unit:'pcs'},{offers:[]},
    {offers:Array(6).fill(example.offers[0])},{allowMix:'yes'},{allowMix:1},
    {allowMix:null},{need:0},{need:100001},{need:1.5},{budget:-1},
    {budget:NaN},{loose:null},{offers:[{price:1,size:-1}]}
  ])assert.throws(()=>solveLoose({...example,...patch}),RangeError);
  for(const bad of [{rate:.1},{rate:0},{step:0},{step:'1'},{step:1.2},
    {minimum:10},{minimum:260},{stock:-1},{stock:1.2},{stock:100001},
    {rate:1,step:1},{rate:100000001},{step:100001},{minimum:100100}
  ])assert.throws(()=>solveLoose({...example,loose:{...example.loose,...bad}}),RangeError);
  const index=packIndex(example);
  for(const n of [-1,1.25,1251,Infinity])assert.throws(()=>index.atLeast(n),RangeError);
  assert.throws(()=>index.atLeast(1,2),RangeError);
  assert.throws(()=>index.upToTarget(-1),RangeError);
});

// Independent exhaustive oracle uses integer arithmetic and all possible
// stock combinations for these small cases. Total cost ties prefer less
// excess, fewer bags, fewer loose grams and fewer later pack rows.
function brute(input){
  const {need,offers,loose,budget,allowMix}=input;
  const all=[];
  function visit(counts,grams,cost) {
    if(counts.length<offers.length){
      const o=offers[counts.length];
      const end=o.limit??Math.ceil(need/o.size)+1;
      for(let n=0;n<=end;n++)visit([...counts,n],grams+n*o.size,cost+n*o.price);
      return;
    }
    all.push({counts,quantity:grams,cost,loose:0,looseCost:0});
    if(!allowMix&&grams)return;
    for(let w=loose.minimum??loose.step;w<=loose.stock;w+=loose.step){
      const value=Number((BigInt(w)*BigInt(loose.rate)+500n)/1000n);
      all.push({counts,quantity:grams+w,cost:cost+value,loose:w,looseCost:value});
    }
  }
  visit([],0,0);
  const bags=p=>p.counts.reduce((c,n)=>c+n,Number(p.loose>0));
  function cmp(a,b) {
    const orders=[a.cost-b.cost,a.quantity-b.quantity,bags(a)-bags(b),a.loose-b.loose,
      ...a.counts.map((n,i)=>n-b.counts[i]).reverse()];
    return orders.find(d=>d!==0)??0;
  }
  const good=all.filter(p=>p.quantity>=need).sort(cmp);
  const [best=null,runnerUp=null]=good;
  const packOnly=good.find(p=>p.loose===0)??null;
  const looseOnly=good.find(p=>p.loose===p.quantity)??null;
  const withinBudget=!!best&&(budget==null||best.cost<=budget);
  const shortfall=best===null?null:withinBudget?0:best.cost-budget;
  const available=all.filter(p=>budget==null||p.cost<=budget);
  const affordable=withinBudget?null:available.sort((a,b)=>b.quantity-a.quantity||cmp(a,b))[0];
  return {best,runnerUp,packOnly,looseOnly,withinBudget,shortfall,affordable};
}

test('6,000 seeded comparisons to independent exhaustive stock enumeration',()=>{
  let seed=1370069;
  const random=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(n*seed/4294967296);};
  for(let i=0;i<6000;i++){
    const need=1+random(22),step=1+random(6);
    const input={
      need,unit:'g',allowMix:random(2)===1,
      budget:random(5)===0?null:random(65),
      offers:Array.from({length:1+random(3)},(_,j)=>({
        size:1+random(9),price:1+random(18),
        limit:j===0&&random(4)===0?null:random(5)
      })),
      loose:{rate:500+random(3600),step,stock:random(35),minimum:step*(1+random(3))}
    };
    assert.deepEqual(solveLoose(input),brute(input),JSON.stringify(input));
    const loose=solveLoose({...input,allowMix:true,loose:{...input.loose,stock:0}});
    const packed=solve(input);
    for(const key of ['best','runnerUp']){
      const x=loose[key];
      if(x){assert.equal(x.loose,0);assert.equal(x.looseCost,0);}
      assert.deepEqual(x&&{counts:x.counts,cost:x.cost,quantity:x.quantity},packed[key]);
    }
  }
});

test('At the input limits stock and price cannot grow the DP or break safe integer arithmetic',()=>{
  const req={unit:'g',need:100000,allowMix:true,budget:1,
    offers:Array.from({length:5},(_,i)=>({size:i+1,price:100000000,limit:1000000})),
    loose:{rate:100000000,step:1}};
  const big=solveLoose(req);
  assert.equal(big.best.cost,10000000000);
  assert.equal(big.best.loose,100000);
  assert.equal(big.affordable.quantity,0);
  const noLoose=solveLoose({...req,loose:{...req.loose,stock:0}});
  assert.equal(noLoose.best.cost,2000000000000);
  assert.ok(Number.isSafeInteger(noLoose.best.cost));
});
