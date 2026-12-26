import {checkedWeight,packSource,sameWeightSource} from './weigh-row.js';
// A trip stays in this tab. Keep prices in integer paise and round each
// extended line once, just as Bill Check does.
import { audit, billLimits, BillError, lineAmount, thousandths } from './audit.js';

export const listKey = 'tolu.list.v1';
export const pendingKey = 'tolu.pick.v1';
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
    // Only an unchecked list row can wait for a price. Pack Picker results
    // must be priced, and a missing property or empty string is still invalid.
    if (price === null && !fromPick && !item.checked) thousandths(qty, at + '.qty');
    else sum += lineAmount(qty, price, at);
    if (sum > billLimits.paise) throw new BillError('large', at + '.price');
    const row = { name: name.trim(), qty, price, checked: fromPick ? false : item.checked };
    // A preference about budget suggestions belongs only to this list row.
    if (item.example === true) row.example = true;
    if (item.weigh != null) {
      row.weigh = checkedWeight(row,item.weigh);
      row.keepQty = true;
      return row;
    }
    if (!fromPick && item.keepQty === true) row.keepQty = true;
    // Preset labels can change scripts. A shopper renaming one creates a normal custom row.
    if (typeof item.presetKey === 'string' && /^(atta|milk|soap|cartons|flour|rice)\/(g|ml|pcs)\/[1-9]\d{0,5}$/.test(item.presetKey)) {
      row.presetKey = item.presetKey;
    } else if (item.fromPicker === true && /\s\d+(?:\.\d{1,3})? (?:kg|g|ml|L|pcs)$/.test(row.name)) {
      row.fromPicker = true;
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
  return { items, budget, sample: items.length > 0 && (sample || items.some(item=>item.example===true)) };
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

// Ordinary pack saves deduplicate individual rows. Doing that to a weighed
// order could silently retain a loose line or just one of its packed sizes.
export function guardWeighed(list,pick){
  const protectedRows=list.items.filter(row=>row.weigh);
  if(pick.some(row=>row.weigh||protectedRows.some(old=>sameWeightSource(old.weigh,packSource(row))))) {
    throw new BillError('weighed','items');
  }
}

// An accidental second tap must not double the bill. Count occurrences so
// that two identical packs in the *same* comparison are still both included.
export function savePick(storage, items) {
  try {
    const pick = rowsOf(items, true);
    if (!pick.length) return false;
    const list = readList(storage);
    guardWeighed(list,pick);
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
  } catch(error) { if(error?.code==='weighed')throw error; return false; }
}

// An entire revised comparison is different from another tap on the same
// comparison. Only group rows previously sent by Pack Picker. A manually
// entered name such as "rice 5 kg" must not cause a silent replacement.
const family = row => {
  if (row.presetKey) {
    const [name, unit] = row.presetKey.split('/');
    const item = name === 'flour' ? 'atta' : name === 'cartons' ? 'milk' : name;
    return 'example/' + item + '/' + unit;
  }
  if (!row.fromPicker) return null;
  const parts = /^(.+)\s\d+(?:\.\d{1,3})? (kg|g|ml|L|pcs)$/.exec(row.name);
  if (!parts) return null;
  const unit = ({ kg:'g', L:'ml' })[parts[2]] || parts[2];
  return 'custom/' + parts[1].normalize('NFC').toLowerCase() + '/' + unit;
};
function mixKey(rows) {
  return rows.map(row=>JSON.stringify([
    row.presetKey ? row.presetKey.split('/').slice(1) : row.name, row.qty, row.price
  ])).sort().join('\n');
}
function possible(list,items) {
  try { return checkedList({ ...list, items }); } catch { return null; }
}
export function revision(current, offered) {
  const list = checkedList(current), incoming = rowsOf(offered,true);
  if (!incoming.length) throw new BillError('rows','items');
  guardWeighed(list,incoming);
  const key = family(incoming[0]);
  if (!key || incoming.some(row=>family(row)!==key)) return null;
  const previous = list.items.filter(row=>family(row)===key);
  if (!previous.length) return null;
  if (mixKey(previous) === mixKey(incoming)) return { same:true };
  const unrelated = list.items.filter(row=>family(row)!==key);
  const at = list.items.findIndex(row=>family(row)===key);
  const locked = previous.some(row=>row.checked);
  const replacement = [...unrelated];
  replacement.splice(at,0,...incoming);
  return {
    same:false, previous, incoming, locked,
    replace:locked ? null : possible(list,replacement),
    both:possible(list,[...list.items,...incoming])
  };
}
export function preparePick(storage, items) {
  try {
    const pick=rowsOf(items,true);
    const review=revision(readList(storage),pick);
    storage.removeItem(pendingKey);
    if (review?.same) return 'same';
    if (!review) return savePick(storage,pick) ? 'added' : 'failed';
    // Leave the saved list unchanged until the shopper chooses on My list.
    storage.setItem(pendingKey,JSON.stringify(pick));
    return 'review';
  } catch(error) { if(error?.code==='weighed')throw error; return 'failed'; }
}
export function takePending(storage, current) {
  const raw=storage.getItem(pendingKey);
  if (raw===null) return null;
  storage.removeItem(pendingKey);
  const change=revision(current,JSON.parse(raw));
  return change?.same ? null : change;
}

export function totals(list) {
  const { items, budget } = checkedList(list);
  let total = 0, picked = 0, count = 0, unpriced = 0;
  for (const row of items) {
    if (row.price === null) { unpriced++; continue; }
    const amount = lineAmount(row.qty, row.price);
    total += amount;
    if (row.checked) { picked += amount; count++; }
  }
  // Keep the existing contract for complete lists. Incomplete sums belong
  // only in subtotal. There is no final cost or budget balance yet.
  if (unpriced) return { count, picked, subtotal: total, unpriced,
    total: null, remaining: null, balance: null };
  return { count, total, picked, remaining: total - picked,
    balance: budget === null ? null : budget - total };
}

// Consider one unit of an unpicked, multi-unit line only. Never remove a
// grocery, assume a fractional amount is divisible, or change the list here.
export function oneLess(list) {
  const { balance, total } = totals(list);
  if (balance === null || balance >= 0) return null;
  let choice = null;
  list.items.forEach(({ qty, price, checked, keepQty, weigh }, index) => {
    if (checked || weigh || keepQty === true || !Number.isInteger(qty) || qty < 2 || price < -balance) return;
    if (!choice || price < choice.price) choice = { index, qty: qty - 1, price, total: total - price };
  });
  return choice;
}

export function forBill(list, pickedOnly = false) {
  const rows = checkedList(list).items;
  const pending = rows.findIndex(row => row.price === null);
  if (pending !== -1 && pickedOnly !== true) throw new BillError('unpriced', 'items.' + pending + '.price');
  const items = rows.filter(item => !pickedOnly || item.checked)
    .map(({ name, qty, price }) => ({ name, qty, price }));
  audit({ items, expected: items });
  return items;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export function money(paise) {
  if (paise === null) return '—';
  const fraction = paise % 100;
  return '₹' + inr.format(Math.floor(paise / 100)) + (fraction ? '.' + String(fraction).padStart(2, '0') : '');
}

// A share is always a deliberate action. Omit the family budget, remaining
// cash and all storage metadata from the plain-text shopping checklist.
export function listText(list, words) {
  const valid = checkedList(list);
  const lines = valid.items.map(({ name, qty, price, checked, weigh }) => {
    const label = (checked ? '☑ ' : '☐ ') + name.replace(/[\n\r\t]+/g, ' ') + ' · ';
    if (price === null) return label + words.qty + ' ' + qty + ' · ' + words.checkPrice;
    const unit = weigh?.kind === 'loose' ? ' kg' : '';
    return label + qty + unit + ' × ' + money(price) + (qty === 1 ? '' : ' = ' + money(lineAmount(qty, price)));
  });
  const { total, subtotal, unpriced } = totals(valid);
  if (unpriced) {
    if (unpriced < valid.items.length) lines.push(words.knownTotal + ' · ' + money(subtotal));
    lines.push(words.pricesToCheck + ' · ' + unpriced);
  } else lines.push(words.total + ' · ' + money(total));
  // A sealed pack from a weighed comparison can look identical to an
  // ordinary pack. Mark the whole message rather than exposing the quote.
  const header='Tolu · '+words.title+(valid.sample && words.sample?' · '+words.sample:'');
  const weighed=valid.items.some(row=>row.weigh);
  return [header+(weighed?' · '+(words.weighed||'By weight'):''),...lines].join('\n');
}
