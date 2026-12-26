import assert from 'node:assert/strict';
import {solveLoose} from '../public/lib/loose.js';
import {performance} from 'node:perf_hooks';

export function due(g,r) {
  const product=BigInt(g)*BigInt(r);
  const floor=product/1000n;
  return Number(floor + (product%1000n>=500n ? 1n : 0n));
}

export function reference({need,budget=null,offers,loose,allowMix=false},stats={examined:0}) {
  // Enumerate the product of independent pack-count dials. Each dial only
  // needs two settings at and above the first value meeting the target.
  // Any higher count has two strictly cheaper, still feasible alternatives.
  const dims=offers.map(o=>Math.min(o.limit??Infinity, Math.ceil(need/o.size)+1)+1);
  // Same for loose steps, with equal costs broken by smaller weight.
  const floor=loose.minimum??loose.step;
  const cap=Math.min(loose.stock??100_000, Math.max(floor,Math.ceil(need/loose.step)*loose.step)+loose.step);
  const options=[[0,0]];
  for(let w=floor;w<=cap;w+=loose.step)options.push([w,due(w,loose.rate)]);
  const count=dims.reduce((a,b)=>a*b,1);
  let first,second,packed,weighed,partial;
  // Compare rank vectors lexicographically. For partial baskets the first
  // component is negative weight, so more weight comes before lower price.
  const earlier=(x,y)=>{
    if(!y)return true;
    for(let k=0;k<x.rank.length;k++) {
      if(x.rank[k]!==y.rank[k]) return x.rank[k]<y.rank[k];
    }
    return false;
  };
  for(let mask=0;mask<count;mask++) {
    const counts=[];
    let id=mask,price=0,grams=0,boxes=0;
    for(let j=0;j<offers.length;j++) {
      const c=id%dims[j];
      counts.push(c);
      price+=c*offers[j].price;
      grams+=c*offers[j].size;
      boxes+=c;
      id=Math.trunc(id/dims[j]);
    }
    const tail=counts.toReversed();
    for(let l=0;l<options.length;l++) {
      if(!allowMix && boxes && l) break;
      const [weight,charge]=options[l];
      const cost=price+charge,quantity=grams+weight;
      const full=quantity>=need;
      stats.examined++;
      if(!full&&budget!==null&&cost>budget)continue;
      const choice={
        rank:[full?0:-quantity,cost,quantity,boxes+(weight>0),weight,...tail],
        result:{counts,cost,quantity,loose:weight,looseCost:charge}
      };
      if(!full) {
        if(earlier(choice,partial))partial=choice;
        continue;
      }
      if(!l&&earlier(choice,packed))packed=choice;
      if(!boxes&&earlier(choice,weighed))weighed=choice;
      if(earlier(choice,first)){second=first;first=choice;}
      else if(earlier(choice,second))second=choice;
    }
  }
  const best=first?.result??null;
  const withinBudget=!!best&&(budget===null||best.cost<=budget);
  return {
    best,
    runnerUp:second?.result??null,
    packOnly:packed?.result??null,
    looseOnly:weighed?.result??null,
    affordable:withinBudget?null:partial.result,
    withinBudget,
    shortfall:best===null?null:withinBudget?0:best.cost-budget
  };
}

export function generate(seed) {
  // Park-Miller. Use the high part of each sample, not low-bit parity.
  let state=seed;
  const choose=n=>Math.floor((state=state*16807%2147483647)/2147483647*n);
  const pick=arr=>arr[choose(arr.length)];
  return {choose,pick};
}

if (process.argv[1].endsWith('oracle.mjs')) {
  const begin=performance.now();
  const seed=2612260930%2147483647;
  const {choose,pick}=generate(seed);
  const stats={seed,checked:0,examined:0,partial:0,empty:0,soldOut:0,zeroBudget:0,fullMix:0,exactTie:0,unlimited:0,rows5:0,high:0};
  function compare(input){
    const expected=reference(input,stats);
    const actual=solveLoose(input);
    assert.deepEqual(actual,expected,JSON.stringify({input,actual,expected}));
    stats.checked++;
    if(expected.affordable)stats.partial++;
    if(expected.affordable?.quantity===0)stats.empty++;
    if(!expected.best)stats.soldOut++;
    if(input.budget===0)stats.zeroBudget++;
    if(expected.best?.loose&&expected.best.counts.some(Boolean))stats.fullMix++;
    if(expected.runnerUp&&expected.runnerUp.cost===expected.best.cost)stats.exactTie++;
    if(input.offers.some(o=>o.limit==null)||input.loose.stock==null)stats.unlimited++;
    if(input.offers.length===5)stats.rows5++;
    if(input.need>=99000)stats.high++;
  }
  // Pure price ties make pack order, number of bags, excess and weighing
  // preferences visible. Test disabled and enabled mix at every amount.
  for(let need=1;need<=27;need++)for(const allowMix of [false,true])
    for(const budget of [0,need-1,need,null])for(const stock of [0,5,19,27,null])
      for(const limit of [0,1,2,5,9,12,20]) {
        const offers=[{size:2,price:2,limit},{size:2,price:2,limit:2},
          {size:4,price:4,limit:2},{size:5,price:5,limit:1},{size:1,price:1,limit:1}];
        compare({unit:'g',need,budget,allowMix,offers,loose:{rate:1000,step:2,stock}});
      }
  // Variably sized shops. Include awkward remainders and half-paise boundaries.
  for(let trial=0;trial<20000;trial++) {
    const scale=pick([1,5,25,100,125,200]);
    const step=(1+choose(8))*scale;
    const minimum=(1+choose(3))*step;
    const rate=Math.max(Math.ceil(500/minimum),pick([1,499,500,501,750,1000,1045,1250,2350,5521,6200,6230,6250,7801,100000000]));
    const need=(1+choose(45))*scale;
    const offers=Array.from({length:1+choose(5)},(_,i)=>{
      const size=(1+choose(14))*scale;
      const price=Math.max(1,due(size,rate)+pick([0,0,0,-1,1,choose(15)-7]));
      const limit=i===0?pick([0,1,2,3,4,6,9,10,15,null,1_000_000]):choose(4);
      return {size,price:Math.min(price,100000000),limit};
    });
    const stock=pick([null,0,minimum-1,minimum,minimum+step-1,choose(50)*scale]);
    const loose={rate,step,minimum,stock};
    const budget=pick([0,null,null,Math.min(100000000,Math.max(0,due(need,rate)+choose(23)-11)),choose(9001)]);
    compare({unit:'g',offers,need,loose,budget,allowMix:choose(2)>0});
  }
  // Large amounts, but relatively few unique stock combinations. Compare the
  // actual 100 kg ceiling even when a full loose weight would need 100.001 kg.
  for(const need of [99999,100000])for(const step of [1000,3003,10000,25001,99999,100000])
    for(const allowMix of [true,false])for(const budget of [null,100000000,10000])
      for(const stock of [null,99999,100000]) {
        const offers=[{size:29500,price:35000,limit:3},{size:20500,price:20000,limit:1},
          {size:51000,price:66667,limit:2}];
        compare({unit:'g',offers,need,budget,allowMix,loose:{rate:1250,step,stock}});
      }
  compare({unit:'g',offers:[{size:1,price:100000000,limit:1000000}],need:100000,budget:100000000,allowMix:true,loose:{rate:100000000,step:1,stock:0}});
  compare({unit:'g',offers:[{size:100000,price:100000000,limit:0}],need:100000,budget:99999999,allowMix:true,loose:{rate:1000000,step:1}});
  const seconds=(performance.now()-begin)/1000;
  console.log('PASS independent basket oracle',JSON.stringify({...stats,seconds:Number(seconds.toFixed(3))}));
}
