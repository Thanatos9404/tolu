// Fixed synthetic baskets. No audio or external services are used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readout, offlineNotice } from '../public/lib/readout.js';
import { sentence } from '../src/speech.js';
import { ServiceError, locales } from '../src/sarvam.js';

const flour = {
  kind: 'packs', lang: 'en', unit: 'g', need: 7000, budget: 39000,
  rows: [{count: 3, size: 2000}], total: 35700, fullTotal: 39700
};
const milk = {
  kind: 'packs', lang: 'en', unit: 'ml', need: 1000, budget: 6900,
  rows: [{count: 1, size: 500}], total: 3400, fullTotal: 8000
};
const bill = {
  kind: 'bill', lang: 'en', total: 51600, calculated: 51600, expected: 39700,
  quantityChange: {line: 2, planned: 1, billed: 2}
};
test('two offsetting prices are audible in all eleven languages, without the product name',()=>{
  const sample={kind:'bill',lang:'en',total:49300,expected:49300,calculated:49300,splitPrices:{planned:3100,low:2500,high:3700}};
  assert.match(readout(sample),/31 rupees each.*25 rupees and 37 rupees/);
  sameValues(sample);
  sameValues({...sample,total:999999999,expected:999999999,calculated:999999999,splitPrices:{planned:44444444,low:11111111,high:77777777}});
  for (const splitPrices of [{planned:1,low:1,high:1},{planned:31,low:25,high:39},{planned:'private',low:20,high:42},{planned:40000,low:35000,high:45000}]) {
    assert.throws(()=>sentence({...sample,splitPrices}),ServiceError);
  }
  assert.throws(()=>readout({...sample,calculated:55555}),RangeError);
  assert.throws(()=>readout({...sample,quantityChange:bill.quantityChange}),RangeError);
});

const numbers = text => text.match(/\d+(?:\.\d+)?/g)?.sort() ?? [];
function sameValues(data) {
  const english = readout(data);
  const expected = numbers(english);
  const outputs = new Set();
  for (const lang of locales) {
    const sample = {...data, lang};
    const value = readout(sample);
    assert.equal(sentence(sample), value);
    assert.equal(value.length <= 340, true);
    assert.doesNotMatch(value, /\$\d|undefined|null|NaN|Infinity/);
    assert.deepEqual(numbers(value), expected, value);
    if (lang !== 'en') assert.doesNotMatch(value, /[a-z]/i);
    assert.ok(offlineNotice(lang).length > 10);
    outputs.add(value);
  }
  assert.equal(outputs.size, locales.length);
}

test('A partial basket says the quantity missing, unspent money and full-basket budget gap', () => {
  assert.equal(readout(flour),'3 packs of 2 kilos. 6 kilos in all. 1 kilo short. Total 357 rupees. 33 rupees left. The full quantity costs 397 rupees, 7 rupees over budget.');
  assert.match(readout(milk), /500 millilitres short.*34 rupees.*35 rupees left.*80 rupees, 11 rupees over budget/);
  for (const data of [flour,milk]) sameValues(data);
});

test('Quantity surplus, low budget, no budget, zero balance and paise are distinct', () => {
  const surplus = {...milk, need: 400, budget: 3350, fullTotal: undefined};
  assert.match(readout(surplus), /100 millilitres extra.*50 paise over budget/);
  const paisa = {...surplus,budget:3401};
  assert.match(readout(paisa), /1 paisa left/);
  const noBudget = {...flour, budget: null, fullTotal: undefined};
  assert.match(readout(noBudget), /1 kilo short/);
  assert.doesNotMatch(readout(noBudget), /left|over budget|more for/);
  const zero = {...flour, need: 6000, budget: 35700, fullTotal: undefined};
  assert.match(readout(zero), /0 rupees left/);
  const individual = {...zero, unit: 'pcs', need: 4, rows: [{size: 2, count: 2}], total: 5029};
  assert.match(readout(individual), /4 pieces in all.*50\.29 rupees.*306\.71/);
  for (const data of [surplus,noBudget,zero,individual,paisa]) sameValues(data);
});

test('Bill arithmetic, plan discrepancy and a single changed quantity stay separate', () => {
  assert.equal(readout(bill),'Bill 516 rupees. The bill adds up. Planned 397 rupees. 119 rupees more than planned. Row 2. You planned 1, the bill lists 2.');
  const unusual = {...bill, total: 51700, expected: 60000, quantityChange: undefined};
  assert.match(readout(unusual), /1 rupee above the calculation.*83 rupees less than planned/);
  const under = {...bill, total: 49000, expected: 49000, quantityChange: undefined};
  assert.match(readout(under), /26 rupees below the calculation.*total matches your plan/);
  const unprinted = {kind: 'bill', lang: 'en', total: null, calculated: 39700, expected: null};
  assert.equal(readout(unprinted),'Calculated total 397 rupees.');
  const legacy = {kind: 'bill', lang: 'en', total: 50050, calculated: 50050};
  assert.match(readout(legacy), /500\.50/);
  for(const data of [bill,unusual,under,unprinted,legacy]) sameValues(data);
});

test('Older clients without a target do not imply a quantity shortfall', () => {
  const {need,fullTotal,...legacy} = flour;
  assert.doesNotMatch(sentence(legacy),/short|extra|more for/);
  sameValues(legacy);
});

test('No free text, out-of-bounds numbers, contradictory full-price gaps or fabricated line indices', () => {
  const dirty = {...flour, item:'secretitem', text:'another', rows:[{...flour.rows[0],name:'arbitrary'}]};
  assert.equal(sentence(dirty), sentence(flour));
  for (const data of [
    null, {}, {...flour,lang:'invalid'}, {...flour,unit:'invalid'}, {...flour,rows:[]},
    {...flour,rows:Array(7).fill(flour.rows[0])}, {...flour,rows:[null]},
    {...flour,rows:[{size:100000,count:100000}]}, {...flour,rows:[{size:2000,count:0}]},
    {...flour,need:'7000'}, {...flour,need:7000.2}, {...flour,need:100001}, {...flour,need:null},
    {...flour,fullTotal:'39700'}, {...flour,fullTotal:39000}, {...flour,fullTotal:1e9},
    {...flour,budget:null}, {...flour,total:40000}, {...flour,need:6000},
    {...bill,calculated:NaN}, {...bill,total:Infinity}, {...bill,expected:-3},
    {...bill,quantityChange:{line:101,planned:1,billed:2}}, {...bill,quantityChange:{line:1,planned:'1',billed:2}},
    {...bill,quantityChange:{line:1,planned:1,billed:1}}, {...bill,total:null}, {...bill,expected:null}
  ]) {
    assert.throws(()=>sentence(data),ServiceError);
  }
});

test('Every readout stays within the fixed speech allowance even for six large rows', () => {
  for(const lang of locales){
    for(const unit of ['g','ml','pcs']){
      const many = {...flour,lang,unit,need:100000,rows:Array.from({length:6},(_,i)=>({size:15212+i,count:1})),total:12345678,budget:98765432,fullTotal:999999999};
      const s=sentence(many);
      assert.ok(s.length<=340);
      for(const row of many.rows)assert.ok(s.includes(String(row.size)),s);
      for(const n of ['8713','123456.78','864197.54','9999999.99','9012345.67'])assert.ok(s.includes(n),s);
      const maxBill=sentence({...bill,lang,expected:999999999,total:123456789,calculated:123456789,quantityChange:{line:100,billed:99998,planned:99999}});
      assert.ok(maxBill.length<=340);
    }
  }
});
