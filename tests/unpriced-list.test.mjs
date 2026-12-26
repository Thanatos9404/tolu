import test from 'node:test';
import assert from 'node:assert/strict';
import { billLimits } from '../public/lib/audit.js';
import { languages } from '../public/lib/language.js';
import {
  checkedList, emptyList, forBill, listKey, listText, money, oneLess, pendingKey, preparePick,
  readList, revision, savePick, takePending, totals, writeList
} from '../public/lib/list.js';
import { listWords, localItem } from '../public/list/words.js';

const milk = { name: 'Amul Taaza 500ml', qty: 2, price: null, checked: false };
const free = { name: 'Bag', qty: 1, price: 0, checked: true };
const rice = { name: 'Rice', qty: 1.25, price: 8010, checked: false };
const list = (...items) => ({ ...emptyList(), budget: 17654, items });
function tab() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key)
  };
}

test('Blank and free prices survive the existing v1 storage format as distinct values', () => {
  const store = tab();
  const legacy = list(rice, free);
  store.setItem(listKey, JSON.stringify(legacy));
  assert.deepEqual(readList(store), legacy);
  const trip = list(milk, rice, free);
  writeList(store, trip);
  assert.deepEqual(readList(store), trip);
  assert.equal(money(null), '—');
  assert.equal(money(0), '₹0');
  assert.deepEqual(totals(trip), {
    count: 1, picked: 0, subtotal: 10013, unpriced: 1, total: null, remaining: null, balance: null
  });
  assert.deepEqual(totals(list(milk, milk)), {
    count: 0, picked: 0, subtotal: 0, unpriced: 2, total: null, remaining: null, balance: null
  });
  const resolved = list({ ...milk, price: 3100, checked: true }, rice, free);
  assert.deepEqual(totals(resolved), { count: 2, picked: 6200, total: 16213, remaining: 10013, balance: 1441 });
});

test('Only an unchecked, valid list row may defer a price, and no bad write clobbers the list', () => {
  const store = tab();
  writeList(store, list(milk));
  const original = store.getItem(listKey);
  for (const qty of [0, -1, 0.0001, 1.2345, NaN, Infinity, '1', null, billLimits.qty + 1]) {
    assert.throws(() => writeList(store, list({ ...milk, qty })), { code: 'quantity' });
  }
  for (const price of ['', '0', undefined, false, NaN, -1, 2.5]) {
    assert.throws(() => writeList(store, list({ ...milk, price })), { code: 'money' });
  }
  assert.throws(() => forBill(list({ ...milk, checked: true }), true), { code: 'money' });
  assert.throws(() => checkedList(list(...Array(billLimits.rows + 1).fill(milk))), { code: 'rows' });
  assert.throws(() => writeList(store, list(milk, { ...free, price: billLimits.paise }, rice)), { code: 'large' });
  assert.equal(savePick(store, [milk]), false);
  assert.equal(preparePick(store, [milk]), 'failed');
  store.setItem(pendingKey, JSON.stringify([milk]));
  assert.throws(() => takePending(store, readList(store)), { code: 'money' });
  assert.equal(store.getItem(listKey), original);
});

test('No full handoff or budget adjustment until all rows are priced', () => {
  const tea = { name: 'Tea', qty: 2, price: 10000, checked: false };
  const trip = list(milk, tea, free);
  assert.equal(totals(trip).balance, null);
  assert.equal(oneLess(trip), null);
  assert.equal(oneLess(list(tea, free)).qty, 1);
  for (const arg of [false, undefined, 'true', 1]) {
    assert.throws(() => forBill(trip, arg), { code: 'unpriced', field: 'items.0.price' });
  }
  assert.throws(() => forBill(list(milk), true), { code: 'empty' });
  assert.deepEqual(forBill(trip, true), [{ name: 'Bag', qty: 1, price: 0 }]);
  assert.deepEqual(trip.items, [milk, tea, free]);
});

test('Duplicate protection distinguishes unpriced rows from a free pack with the same name', () => {
  const store = tab(), offered = { ...milk, price: 0 };
  writeList(store, list(milk));
  assert.ok(savePick(store, [offered, offered]));
  assert.ok(savePick(store, [offered, offered]));
  assert.deepEqual(readList(store), list(milk, offered, offered));
  assert.equal(totals(readList(store)).unpriced, 1);
});

test('Revision choices account for both unrelated and matching pending rows without changing storage', () => {
  const store = tab();
  const old = { name: 'Atta 5 kg', qty: 1, price: null, presetKey: 'atta/g/5000', checked: false };
  const incoming = [{ name: 'Atta 2 kg', qty: 3, price: 11900, presetKey: 'atta/g/2000' }];
  const original = list(milk, old, rice);
  writeList(store, original);
  assert.equal(preparePick(store, incoming), 'review');
  const offer = takePending(store, readList(store));
  assert.deepEqual(readList(store), original);
  for (const [choice, unpriced] of [[offer.replace, 1], [offer.both, 2]]) {
    assert.equal(choice.budget, original.budget);
    assert.deepEqual(choice.items[0], milk);
    assert.equal(totals(choice).unpriced, unpriced);
    assert.equal(totals(choice).subtotal, 45713);
    assert.equal(totals(choice).total, null);
    assert.throws(() => forBill(choice), { code: 'unpriced' });
  }
  const mixed = revision(list(old, rice), incoming);
  assert.equal(totals(mixed.replace).total, 45713);
  assert.equal(totals(mixed.both).total, null);
  assert.equal(totals(mixed.both).unpriced, 1);
  const locked = revision(list(milk, { ...old, checked: true, price: 27800 }), incoming);
  assert.equal(locked.locked, true);
  assert.equal(locked.replace, null);
  assert.equal(totals(locked.both).subtotal, 63500);
  assert.equal(totals(locked.both).unpriced, 1);
});

test('All languages share pending quantities, known amounts and explicit zero, never budget or cap', () => {
  const trip = list(milk, rice, free);
  for (const code of Object.keys(languages)) {
    const t = listWords(code);
    const text = listText(trip, t);
    assert.ok(text.includes('☐ Amul Taaza 500ml · ' + t.qty + ' 2 · ' + t.checkPrice), code);
    assert.ok(text.includes('☑ Bag · 1 × ₹0'), code);
    assert.ok(text.includes(t.knownTotal + ' · ₹100.13'), code);
    assert.ok(text.includes(t.pricesToCheck + ' · 1'), code);
    assert.ok(!text.includes(t.total + ' · '), code);
    assert.doesNotMatch(text, /176\.54|76\.41|17654|7641|undefined|null|tolu\.list/i);
    assert.doesNotMatch(listText(list(milk), t), /₹|undefined|null/);
    assert.equal(t.cap.split('{amount}').length, 2);
    assert.equal(t.cap.split('{item}').length, 2);
    const localized = localItem({ ...milk, presetKey: 'milk/ml/500' }, code);
    assert.equal(localized.price, null);
    assert.equal(localized.checked, false);
    assert.equal(localItem(milk, code).name, milk.name);
  }
});
