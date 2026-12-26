import test from 'node:test';
import assert from 'node:assert/strict';
import { packText, guardMeasures } from '../src/pack-text.js';
import { normalizeMoney } from '../src/sarvam.js';
import { cases } from './language-bench/bench.mjs';

const draft = {
  unit:'g', name:'గోధుమ పిండి', need:7000, budget:40000, caution:false,
  offers:[{size:1000,price:11900},{size:10000,price:50150},{size:5000,price:27800}]
};
const input = cases.find(c => c.lang === 'te').text;
test('The Telugu pilot missed the 2 kg offer. Preserve every price and require human correction.', () => {
  const evidence=packText(normalizeMoney(input));
  assert.match(evidence.text,/2 kg/);
  assert.deepEqual(evidence.measures.map(m=>m.n),[7000,2000,10000,5000]);
  const checked=guardMeasures(draft,evidence);
  assert.equal(checked.offers[0].size,null);
  assert.deepEqual(checked.checkSizes,{rows:[0],target:false});
  assert.deepEqual(checked.offers.map(o=>o.price),[11900,50150,27800]);
  assert.equal(draft.offers[0].size,1000);
  const fixed=structuredClone(draft);fixed.offers[0].size=2000;
  assert.equal(guardMeasures(fixed,evidence),fixed);
});

test('Keep decimals, distinguish quantities from prices and validate a missing target too', () => {
  const result=packText('१.५ लीटर दूध, ५०० मिली ₹३४, १ लीटर ₹८०');
  assert.deepEqual(result.measures,[{unit:'ml',n:1500},{unit:'ml',n:500},{unit:'ml',n:1000}]);
  const o=guardMeasures({unit:'ml',need:150,offers:[{size:500},{size:1000}]},result);
  assert.equal(o.need,null);assert.equal(o.checkSizes.target,true);
  assert.deepEqual(o.checkSizes.rows,[]);
  assert.equal(packText('7 kg, 3 lemons and ₹12.50').text,'7 kg, 3 lemons and ₹12.50');
});

test('Skip incomplete evidence, mixed dimensions, missing amounts or multipacks', () => {
  for(const text of ['2 kg, 10 kg, 5 kg','2 kg, 10 kg, 5 kg, 7 L',
    '7 kg, 2 × 500 g, 5 kg, 10 kg', '7 kg, 2 x 500 g, 5 kg, 10 kg',
    '7 kg, 2 packs of 500 g, 5 kg, 10 kg', 'need seven kilos']) {
    assert.equal(guardMeasures(draft,packText(text)),draft,text);
  }
});

test('Normalize only recognized units and whole base measurements', () => {
  assert.deepEqual(packText('0.5 g, 1234 kg, 2.5 pcs, 2 crates, 14 kgs').measures,[{unit:'g',n:14000}]);
  assert.equal(packText('1 L water, 5 apples').text,'1 L water, 5 apples');
  assert.deepEqual(packText('৫ কেজি, ২ গ্রাম').measures.map(m=>m.n),[5000,2]);
});
