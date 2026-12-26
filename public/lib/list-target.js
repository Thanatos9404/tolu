// A shopper picks one specific unpriced row. Only this tab knows its name,
// quantity or budget. The URL is the same for every household.
import { checkedList, guardWeighed, pendingKey, readList, totals } from './list.js';
import { normalDigits, parseQuantity, standardUnit } from './audit.js';
import { limits } from './optimizer.js';

export const matchKey = 'tolu.match.v1';
// Use the same vocabulary as Bill Check and the Sarvam shelf reader.
const extraUnits = new Map([
  ['kilo','kg'],['kilos','kg'],['किग्रा','kg'],['किग्रॅ','kg'],['कि.ग्रा.','kg'],
  ['గ్రాములు','g'],['ली','L'],['ಲೀಟರ್','L'],['ലിറ്റർ','L'],['லிட்டர்','L'],['లీటరు','L'],
  ['milliliter','ml'],['मि.ली.','ml'],['मिलीलीटर','ml']
]);
const scale = { kg:1000, L:1000, g:1, ml:1, pcs:1 };
const base = unit => unit === 'kg' ? 'g' : unit === 'L' ? 'ml' : unit;

// Read only an explicit size at one end of a name. Never turn a family size,
// a bare number, 5 Star, a range or a product code into a weight.
export function readMeasure(name) {
  const start = /^(\p{Nd}+(?:\.\p{Nd}{1,3})?)\s*([\p{L}\p{M}.]+)\s+(.+)$/u.exec(name);
  const end = /^(.+?)\s+(\p{Nd}+(?:\.\p{Nd}{1,3})?)\s*([\p{L}\p{M}.]+)$/u.exec(name);
  if (!!start === !!end) return null;
  const [,amount,alias,label] = start || [null,end[2],end[3],end[1]];
  const unit = standardUnit(alias) || extraUnits.get(alias.normalize('NFC').toLowerCase());
  if (!unit || !/\p{L}/u.test(label) || /[\p{N}+\-–—/×*₹]/u.test(label)) return null;
  try {
    const size = Math.round(parseQuantity(amount) * 1000) * scale[unit] / 1000;
    return Number.isInteger(size) && size > 0 ? { name:label.trim(), size, unit } : null;
  } catch { return null; }
}

function sameRow(a,b) {
  if (!a || !b || a.price !== null || b.price !== null || a.checked || b.checked) return false;
  if (!!a.example !== !!b.example || a.qty !== b.qty || !!a.keepQty !== !!b.keepQty || a.presetKey !== b.presetKey) return false;
  return a.presetKey ? true : a.name === b.name;
}
function selected(list,at) {
  if (!Number.isSafeInteger(at) || list.items[at]?.price !== null) throw Error('expired');
  const { subtotal, unpriced } = totals(list);
  const cap = list.budget !== null && unpriced === 1 ? Math.max(0, list.budget - subtotal) : null;
  return { at, row:list.items[at], cap, count:list.items.length };
}
function current(list,match) {
  const check = selected(list,match.at);
  if (!sameRow(check.row,match.row) || check.cap !== match.cap || check.count !== match.count) throw Error('expired');
  return check;
}
export function startMatch(storage,list,at) {
  const task = selected(checkedList(list),at);
  current(readList(storage),task);
  storage.setItem(matchKey,JSON.stringify({ ...task, id:crypto.randomUUID() }));
}
export function resumeMatch(storage) {
  const match=JSON.parse(storage.getItem(matchKey));
  if (!match || typeof match.id !== 'string') return null;
  const check=current(readList(storage),match);
  return { ...check, id:match.id, draft:match.draft };
}
export function keepMatch(storage,match,draft) {
  const active = resumeMatch(storage);
  if (!active || active.id !== match.id) throw Error('expired');
  storage.setItem(matchKey,JSON.stringify({ ...active,draft }));
}

export function targetFields({ row,cap }) {
  const measure = readMeasure(row.name);
  const countOnly = !measure && Number.isInteger(row.qty) && row.qty > 1 && !/\d/u.test(normalDigits(row.name));
  const unit = measure?.unit || (countOnly ? 'pcs' : 'kg');
  const quantity = measure ? Math.round(row.qty * 1000) * measure.size / 1000 : countOnly ? row.qty : null;
  const known = Number.isInteger(quantity) && quantity > 0 && quantity <= limits.quantity;
  return {
    name:measure?.name || row.name, unit, need:known ? String(quantity / scale[unit]) : '',
    budget:cap !== null && cap <= limits.paise ? String(cap / 100) : ''
  };
}

// Both projections are made afresh when the dialog opens. Review never
// mutates the list. A deliberate replacement preserves keep-quantity.
function project(list,items) {
  try { return checkedList({ ...list,items }); } catch { return null; }
}
function proposal(list,match,pick) {
  const { row,at } = current(list,match);
  if (!Array.isArray(pick) || !pick.length || pick.some(r=>r?.price == null)) throw Error('invalid');
  guardWeighed(list,pick);
  const incoming = checkedList({ budget:null,sample:false,items:pick.map(r=>({
    name:r.name, qty:r.qty, price:r.price, checked:false, fromPicker:true, ...(r.example===true?{example:true}:{})
  })) }).items;
  const replacement = list.items.slice();
  replacement.splice(at,1,...incoming.map(r=>row.keepQty ? {...r,keepQty:true} : r));
  // Recompute the amount from whole packs, independent of any edited target.
  const need = targetFields(match);
  const picks = incoming.map(r=>readMeasure(r.name));
  let shortage = null;
  if (need.need && picks.every(p=>p && base(p.unit)===base(need.unit))) {
    const total = picks.reduce((n,p,i)=>n+p.size*incoming[i].qty,0);
    const goal = Math.round(Number(need.need)*scale[need.unit]);
    if (total < goal) shortage = { amount:(goal-total)/scale[need.unit], unit:need.unit };
  }
  return {
    linked:true, previous:[row], incoming, shortage,
    replace:project(list,replacement), both:project(list,[...list.items,...incoming])
  };
}
export function queueReview(storage,match,items) {
  const active=resumeMatch(storage);
  if (!active || active.id !== match.id) throw Error('expired');
  const result=proposal(readList(storage),active,items);
  if (!result.replace && !result.both) return false;
  storage.setItem(pendingKey,JSON.stringify({ id:active.id, items:result.incoming }));
  return true;
}
export function takeReview(storage,list) {
  const raw=storage.getItem(pendingKey);
  if (!raw) return null;
  storage.removeItem(pendingKey);
  const request=JSON.parse(raw);
  const active=resumeMatch(storage);
  if (!active || request?.id !== active.id) throw Error('expired');
  return proposal(checkedList(list),active,request.items);
}
