// A trip stays in this tab. Keep prices in integer paise and round each
// extended line once, just as Bill Check does.
import { audit, billLimits, BillError, lineAmount } from './audit.js';

export const listKey = 'tolu.list.v1';
export const emptyList = () => ({ items: [], budget: null, sample: false });

function rowsOf(items, fromPick = false) {
  if (!Array.isArray(items) || items.length > billLimits.rows) throw new BillError('rows', 'items');
  let sum = 0;
  return Array.from(items, (item, i) => {
    const at = 'items.' + i;
    if (typeof item?.name !== 'string' || item.name.length > billLimits.name || !item.name.trim()) {
      throw new BillError('name', at + '.name');
    }
    if (!fromPick && typeof item.checked !== 'boolean') throw new BillError('invalid', at);
    const { name, qty, price } = item;
    sum += lineAmount(qty, price, at);
    if (sum > billLimits.paise) throw new BillError('large', at + '.price');
    const row = { name: name.trim(), qty, price, checked: fromPick ? false : item.checked };
    // Preset labels can change scripts. A shopper renaming one creates a normal custom row.
    if (typeof item.presetKey === 'string' && /^(atta|milk|soap|cartons|flour)\/(g|ml|pcs)\/[1-9]\d{0,5}$/.test(item.presetKey)) {
      row.presetKey = item.presetKey;
    }
    return row;
  });
}

export function checkedList(input) {
  if (!input || typeof input !== 'object') throw new BillError('invalid', 'items');
  const { budget, sample } = input;
  if (budget !== null && (!Number.isSafeInteger(budget) || budget < 0 || budget > billLimits.paise)) {
    throw new BillError('money', 'budget');
  }
  if (typeof sample !== 'boolean') throw new BillError('invalid', 'sample');
  const items = rowsOf(input.items);
  return { items, budget, sample: sample && items.length > 0 };
}

export function readList(storage) {
  const raw = storage.getItem(listKey);
  return raw === null ? emptyList() : checkedList(JSON.parse(raw));
}

export function writeList(storage, list) {
  const valid = checkedList(list);
  if (!valid.items.length && valid.budget === null) storage.removeItem(listKey);
  else storage.setItem(listKey, JSON.stringify(valid));
}

// An accidental second tap must not double the bill. Count occurrences so
// that two identical packs in the *same* comparison are still both included.
export function savePick(storage, items) {
  try {
    const pick = rowsOf(items, true);
    if (!pick.length) return false;
    const list = readList(storage);
    const key = row => JSON.stringify([row.presetKey ? 'preset' : 'name', row.presetKey || row.name, row.qty, row.price]);
    const existing = new Map();
    for (const row of list.items) {
      const k = key(row);
      existing.set(k, (existing.get(k) || 0) + 1);
    }
    const additions = pick.filter(row => {
      const k = key(row), n = existing.get(k) || 0;
      if (!n) return true;
      existing.set(k, n - 1);
      return false;
    });
    if (additions.length) {
      list.items.push(...additions);
      writeList(storage, list);
    }
    return true;
  } catch { return false; }
}

export function totals(list) {
  const { items, budget } = checkedList(list);
  let total = 0, picked = 0, count = 0;
  for (const row of items) {
    const amount = lineAmount(row.qty, row.price);
    total += amount;
    if (row.checked) { picked += amount; count++; }
  }
  return { count, total, picked, remaining: total - picked,
    balance: budget === null ? null : budget - total };
}

// Consider one unit of an unpicked, multi-unit line only. Never remove a
// grocery, assume a fractional amount is divisible, or change the list here.
export function oneLess(list) {
  const { balance, total } = totals(list);
  if (balance === null || balance >= 0) return null;
  let choice = null;
  list.items.forEach(({ qty, price, checked }, index) => {
    if (checked || !Number.isInteger(qty) || qty < 2 || price < -balance) return;
    if (!choice || price < choice.price) choice = { index, qty: qty - 1, price, total: total - price };
  });
  return choice;
}

export function forBill(list, pickedOnly = false) {
  const items = checkedList(list).items.filter(item => !pickedOnly || item.checked)
    .map(({ name, qty, price }) => ({ name, qty, price }));
  audit({ items, expected: items });
  return items;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export function money(paise) {
  const fraction = paise % 100;
  return '₹' + inr.format(Math.floor(paise / 100)) + (fraction ? '.' + String(fraction).padStart(2, '0') : '');
}

// A share is always a deliberate action. Omit the family budget, remaining
// cash and all storage metadata from the plain-text shopping checklist.
export function listText(list, words) {
  const valid = checkedList(list);
  const lines = valid.items.map(({ name, qty, price, checked }) =>
    (checked ? '☑ ' : '☐ ') + name.replace(/[\n\r\t]+/g, ' ') + ' · ' + qty + ' × ' + money(price) +
    (qty === 1 ? '' : ' = ' + money(lineAmount(qty, price))));
  return ['Tolu · ' + words.title, ...lines, words.total + ' · ' + money(totals(valid).total)].join('\n');
}
