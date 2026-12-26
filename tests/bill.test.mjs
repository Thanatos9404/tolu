import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, parseMoney, parseQuantity, lineAmount, billLimits, BillError, matchChoices } from '../public/lib/audit.js';
import { dictionaries } from '../public/bill/words.js';
import { languages } from '../public/lib/language.js';

test('all 11 app languages include every Bill Check label and error message', () => {
  for (const code of Object.keys(languages)) {
    for (const key of Object.keys(dictionaries.en)) {
      assert.ok(dictionaries[code]?.[key]?.trim(), code + ' missing ' + key);
    }
  }
});

const pack = (name, qty, price) => ({ name, qty, price });
const expected = [pack('Atta 5 kg', 1, 27800), pack('Atta 2 kg', 1, 11900)];

test('Never suggest equal digits with conflicting units, even at the same price', () => {
  const plans = [pack('Milk 500 ml', 1, 3100)];
  for (const label of ['Sugar 500g', 'Sugar 500 grams', 'चीनी ५०० ग्राम', 'চিনি ৫০০ গ্রাম', '500 L']) {
    const choices = matchChoices(pack(label, 1, 3100), plans);
    assert.equal(choices.suggested, null, label);
    assert.deepEqual(choices.choices, ['Milk 500 ml']);
  }
  assert.equal(matchChoices(pack('दूध ५०० मिली', 1, 3100), plans).suggested, plans[0].name);
  assert.equal(matchChoices(pack('Milk 500 g', 1, 100), [pack('Milk 500 kg',1,100)]).suggested, null);
});
const items = [expected[0], pack('Atta 2 kg', 2, 11900)];
const fails = (action, code, field) => assert.throws(action, error =>
  error instanceof BillError && error.code === code && error.field === field);

test('a correct bill may still include a second 2 kg pack', () => {
  const original = structuredClone(items);
  const result = audit({ items, total: 51600, expected });
  assert.deepEqual(items, original);
  assert.equal(result.calculated, 51600);
  assert.equal(result.mathDelta, 0);
  assert.equal(result.expected, 39700);
  assert.equal(result.planDelta, 11900);
  assert.equal(result.itemDelta, 11900);
  assert.deepEqual(result.differences, [{
    name: 'Atta 2 kg', kind: 'extra', quantity: 2, plannedQty: 1,
    amount: 23800, plannedAmount: 11900, delta: 11900, billedLines: [1], plannedLines: [1]
  }]);
});

test('item differences, fees, discounts and an unexplained difference are independent', () => {
  const r = audit({ items, total: 50000, fees: 1000, discount: 1500, expected });
  assert.equal(r.calculated, 51100);
  assert.equal(r.mathDelta, -1100);
  assert.equal(r.itemDelta, 11900);
  assert.equal(r.planDelta, 10300);
  assert.equal(r.itemDelta + r.fees - r.discount + r.mathDelta, r.planDelta);
  assert.equal(audit({ items, total: 51601 }).mathDelta, 1);
});

test('quantity, unit price, unplanned and missing products can offset one another', () => {
  const r = audit({
    items: [pack('Tea 250 g', 1, 9300), pack('Salt', 1, 2000), pack('Milk', 1, 6000)],
    expected: [pack('tea 250g', 1, 8300), pack('Milk', 2, 3000), pack('Tea 50g', 1, 3000)],
    total: 17300
  });
  assert.equal(r.planDelta, 0);
  assert.deepEqual(r.differences.map(d => d.kind), ['price', 'unplanned', 'fewer', 'missing']);
  assert.equal(r.differences[1].delta, 2000);
  assert.equal(r.differences[3].delta, -3000);
  assert.equal(r.differences[0].delta, 1000);
});

test('equal spend and equal quantities can hide two different selling prices', () => {
  const expected=[pack('Milk 500 ml',2,3100)];
  const items=[pack('Milk 500ml',1,2500),pack('Milk 500 ml',1,3700)];
  const r=audit({items,expected,total:6200});
  assert.equal(r.mathDelta,0);
  assert.equal(r.itemDelta,0);
  assert.equal(r.planDelta,0);
  assert.equal(r.differences.length,1);
  const d=r.differences[0];
  assert.equal(d.kind,'rates');
  assert.equal(d.delta,0);
  assert.deepEqual(d.billedRates,[{qty:1,price:2500},{qty:1,price:3700}]);
  assert.deepEqual(d.plannedRates,[{qty:2,price:3100}]);
  assert.deepEqual(d.billedLines,[0,1]);
  assert.deepEqual(r.repeats[0].lines,[0,1]);
  assert.deepEqual(audit({items,expected:items.slice().reverse()}).differences,[]);
  assert.equal(audit({items,expected:[pack('Milk 500 ml',2,3000)]}).differences[0].kind,'price');
});

test('same distinct prices can be distributed across different numbers of packets',()=>{
  const lot=qty=>qty.map((n,i)=>pack('Tea',n,1000+100*i));
  const a=lot([1,3,1]), b=lot([2,1,2]);
  const r=audit({items:a,expected:b});
  assert.equal(r.itemDelta,0);
  assert.equal(r.differences[0].kind,'rates');
  assert.equal(r.differences[0].billedRates[1].qty,3);
});

test('line rounding does not become a claim that the unit price changed',()=>{
  const items=[pack('Onions',0.5,101),pack('Onions',0.5,101)];
  const expected=[pack('Onions',1,101)];
  const r=audit({items,expected,total:102});
  assert.equal(r.itemDelta,1);
  assert.equal(r.mathDelta,0);
  assert.equal(r.differences[0].kind,'rounding');
  assert.equal(audit({items:[pack('Salt',0.001,201)],expected:[pack('Salt',0.001,199)]}).differences[0].kind,'rates');
  assert.deepEqual(audit({items,expected:[]}).differences,[]);
});

test('confirmed translated names use the same unit-price check',()=>{
  const expected=[pack('Milk',2,3100)];
  const items=[{...pack('दूध',1,2900),match:'Milk'},{...pack('दूध',1,3300),match:'Milk'}];
  const r=audit({items,expected,total:6200});
  assert.equal(r.differences[0].kind,'rates');
  assert.equal(r.links.length,2);
  assert.deepEqual(r.differences[0].billedRates,[{qty:1,price:2900},{qty:1,price:3300}]);
});

test('combine repeated labels without concealing repeated rows', () => {
  const r = audit({
    items: [pack('ATTA २ kg', 1, 11900), pack('Atta   2kg ', 1, 11900)],
    expected: [pack('atta 2 kg', 2, 11900)]
  });
  assert.deepEqual(r.differences, []);
  assert.deepEqual(r.repeats, [{ name: 'ATTA २ kg', lines: [0, 1] }]);
  assert.equal(r.expected, 23800);
  assert.equal(r.planDelta, null);
  assert.equal(r.mathDelta, null);
});

test('different scripts require confirmation and preserve receipt labels', () => {
  const plans = [pack('आटा 5 kg', 1, 27800), pack('आटा 2 kg', 1, 11900)];
  const before = audit({ items, expected: plans, total: 51600 });
  assert.deepEqual(before.differences.map(d => d.kind), ['unplanned', 'unplanned', 'missing', 'missing']);
  assert.deepEqual(before.links, []);
  const choices = items.map(item => matchChoices(item, plans));
  assert.equal(choices[0].suggested, plans[0].name);
  assert.equal(choices[1].suggested, plans[1].name);
  const confirmed = items.map((row, i) => ({ ...row, match: choices[i].suggested }));
  const after = audit({ items: confirmed, expected: plans, total: 51600 });
  assert.equal(after.mathDelta, before.mathDelta);
  assert.equal(after.planDelta, before.planDelta);
  assert.equal(after.differences.length, 1);
  assert.equal(after.differences[0].kind, 'extra');
  assert.equal(after.differences[0].delta, 11900);
  assert.deepEqual(after.links[1], { index: 1, printed: 'Atta 2 kg', planned: 'आटा 2 kg' });
  assert.equal(confirmed[1].name, 'Atta 2 kg');
  assert.deepEqual(audit({ items: confirmed, expected }).links, []);
});

test('conflicting sizes and ambiguous prices get no one-tap suggestion', () => {
  const list = [pack('Flour 2 kg', 1, 11900), pack('Bajra 2 kg', 1, 11900)];
  assert.equal(matchChoices(pack('आटा 5 kg', 1, 11900), [list[0]]).suggested, null);
  assert.equal(matchChoices(pack('आटा 2 kg', 1, 11900), list).suggested, null);
  assert.equal(matchChoices(pack('आटा', 1, 11900), list).suggested, null);
  assert.equal(matchChoices(pack('आटा २ किलो', 1, 12100), expected).suggested, 'Atta 2 kg');
});

test('no assumed plan, missing total, zero price, full discount and no label are distinct', () => {
  const sample = [pack('', 1, 900), pack('', 2, 0)];
  const r = audit({ items: sample, discount: 900, total: 0 });
  assert.equal(r.expected, null);
  assert.equal(r.mathDelta, 0);
  assert.equal(r.planDelta, null);
  assert.equal(r.itemDelta, null);
  assert.deepEqual(r.repeats, []);
  assert.equal(audit({ items: sample, discount: 900 }).mathDelta, null);
  fails(() => audit({ items: sample, expected }), 'name', 'items.0.name');
  assert.equal(audit({ items, expected: [pack('Gift', 1, 0)] }).expected, 0);
});

test('loose goods round once per line, including exact half-paise ties', () => {
  assert.equal(lineAmount(1.005, 100), 101);
  assert.equal(lineAmount(0.333, 5000), 1665);
  assert.equal(lineAmount(0.499, 1), 0);
  assert.equal(lineAmount(1.015, 100), 102);
  const r = audit({ items: [pack('Olive', 0.2, 4200), pack('Olive', 0.1, 4200)],
    expected: [pack('Olive', 0.3, 4200)] });
  assert.deepEqual(r.differences, []);
});

test('parse typed prices and quantities without floating-point coercion', () => {
  for (const [text, expected] of [
    ['₹1,23,456.78', 12345678], ['12,34,567', 123456700], ['1,234,567.89', 123456789],
    ['  ₹ ०१.५० ', 150], ['४६', 4600], ['৭.৫', 750], ['੩', 300], ['૮', 800], ['୭', 700],
    ['௬', 600], ['೬', 600], ['൬', 600], ['౬', 600], ['.25', 25], ['Rs. 1.2', 120],
    ['₹꯳꯹꯷', 39700], ['₹᱓᱙᱗', 39700], ['₹۱٬۲۳۴٫۵۶', 123456],
    ['0', 0], ['99,99,999.99', billLimits.paise], ['1.', 100], [null, null], ['', null]
  ]) assert.equal(parseMoney(text), expected, text);
  assert.equal(parseQuantity('0.125'), 0.125);
  assert.equal(parseQuantity('1,00,000'), 100000);
  assert.equal(parseQuantity('  '), null);
  for (const s of ['.', ' ₹ ', '12,50', '1 000', '1.2.3', '1.025', '10000000', '1e2', '0x11', 'NaN', '+5', '-2', '5kg']) {
    fails(() => parseMoney(s, 'x'), 'money', 'x');
  }
  for (const s of ['0', '1.0001', 'NaN', '-5', '100001', '₹1']) fails(() => parseQuantity(s), 'quantity', 'qty');
});

test('reject malformed or out-of-bounds receipts before comparing', () => {
  fails(() => audit({ items: [] }), 'empty', 'items');
  fails(() => audit({ items: new Array(billLimits.rows + 1) }), 'rows', 'items');
  fails(() => audit({ items, total: 100.2 }), 'money', 'total');
  fails(() => audit({ items, fees: -1 }), 'money', 'fees');
  fails(() => audit({ items, discount: 51601 }), 'negative', 'discount');
  fails(() => audit({ items: [pack('Test', 100000, 999999999)] }), 'large', 'items.0.price');
  fails(() => audit({ items: [pack('Test', 1, 999999999), pack('Salt', 1, 1)] }), 'large', 'items.1.price');
  fails(() => audit({ items: [pack('Test', 1, 999999999)], fees: 1 }), 'large', 'fees');
  fails(() => audit({ items: [pack('a'.repeat(81), 1, 99)] }), 'name', 'items.0.name');
  fails(() => audit({ items: [pack('Test', 0.0012, 500)] }), 'quantity', 'items.0.qty');
  fails(() => audit({ items: [pack('Test', undefined, null)] }), 'quantity', 'items.0.qty');
  fails(() => audit({ items, expected: [null] }), 'name', 'expected.0.name');
  fails(() => audit({ items, expected: [pack('Test', 1, '999')] }), 'money', 'expected.0.price');
});

test('5,000 seeded loose-good subtotals agree with exact integer arithmetic', () => {
  let seed = 5;
  function random(max) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % max;
  }
  for (let i = 0; i < 5000; i++) {
    const units = 1 + random(200000), price = random(100000);
    const exact = (BigInt(units) * BigInt(price) + 500n) / 1000n;
    assert.equal(lineAmount(units / 1000, price), Number(exact));
  }
});

