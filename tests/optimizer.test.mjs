import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { solve } from '../public/lib/optimizer.js';

function order(a, b) {
  const sum = (x) => x.counts.reduce((total, n) => total + n, 0);
  const main = a.cost - b.cost || a.quantity - b.quantity || sum(a) - sum(b);
  if (main) return main;
  for (let i = a.counts.length - 1; i >= 0; i--) {
    if (a.counts[i] !== b.counts[i]) return a.counts[i] - b.counts[i];
  }
  return 0;
}

// Independent oracle. Generate every count vector, compute totals directly,
// then sort feasible vectors. Unbounded test packs stop at need+1 copies
// because even the smallest possible pack contains at least one unit.
function enumerate({ need, budget, offers }) {
  const rows = [];
  function visit(counts, quantity, cost) {
    const o = offers[counts.length];
    if (!o) {
      rows.push({ counts, quantity, cost });
      return;
    }
    for (let i = 0; i <= (o.limit ?? need + 1); i++) {
      visit([...counts, i], quantity + i * o.size, cost + i * o.price);
    }
  }
  visit([], 0, 0);
  const valid = rows.filter(p => p.quantity >= need).sort(order);
  const best = valid[0] ?? null;
  const withinBudget = best !== null && (budget == null || best.cost <= budget);
  const cheaper = budget == null || withinBudget ? [] : rows.filter(p => p.cost <= budget);
  cheaper.sort((a, b) => b.quantity - a.quantity || order(a, b));
  return {
    best,
    runnerUp: valid[1] ?? null,
    singles: offers.map((_, i) => valid.find(p => p.counts.every((n, k) => i === k || n === 0)) ?? null),
    affordable: cheaper[0] ?? null,
    withinBudget,
    shortfall: !best ? null : withinBudget ? 0 : best.cost - budget
  };
}

function check(input) {
  assert.deepEqual(solve(input), enumerate(input), JSON.stringify(input));
}

test('a lower unit price can cost more at checkout', () => {
  const offers = [{ size: 400, price: 7500 }, { size: 1000, price: 16000 }];
  const input = { need: 1200, budget: 23000, offers };
  assert.deepEqual(solve(input), {
    best: { counts: [3, 0], quantity: 1200, cost: 22500 },
    runnerUp: { counts: [1, 1], quantity: 1400, cost: 23500 },
    singles: [
      { counts: [3, 0], quantity: 1200, cost: 22500 },
      { counts: [0, 2], quantity: 2000, cost: 32000 }
    ],
    affordable: null, withinBudget: true, shortfall: 0
  });
  const tight = solve({ ...input, budget: 20000 });
  assert.equal(tight.withinBudget, false);
  assert.equal(tight.shortfall, 2500);
  assert.deepEqual(tight.affordable, { counts: [0, 1], quantity: 1000, cost: 16000 });
});

test('mixing pack sizes meets a seven-kilo target for ₹397', () => {
  const input = {
    need: 7000, budget: 40000,
    offers: [{ size: 2000, price: 11900 }, { size: 5000, price: 27800 }, { size: 10000, price: 50150 }]
  };
  const { best, runnerUp, singles } = solve(input);
  assert.deepEqual(best, { counts: [1, 1, 0], quantity: 7000, cost: 39700 });
  assert.deepEqual(runnerUp, { counts: [4, 0, 0], quantity: 8000, cost: 47600 });
  assert.equal(singles[2].cost - best.cost, 10450);
  assert.deepEqual(solve({ ...input, need: 6001 }), solve(input));
  assert.equal(solve({ ...input, budget: 39700 }).withinBudget, true);
});

test('underfunding, exhausted stock, no supply, and the empty basket', () => {
  const offers = [{ size: 5, price: 45, limit: 2 }, { size: 2, price: 15, limit: 3 }];
  check({ need: 13, budget: 105, offers });
  check({ need: 19, budget: 1_000, offers });
  check({ need: 19, offers });
  check({ need: 14, budget: 0, offers });
  check({ need: 1, budget: 10, offers: [{ size: 3, price: 1, limit: 0 }] });
  check({ need: 8, budget: 0, offers: [{ size: 3, price: 25, limit: null }] });
});

test('equal prices prefer less excess, then fewer packs, then earlier rows', () => {
  const offers = [{ size: 11, price: 8 }, { size: 5, price: 4 }, { size: 10, price: 8 }, { size: 10, price: 8 }];
  const { best, runnerUp } = solve({ need: 10, offers });
  assert.deepEqual(best.counts, [0, 0, 1, 0]);
  assert.deepEqual(runnerUp.counts, [0, 0, 0, 1]);
  check({ need: 10, offers });
  check({ need: 10, offers: offers.slice(0, 3) });
  check({ need: 10, offers: offers.slice(0, 2) });
});

test('a runner-up can buy an extra pack but cannot duplicate the same count vector', () => {
  const first = [{ size: 3, price: 7 }];
  check({ need: 4, offers: first });
  check({ need: 1, offers: [{ size: 40, price: 20, limit: 1 }] });
  check({ need: 9, offers: [{ size: 2, price: 4, limit: 5 }, { size: 4, price: 9, limit: 2 }] });
  check({ need: 10, offers: [{ size: 10, price: 1 }, { size: 1, price: 4, limit: 6 }] });
  check({ need: 1, offers: [{ size: 2, price: 8 }, { size: 1, price: 1, limit: 1 }] });
});

test('strict validation precedes allocation and accepts exact integer boundaries', () => {
  const one = { size: 1, price: 1 };
  for (const input of [null, {}, { need: 1, offers: [] }, { need: 1, offers: Array(7).fill(one) },
    { need: 1, offers: [null] }, { need: 1, offers: new Array(3) }]) {
    assert.throws(() => solve(input), RangeError);
  }
  for (const n of [-1, 0, 0.5, '1', Infinity, NaN, undefined, null, 100_001]) {
    assert.throws(() => solve({ need: n, offers: [one] }), RangeError);
    assert.throws(() => solve({ need: 1, offers: [{ ...one, size: n }] }), RangeError);
  }
  for (const n of [-1, 0, 1.1, null, undefined, '1', 100_000_001]) {
    assert.throws(() => solve({ need: 1, offers: [{ ...one, price: n }] }), RangeError);
  }
  for (const n of [-1, 0.5, '1', Infinity, 100_000_001]) {
    assert.throws(() => solve({ need: 1, budget: n, offers: [one] }), RangeError);
    assert.throws(() => solve({ need: 1, offers: [{ ...one, limit: n }] }), RangeError);
  }
  assert.throws(() => solve({ need: 1, offers: [{ ...one, limit: 1_000_001 }] }), RangeError);
  const input = Object.freeze({
    need: 100_000, budget: 100_000_000,
    offers: Object.freeze([Object.freeze({ size: 1, price: 100_000_000, limit: 1_000_000 })])
  });
  const result = solve(input);
  assert.equal(result.best.cost, 10_000_000_000_000);
  assert.equal(result.runnerUp.cost, 10_000_100_000_000);
  assert.deepEqual(result.affordable.counts, [1]);
});

test('exhaustive two-offer grid matches full enumeration', () => {
  const packs = [];
  for (const size of [1, 2, 3]) for (const price of [1, 2, 4]) {
    for (const limit of [0, 1, 2, 4, null]) packs.push({ size, price, limit });
  }
  for (const a of packs) for (const b of packs) {
    for (const need of [1, 2, 3, 4, 5, 6]) {
      for (const budget of [null, 3]) check({ need, budget, offers: [a, b] });
    }
  }
});

test('seeded mixed-stock baskets match enumeration up to six offers', () => {
  let seed = 876543;
  function random(max) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed * max / 4294967296);
  }
  for (let i = 0; i < 1800; i++) {
    const n = 1 + random(6);
    const need = 1 + random(22);
    const offers = Array.from({ length: n }, () => ({
      size: random(10) + 1, price: random(15) + 1,
      limit: n <= 3 && random(4) === 0 ? null : random(n >= 5 ? 4 : 9)
    }));
    check({ need, budget: random(40), offers });
  }
});

test('benchmark typical and large baskets with non-divisible sizes', (t) => {
  const typical = { need: 7000, budget: 40000, offers: [2000, 5000, 10000].map((size, i) => ({
    size, price: [11900, 27800, 50150][i]
  })) };
  const large = { need: 100_000, budget: 2_500, offers: [1, 2, 3, 4, 5, 6].map((size) => ({
    size, price: size * 3, limit: Math.floor(100_000 / size)
  })) };
  const start = performance.now();
  for (let i = 0; i < 1000; i++) solve(typical);
  const middle = performance.now();
  const result = solve(large);
  const end = performance.now();
  assert.equal(result.best.cost, 300_000);
  assert.equal(result.affordable.quantity, 833);
  t.diagnostic('1,000 typical baskets in ' + (middle - start).toFixed(1) +
    ' ms. A 100,000-unit, six-offer bounded basket in ' + (end - middle).toFixed(1) + ' ms.');
});
