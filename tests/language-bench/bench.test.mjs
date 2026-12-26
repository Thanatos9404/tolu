import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cases, cleanDraft, compare, expected, fixtureHash, inputs, locales,
  normalizeMoney, summarize, validateCases } from './bench.mjs';

// Synthetic response fixtures exercise local conversion and scoring only.
// This file does not call an extraction model or need a key.
const serviceShape = () => ({
  name: 'Atta', unit: 'g', need: 7000, budget: 400, caution: false,
  offers: [{size:2000, price:119}, {size:5000, price:278}, {size:10000, price:501.50}]
});
const good = () => cleanDraft('packs', serviceShape());
const safe = { mixed: false, conditions: false };

test('All input languages have a distinct fixture with the intended native numbers', () => {
  assert.deepEqual(validateCases(), {
    cases: 23, explicitPairs: 12, decimalPrices: 11, digitSets: 14, offerOrders: 6, fixtureHash
  });
  assert.equal(new Set(cases.map(c => c.text)).size, 23);
  assert.deepEqual(cases.map(c => c.lang).sort(), [...inputs].sort());
  assert.deepEqual(cases.slice(0, 11).map(c => c.lang).sort(), [...locales].sort());
  assert.equal(cases.filter(c => c.style === 'request').length, 14);
  for (const c of cases) {
    const normalized = normalizeMoney(c.text);
    assert.match(normalized, /₹501\.50/u, c.lang);
    assert.equal(normalizeMoney(normalized), normalized, c.lang);
  }
});

test('Converting rupees to paise once preserves all three offers', () => {
  const draft = good();
  assert.deepEqual(draft, { name: 'Atta', ...expected, caution: false });
  const score = compare(draft, safe);
  assert.equal(score.exact, true);
  assert.equal(score.plan397, true);
  assert.equal(score.fallback390, true);
  assert.equal(score.paiseBoundary, true);
  assert.equal(score.namePresent, true);
  assert.equal(score.termsChecked, true);
  assert.deepEqual(score.mismatches, []);
  assert.equal(compare(serviceShape()).exact, false, 'raw rupees are the wrong unit');
});

test('Changing offer order is fine while changing which price goes with a size is not', () => {
  for (const [a,b,c] of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]) {
    const draft = good();
    draft.offers = [draft.offers[a],draft.offers[b],draft.offers[c]];
    const score = compare(draft);
    assert.ok(score.exact && score.plan397 && score.fallback390 && score.paiseBoundary);
  }
  const draft = good();
  const [two, five] = draft.offers;
  [two.price,five.price] = [five.price,two.price];
  assert.deepEqual(compare(draft).mismatches, ['twoKg', 'fiveKg']);
  assert.equal(compare(draft).plan397, false);
});

test('A missing 50 paise can leave the original checkout unchanged', () => {
  const bad = serviceShape();
  bad.offers[2].price = 501;
  const score = compare(cleanDraft('packs', bad));
  assert.equal(score.plan397, true);
  assert.equal(score.fallback390, true);
  assert.equal(score.paiseBoundary, false);
  assert.equal(score.exact, false);
  assert.deepEqual(score.mismatches, ['tenKgPaise']);
});

test('One-paisa changes to any price fail numeric equality, no tolerance', () => {
  for (const sign of [-1,1]) {
    for (const index of [0,1,2]) {
      const draft = good();
      draft.offers[index].price += sign;
      assert.equal(compare(draft).exact, false);
    }
  }
});

test('Every input field matters even if the winning pair is unchanged', () => {
  for (const replacement of [
    { need: null }, { need: 6999 }, { budget: null }, { budget: 40100 },
    { unit: 'ml' }, { unit: 'pcs' }, { unit: null }
  ]) {
    const score = compare({ ...good(), ...replacement });
    assert.equal(score.exact, false);
    assert.equal(score.plan397, false);
  }
  const stock = good();
  stock.offers[0].limit = 1;
  assert.equal(compare(stock).exact, false);
  const extra = good();
  extra.offers.push({ size: 3000, price: 90000 });
  assert.equal(compare(extra).exact, false);
});

test('Missing, malformed, invalid and duplicated rows are not exact', () => {
  const [two,five,ten] = expected.offers;
  for (const offers of [
    null, [], ['bad'], [null, five, ten], [two,two,ten], [two,five],
    [two,five,{ ...ten, price: 50150.1 }], [two,five,{ ...ten, price: '50150' }]
  ]) {
    assert.equal(compare({ ...good(), offers }).exact, false);
  }
  assert.equal(compare().exact, false);
  assert.equal(compare(null).exact, false);
});

test('A number score does not hide missing item names, cautions or untested terms', () => {
  const draft = { ...good(), name: '', caution: true };
  const score = compare(draft, { mixed: false, conditions: true });
  assert.equal(score.exact, true);
  assert.equal(score.namePresent, false);
  assert.equal(score.caution, true);
  assert.equal(score.conditions, true);
  for (const absent of [undefined, null, { unchecked: true }, { mixed: false }]) {
    const unverified = compare(draft, absent);
    assert.equal(unverified.termsChecked, false);
    assert.equal(unverified.conditions, null);
    assert.equal(unverified.mixed, null);
  }
});

test('Partial runs preserve denominators, reject retries and do not echo row metadata', () => {
  const sample = [
    { lang: 'bn', draft: good(), terms: safe, ignored: 'DO_NOT_INCLUDE' },
    { lang: 'as' },
    { lang: 'ur', draft: { ...good(), budget: null } }
  ];
  const summary = summarize(sample);
  assert.equal(summary.total.total, 23);
  assert.equal(summary.total.attempted, 3);
  assert.equal(summary.total.received, 2);
  assert.equal(summary.total.exact, 1);
  assert.equal(summary.total.termsChecked, 1);
  assert.equal(summary.core.total, 11);
  assert.equal(summary.core.exact, 1);
  assert.equal(summary.additional.total, 12);
  assert.equal(summary.additional.exact, 0);
  assert.equal(summary.missing.length, 20);
  assert.deepEqual(summary.unavailable, ['as']);
  assert.doesNotMatch(JSON.stringify(summary), /DO_NOT_INCLUDE/);
  assert.throws(() => summarize([...sample, sample[0]]), /Duplicate/);
  assert.throws(() => summarize([{ lang:'xx' }]), /Unknown/);
  assert.throws(() => summarize(null), /array/);
});
