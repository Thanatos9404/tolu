import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve } from '../public/lib/optimizer.js';
import { audit, parseMoney } from '../public/lib/audit.js';

// Fixed public listing examples read 26 December 2026 IST. Sources and scope
// are in docs/field-examples.md. Only prices and pack sizes came from a shop.
// Quantities use grams, millilitres or pieces, and prices are in paise.
const atta = [
  { size: 1000, price: 5400 }, { size: 5000, price: 24000 }, { size: 10000, price: 44400 }
];
const cartons = [
  { size: 200, price: 1500 }, { size: 500, price: 3400 }, { size: 1000, price: 8000 }
];
const freshMilk = [{ size: 500, price: 3100 }, { size: 1000, price: 6100 }];
const eggs = [{ size: 6, price: 7896 }, { size: 10, price: 12182 }];

test('7 kg of atta costs ₹30 less in a mix than in seven 1 kg bags', () => {
  const result = solve({ need: 7000, budget: 35000, offers: atta });
  assert.equal(result.withinBudget, true);
  assert.deepEqual(result.best, { counts: [2, 1, 0], quantity: 7000, cost: 34800 });
  assert.deepEqual(result.runnerUp, { counts: [7, 0, 0], quantity: 7000, cost: 37800 });
  assert.equal(result.singles[0].cost - result.best.cost, 3000);
});

test('at 9 kg the 10 kg bag costs ₹12 less than the cheapest exact mix', () => {
  const result = solve({ need: 9000, budget: 45000, offers: atta });
  assert.deepEqual(result.best, { counts: [0, 0, 1], quantity: 10000, cost: 44400 });
  assert.deepEqual(result.runnerUp, { counts: [4, 1, 0], quantity: 9000, cost: 45600 });
  assert.equal(result.runnerUp.cost - result.best.cost, 1200);
});

test('the lower cost way to buy a litre depends on which milk is on the shelf', () => {
  const a = solve({ need: 1000, budget: 7000, offers: cartons });
  assert.deepEqual(a.best, { counts: [0, 2, 0], quantity: 1000, cost: 6800 });
  assert.equal(a.singles[2].cost - a.best.cost, 1200);
  const b = solve({ need: 1000, budget: 6100, offers: freshMilk });
  assert.deepEqual(b.best, { counts: [0, 1], quantity: 1000, cost: 6100 });
  assert.equal(b.singles[0].cost - b.best.cost, 100);
});

test('with one 500 ml carton left, ₹70 buys 900 ml and a full litre needs ₹5 more', () => {
  const offers = [cartons[0], { ...cartons[1], limit: 1 }, cartons[2]];
  const result = solve({ need: 1000, budget: 7000, offers });
  assert.equal(result.withinBudget, false);
  assert.equal(result.shortfall, 500);
  assert.deepEqual(result.best, { counts: [5, 0, 0], quantity: 1000, cost: 7500 });
  assert.deepEqual(result.affordable, { counts: [2, 1, 0], quantity: 900, cost: 6400 });
  assert.equal(result.singles[1], null);
});

test('16 eggs cross the budget boundary at exactly ₹200.78', () => {
  const buy = budget => solve({ need: 16, budget, offers: eggs });
  const tight = buy(parseMoney('₹२००'));
  assert.equal(tight.shortfall, 78);
  assert.deepEqual(tight.affordable, { counts: [2, 0], quantity: 12, cost: 15792 });
  assert.equal(buy(20077).withinBudget, false);
  const exact = buy(parseMoney('₹২০০.৭৮'));
  assert.equal(exact.withinBudget, true);
  assert.deepEqual(exact.best, { counts: [1, 1], quantity: 16, cost: 20078 });
});

test('a second six-pack on a simulated receipt adds ₹78.96 even when its total balances', () => {
  const { best } = solve({ need: 16, budget: 20100, offers: eggs });
  const expected = eggs.map(({ size, price }, i) =>
    ({ name: 'Eggs ' + size + ' pcs', qty: best.counts[i], price }));
  const items = [
    { name: 'Eggs 10 pcs', qty: 1, price: parseMoney('₹121.82') },
    { name: 'Eggs 6 pcs', qty: 1, price: parseMoney('₹78.96') },
    { name: 'Eggs ६pcs', qty: 1, price: parseMoney('₹७८.९६') }
  ];
  const check = audit({ items, expected, total: parseMoney('₹279.74') });
  assert.equal(check.expected, best.cost);
  assert.equal(check.mathDelta, 0);
  assert.equal(check.planDelta, 7896);
  assert.deepEqual(check.repeats, [{ name: 'Eggs 6 pcs', lines: [1, 2] }]);
  assert.equal(check.differences.length, 1);
  const [difference] = check.differences;
  assert.equal(difference.kind, 'extra');
  assert.equal(difference.quantity - difference.plannedQty, 1);
  assert.equal(difference.delta, 7896);
});
