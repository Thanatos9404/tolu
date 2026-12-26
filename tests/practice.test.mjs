import test from 'node:test';
import assert from 'node:assert/strict';
import { rounds, shelf, example, totalsForPick } from '../public/lib/practice.js';
import { solve } from '../public/lib/optimizer.js';

const fixtures = [
  ['atta', [1,1,0], 7000, 39700, 0],
  ['tight', [3,0,0], 6000, 35700, 700],
  ['milk', [2,0], 1000, 6800, 0],
  ['last', [1,0], 500, 3400, 1100]
];
for (const [key, counts, quantity, cost, shortfall] of fixtures) {
  test('Practice shelf · ' + key + ' matches the private test and browser calculator', () => {
    const input = shelf(key), draft = example(key);
    const result = solve(input);
    const plan = result.withinBudget ? result.best : result.affordable;
    assert.deepEqual(plan, {counts, quantity, cost});
    assert.deepEqual(totalsForPick(input, counts), {cost,quantity});
    assert.equal(result.shortfall, shortfall);
    assert.equal(Number(draft.budget)*100, input.budget);
    assert.equal(Number(draft.need)*1000, input.need);
    assert.deepEqual(draft.offers.map(o=>({
      size:Number(o.size)*(o.unit==='ml'?1:1000),price:Number(o.price)*100,
      ...(o.limit ? {limit:Number(o.limit)}:{})
    })),input.offers);
    assert.equal(draft.limited, input.type === 'milk');
  });
}
test('Only the four public rounds are accepted', () => {
  assert.deepEqual(rounds,fixtures.map(x=>x[0]));
  for(const key of [null,undefined,'','constructor','anything','0','atta?price=0']){
    assert.equal(example(key),null);
  }
  assert.throws(()=>totalsForPick(shelf('last'),[2,0]));
  assert.throws(()=>totalsForPick(shelf('milk'),[0,2]));
  assert.throws(()=>totalsForPick(shelf('atta'),[-1,1,0]));
  assert.throws(()=>totalsForPick(shelf('atta'),[1,1]));
  assert.throws(()=>totalsForPick(shelf('atta'),[1,1,0.1]));
});
