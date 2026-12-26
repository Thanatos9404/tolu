import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedBasket,sample} from '../examples/basket.mjs';

test('CLI computes expected receipt quantities from the actual shelf order',()=>{
  const {best,expected}=plannedBasket({...sample,name:'आटा',offers:sample.offers.toReversed()});
  assert.deepEqual(best.counts,[0,1,1]);
  assert.equal(best.cost,39700);
  assert.deepEqual(expected,[{name:'Atta 5 kg',qty:1,price:27800},{name:'Atta 2 kg',qty:1,price:11900}]);
});
test('CLI stops before reading a bill for an uncertain or changed shelf',()=>{
  for(const override of [{conditions:true},{mixed:true},{unchecked:true}])assert.throws(()=>plannedBasket(sample,override),/Review/);
  for (const delta of [
    {budget:39000},{need:6000},{unit:'ml'},{checkSizes:{target:true}},
    {offers:[{size:1000,price:11900},...sample.offers.slice(1)]},
    {offers:sample.offers.map(o=>({...o,price:o.price+1}))},
    {offers:sample.offers.map(o=>({...o,limit:1}))}
  ])assert.throws(()=>plannedBasket({...sample,...delta}),/Review|differs/);
});
