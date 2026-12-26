import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { audit, billLimits, parseMoney, parseQuantity } from '../public/lib/audit.js';
import { languages } from '../public/lib/language.js';
import { checkedList, emptyList, forBill, listKey, listText, money, oneLess, readList, savePick, totals, writeList } from '../public/lib/list.js';
import { listLabels, listWords } from '../public/list/words.js';

function tab() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key,value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}
const atta = [{ name: 'Atta 5 kg', qty: 1, price: 27800 }, { name: 'Atta 2 kg', qty: 1, price: 11900 }];
const rest = [{ name: 'Milk 500 ml', qty: 2, price: 3100 }, { name: 'Soap', qty: 1, price: 3400 }];

test('A preset shown in two scripts adds once. A renamed brand still counts.', () => {
  const store = tab();
  const english = atta.map((row,i) => ({ ...row, presetKey: i ? 'atta/g/2000' : 'atta/g/5000' }));
  const hindi = english.map((row,i) => ({ ...row, name: i ? 'आटा 2 किलो' : 'आटा 5 किलो' }));
  assert.ok(savePick(store, hindi));
  assert.ok(savePick(store, english));
  assert.equal(totals(readList(store)).total, 39700);
  assert.ok(savePick(store, [{ ...atta[0], name: 'Brand B 5 kg' }]));
  assert.equal(totals(readList(store)).total, 67500);
  assert.deepEqual(forBill(readList(store))[0], { name: 'आटा 5 किलो', qty: 1, price: 27800 });
});

test('Separate comparison results roll up into one trip and a checkable basket', () => {
  const store = tab();
  writeList(store, { ...emptyList(), budget: 50000 });
  assert.equal(savePick(store, atta), true);
  assert.equal(savePick(store, rest), true);
  const list = readList(store);
  list.items[0].checked = list.items[1].checked = true;
  assert.deepEqual(totals(list), { count: 2, picked: 39700, total: 49300, remaining: 9600, balance: 700 });
  assert.deepEqual(forBill(list, true), atta);
  assert.deepEqual(forBill(list), [...atta, ...rest]);
  const result = audit({ items: [atta[0], { ...atta[1], qty: 2 }], expected: forBill(list, true), total: 51600 });
  assert.equal(result.mathDelta, 0);
  assert.equal(result.planDelta, 11900);
  assert.equal(result.differences.length, 1);
  assert.equal(result.differences[0].kind, 'extra');
  assert.equal(result.differences[0].name, 'Atta 2 kg');
});

test('Second tap never duplicates a pick, unchecks an item or leaks unneeded keys', () => {
  const store = tab();
  const one = { ...atta[0], name: ' Atta 5 kg ', checked: true, match: 'unknown', note: 'private' };
  assert.equal(savePick(store, [one]), true);
  const list = readList(store);
  assert.deepEqual(list.items, [{ ...atta[0], checked: false }]);
  list.items[0].checked = true;
  list.budget = 40000;
  writeList(store, list);
  assert.equal(savePick(store, atta), true);
  assert.equal(savePick(store, [...atta].reverse()), true);
  assert.equal(readList(store).items.length, 2);
  assert.equal(readList(store).items[0].checked, true);
  assert.equal(readList(store).budget, 40000);
  assert.deepEqual(forBill(readList(store)), atta);
  assert.equal(store.getItem('tolu.cart.v1'), null);
});

test('Two matching rows in one result remain two, and a different quantity is distinct', () => {
  const store = tab(), two = [rest[0], rest[0]];
  savePick(store, two);
  savePick(store, two);
  assert.deepEqual(forBill(readList(store)), two);
  const different = [{ ...rest[0], qty: 1 }, { ...rest[0], price: 3000 }];
  savePick(store, different);
  assert.deepEqual(forBill(readList(store)), [...two, ...different]);
  assert.equal(totals(readList(store)).total, 21500);
});

test('A one-unit budget option leaves each grocery on the list and never edits without consent', () => {
  const store = tab();
  savePick(store, [...atta, ...rest]);
  const list = readList(store);
  assert.equal(oneLess(list), null);
  list.budget = 49300;
  assert.equal(oneLess(list), null);
  list.budget = 48000;
  assert.deepEqual(oneLess(list), { index: 2, qty: 1, price: 3100, total: 46200 });
  assert.equal(totals(list).total, 49300);
  list.items[2].checked = true;
  assert.equal(oneLess(list), null);
  list.items[2].checked = false;
  list.budget = 46199;
  assert.equal(oneLess(list), null);
  list.items.push({ name: 'Sugar', checked: false, price: 10000, qty: 1.25 });
  list.budget = totals(list).total - 3101;
  assert.equal(oneLess(list), null);
  list.items.push({ name: 'Apples', checked: false, price: 2000, qty: 4 });
  list.budget = totals(list).total - 2000;
  assert.equal(oneLess(list).index, 5);
});

test('Native digits, paise and weighted groceries round once per line as on the receipt', () => {
  const store = tab(), rice = { name: 'चावल', qty: parseQuantity('१.२५०'), price: parseMoney('₹८०.१०') };
  savePick(store, [rice, { name:'சோப்பு', qty: 1, price: 0 }]);
  const list = readList(store);
  assert.equal(totals(list).balance, null);
  list.budget = 0;
  assert.equal(totals(list).balance, -10013);
  assert.equal(totals(list).total, audit({ items: forBill(list) }).calculated);
  assert.equal(money(10013), '₹100.13');
  assert.equal(money(50150), '₹501.50');
  assert.equal(money(1), '₹0.01');
  assert.equal(money(billLimits.paise), '₹99,99,999.99');
});

test('Invalid, over-capacity and over-limit picks leave the previous list untouched', () => {
  const store = tab();
  assert.equal(savePick(store, atta), true);
  const original = store.getItem(listKey);
  const bad = [
    null, {}, [], Array(1), [null], [atta[0], {}],
    ...[{ name: ' ' }, { name: 'A'.repeat(81) }, { qty: -1 }, { qty: 0 }, { qty: 1.0001 },
      { qty: 100001 }, { qty: '2' }, { price: -5 }, { price: 1.2 }, { price: Infinity },
      { price: billLimits.paise }, { price: billLimits.paise, qty: 2 }].map(o => [{ ...atta[0], ...o }]),
    Array.from({ length: billLimits.rows }, (_, i) => ({ name: 'Soap ' + i, qty: 1, price: 50 }))
  ];
  for (const pick of bad) {
    assert.equal(savePick(store, pick), false);
    assert.equal(store.getItem(listKey), original);
  }
  assert.throws(() => forBill(readList(store), true), { code: 'empty' });
  for (const budget of [NaN, Infinity, -1, 1.5, billLimits.paise + 1]) {
    assert.throws(() => checkedList({ ...emptyList(), budget }), { code: 'money' });
  }
  writeList(store, emptyList());
  assert.equal(store.getItem(listKey), null);
  assert.deepEqual(readList(store), emptyList());
});

test('Session storage can be unavailable or damaged without destroying earlier selections', () => {
  const store = tab();
  for (const raw of ['broken JSON', '{}', 'null', '{"items":[{}]}', '{"budget":false,"items":[],"sample":false}']) {
    store.setItem(listKey, raw);
    assert.equal(savePick(store, atta), false);
    assert.equal(store.getItem(listKey), raw);
  }
  const fail = () => { throw new Error('blocked'); };
  assert.equal(savePick(null, atta), false);
  assert.equal(savePick({ getItem: fail }, atta), false);
  assert.equal(savePick({ getItem: () => null, setItem: fail }, atta), false);
});

test('Shared checklist leaves out budget values and keeps visible price and quantity details', () => {
  const store = tab();
  savePick(store, [...atta, ...rest]);
  const list = readList(store);
  list.budget = 58010;
  list.items[0].checked = true;
  const text = listText(list, listWords('en'));
  assert.match(text, /☑ Atta 5 kg · 1 × ₹278/);
  assert.match(text, /☐ Milk 500 ml · 2 × ₹31 = ₹62/);
  assert.match(text, /Full list total · ₹493/);
  assert.doesNotMatch(text, /580|87\.10|https?:|tolu\.list|budget/i);
});

test('Every shopping list interface and form label exists in all eleven languages', async () => {
  const markup = await readFile(new URL('../public/list/index.html', import.meta.url), 'utf8');
  const ids = [...markup.matchAll(/data-i="(\w+)"/g)].map(hit => hit[1]);
  const codes = Object.keys(languages);
  assert.deepEqual(Object.keys(listLabels).sort(), [...codes].sort());
  for (const code of codes) {
    const t = listWords(code);
    assert.deepEqual(Object.keys(listLabels[code]).sort(), Object.keys(listLabels.en).sort());
    for (const key of [...ids, 'savePick', 'itemEdit', 'inBag', 'optional', 'transferError']) {
      assert.ok(t[key]?.trim().length, code + ': ' + key);
    }
    for (const phrase of Object.values(listLabels[code])) {
      assert.doesNotMatch(phrase, /[<>\u0000-\u001f\ufffd]/u);
      if (code !== 'en') assert.match(phrase, /[^\x00-\x7f₹]/u);
    }
  }
  assert.deepEqual(listWords('__proto__'), listWords('en'));
});
