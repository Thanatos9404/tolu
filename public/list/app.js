import { billLimits, lineAmount, parseMoney, parseQuantity } from '../lib/audit.js';
import { weighReview } from '../lib/weigh-review.js';
import { getLang, mountLanguages } from '../lib/language.js';
import { checkedList, emptyList, forBill, listText, money, oneLess, readList, takePending, totals, writeList } from '../lib/list.js';
import { listWords, localItem } from './words.js';
import { words as packWords } from '../packs/words.js';
import { startMatch, matchKey, takeReview } from '../lib/list-target.js';
import { tripWords } from '../lib/trip-words.js';
import { mountAssist } from '../lib/assist.js';
import { shoppingNotes } from './note.js';
import { familyErrand, shelfChoices } from '../lib/errand.js';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

const $ = id => document.getElementById(id);
const make = (tag, name, text) => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  if (text !== undefined) el.textContent = text;
  return el;
};
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + id);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

let t = listWords(getLang()), list = emptyList(), problem = '', editing = -1;
let historyStack = [], beforeBudget = null;
let picking = false, awaitingPrices = false;
function load() {
  let storage;
  try { storage = sessionStorage; }
  catch { problem = 'noStorage'; return; }
  try { list = readList(storage); problem = ''; }
  catch (error) { problem = error instanceof DOMException ? 'noStorage' : 'storage'; }
}
function persist() {
  if (problem === 'storage') return; // Don't overwrite an unreadable list without Start over.
  try { writeList(sessionStorage, list); problem = ''; }
  catch { problem = 'noStorage'; }
}
function record(old) {
  if (JSON.stringify(old) === JSON.stringify(list)) return;
  historyStack.push(old);
  if (historyStack.length > 35) historyStack.shift();
}
function commit(next, redraw = true) {
  const previous = list;
  list = checkedList(next);
  record(previous);
  persist();
  if (redraw) render();
  else summarize();
}
function starter() {
  return {
    budget: list.budget ?? 50000, sample: true,
    items: [
      [t.flour + ' 5 ' + t.kg, 1, 27800, 'atta/g/5000'],
      [t.flour + ' 2 ' + t.kg, 1, 11900, 'atta/g/2000'],
      [t.milk + ' 500 ' + t.ml, 2, 3100, 'milk/ml/500'],
      [t.soap, 1, 3400, 'soap/pcs/1']
    ].map(([name, qty, price, presetKey]) => ({ name, qty, price, checked: false, presetKey }))
  };
}
function localize() {
  const lang = getLang();
  t = listWords(lang);
  $('language').value = lang;
  document.title = t.items + ' — Tolu';
  document.documentElement.lang = lang === 'od' ? 'or' : lang;
  for (const el of document.querySelectorAll('[data-i]')) el.textContent = t[el.dataset.i];
  $('language').setAttribute('aria-label', t.language);
  $('budget').placeholder = t.optional;
  $('item').placeholder = t.placeholder;
  $('share').textContent = navigator.share ? t.share : t.copy;
  for (const id of ['packs','bill','list']) $(id + '-link').href = '/' + id + '/?lang=' + lang;
  $('compare').href = $('other-item').href = '/packs/?new=1&lang=' + lang;
  $('choose-title').textContent = tripWords[lang].choose;
  $('other-item').textContent = tripWords[lang].other;
}

function grocery(row, index) {
  const li = make('li'), label = make('label'), box = make('input'), mark = make('span', 'mark');
  const info = make('span', 'product-info'), name = make('bdi', '', row.name);
  const edit = make('button', 'edit');
  box.type = 'checkbox';
  box.checked = row.checked;
  box.addEventListener('change', () => {
    if (row.price === null) {
      // Only commit price and checkmark together, never on a cancelled dialog.
      box.checked = false;
      openEditor(index, true);
      return;
    }
    const items = [...list.items];
    items[index] = { ...items[index], checked: box.checked };
    commit({ ...list, items }, false);
  });
  mark.append(icon('check'));
  label.append(box, mark, info);
  if (row.price === null) {
    box.setAttribute('aria-haspopup', 'dialog');
    box.setAttribute('aria-controls', 'editor');
    const details = make('small', 'pending');
    details.append(t.qty + ' ' + row.qty, make('span', 'price-tag', t.checkPrice));
    info.append(name, details);
  } else {
    const measure = row.weigh?.kind==='loose' ? ' kg' : '';
    info.append(name, make('small', '', row.qty + measure + ' × ' + money(row.price)));
    const amount = make('strong', 'subtotal', money(lineAmount(row.qty, row.price)));
    li.classList.toggle('wide', amount.textContent.length > 7);
    label.append(amount);
  }
  if (row.keepQty) info.append(make('small', 'kept-qty', row.weigh ? t.keepQty : t.qtyKept));
  edit.type = 'button';
  edit.setAttribute('aria-label', t.itemEdit + ' · ' + row.name);
  edit.append(icon('pencil'));
  edit.addEventListener('click', () => openEditor(index));
  li.append(label, edit);
  return li;
}

function render() {
  const lang = getLang();
  list = { ...list, items: list.items.map(row=>localItem(row,lang)) };
  $('groceries').replaceChildren(...list.items.map(grocery));
  if (document.activeElement !== $('budget') && $('budget-error').hidden) {
    $('budget').value = list.budget === null ? '' : String(list.budget / 100);
  }
  summarize();
}
function clearMessage() {
  $('action-msg').textContent = '';
  $('plain').hidden = true;
  $('plain').value = '';
}
function checkoutAmount({ total, picked } = totals(list)) {
  const only = !$('partial').hidden && $('picked-only').checked;
  const blocked = total === null && !only;
  $('checkout').disabled = blocked;
  $('checkout-note').hidden = !blocked;
  $('bill-cost').textContent = blocked ? '' : money(only ? picked : total);
  return only;
}
function describeRow(target, row, sums) {
  const name = make('bdi', '', row.name);
  const cap = sums.unpriced === 1 && list.budget !== null && $('budget-error').hidden &&
    list.budget >= sums.subtotal ? list.budget - sums.subtotal : null;
  const [prefix, suffix] = cap === null ? ['', ''] : t.cap.replace('{amount}', money(cap)).split('{item}');
  // The cap applies to the entire row, including every pack or fractional unit.
  target.replaceChildren(prefix, row.qty + ' × ', name, suffix);
}
function summarize() {
  clearMessage();
  const sums = totals(list);
  const { count, total, picked, remaining, balance, subtotal, unpriced = 0 } = sums;
  const n = list.items.length, full = n > 0 && count === n;
  const budgetValid = $('budget-error').hidden;
  const overBudget = budgetValid && list.budget !== null && (total ?? subtotal) > list.budget;
  $('storage-msg').hidden = !problem;
  $('storage-msg').textContent = problem ? t[problem] : '';
  $('undo').hidden = !historyStack.length;
  $('clear').hidden = !n && list.budget === null && budgetValid && problem !== 'storage';
  $('progress').hidden = !n;
  $('progress-label').textContent = full ? t.ready : count + ' / ' + n;
  $('progress-label').classList.toggle('complete', full);
  $('bar').max = n || 1;
  $('bar').value = count;
  $('all').hidden = n === unpriced;
  $('all').textContent = count === n - unpriced ? t.none : unpriced ? t.allPriced : t.all;
  $('add').disabled = n >= billLimits.rows;
  $('empty').hidden = n > 0;
  $('sample').hidden = $('example-msg').hidden = !list.sample;
  const label = unpriced ? t.knownTotal : t.total;
  const amount = unpriced && n === unpriced ? '—' : money(total ?? subtotal);
  $('full-total').textContent = label;
  $('grand').textContent = amount;
  $('grand').classList.toggle('long', amount.length > 7);
  $('grand').classList.toggle('extra-long', amount.length > 10);
  $('summary').classList.toggle('warn', overBudget);
  $('summary').classList.toggle('complete', full);
  $('balance').hidden = balance === null || !budgetValid;
  $('balance').textContent = $('balance').hidden ? '' :
    money(Math.abs(balance)) + ' ' + (balance < 0 ? t.over : t.left);
  const cap = $('cap');
  cap.replaceChildren();
  if (unpriced && overBudget) cap.textContent = t.knownTotal + ' · ' + money(subtotal - list.budget) + ' ' + t.over;
  else if (unpriced === 1 && budgetValid && list.budget !== null) {
    describeRow(cap, list.items.find(row => row.price === null), sums);
  }
  cap.hidden = !cap.textContent;
  // Several unknown prices share one allowance. Do not present the amount
  // as cash left after checkout or assign the entire sum to each item.
  const room = $('allowance');
  room.hidden = unpriced < 2 || !budgetValid || list.budget === null || overBudget;
  room.textContent = room.hidden ? '' : tripWords[getLang()].allowance.replace('{amount}',money(list.budget - subtotal));
  if (unpriced) $('compare').setAttribute('aria-haspopup','dialog');
  else $('compare').removeAttribute('aria-haspopup');
  $('picked').textContent = unpriced && !count ? '—' : money(picked);
  $('remaining-label').textContent = unpriced ? t.pricesToCheck : t.toPick;
  $('remaining').textContent = unpriced ? String(unpriced) : money(remaining);
  const suggestion = budgetValid && balance < 0 ? oneLess(list) : null;
  $('kept').replaceChildren();
  $('revert').hidden = true;
  $('adjustment').hidden = !suggestion;
  $('suggestion').replaceChildren();
  if (suggestion) {
    const row = list.items[suggestion.index];
    $('reduce').textContent = t.apply.replace('{qty}', suggestion.qty);
    $('keep-current').textContent = t.keepCurrent.replace('{qty}', row.qty);
    $('suggestion').append(make('bdi', '', row.name), ' · ' + t.qty + ' ' + row.qty + ' → ' + suggestion.qty,
      make('br'), t.total + ' · ' + money(suggestion.total));
  }
  $('jump').hidden = !n;
  $('jump').classList.toggle('over', overBudget);
  const badge = unpriced ? t.pricesToCheck + ' · ' + unpriced : amount;
  $('jump').querySelector('span').textContent = badge;
  $('jump').setAttribute('aria-label', label + ' ' + amount + (unpriced ? ' · ' + badge : ''));
  $('partial').hidden = count === 0 || full;
  // An incomplete list needs a deliberate choice to send just the basket.
  if (awaitingPrices !== !!unpriced || (unpriced && !count)) $('picked-only').checked = !unpriced;
  awaitingPrices = !!unpriced;
  document.querySelector('.checkout').hidden = !n;
  checkoutAmount(sums);
}

function validateBudget(good) {
  $('budget-error').hidden = good;
  if (good) $('budget').removeAttribute('aria-invalid');
  else $('budget').setAttribute('aria-invalid', 'true');
}
$('budget').addEventListener('focus', () => { beforeBudget = list; });
$('budget').addEventListener('input', () => {
  beforeBudget ??= list;
  try {
    const budget = parseMoney($('budget').value, 'budget');
    list = { ...list, budget };
    validateBudget(true);
    persist();
  } catch {
    // A mistyped decimal must not leave a plausible but wrong balance showing.
    list = { ...list, budget: beforeBudget.budget };
    validateBudget(false);
    persist();
  }
  summarize();
});
$('budget').addEventListener('blur', () => {
  if (beforeBudget) record(beforeBudget);
  beforeBudget = null;
  $('undo').hidden = !historyStack.length;
});
$('budget').addEventListener('keydown', event => {
  if (event.key === 'Enter') $('budget').blur();
});
$('all').addEventListener('click', () => {
  const checked = list.items.some(item => item.price !== null && !item.checked);
  commit({ ...list, items: list.items.map(row => row.price === null ? row : { ...row, checked }) });
});
$('picked-only').addEventListener('change', () => checkoutAmount());
function adjustQuantity(keep) {
  const suggestion = oneLess(list);
  if (!suggestion || !$('budget-error').hidden) return;
  const items = [...list.items];
  const row = items[suggestion.index];
  items[suggestion.index] = keep ? { ...row, keepQty: true } : { ...row, qty: suggestion.qty };
  commit({ ...list, items });
  if (keep) $('kept').append(make('bdi', '', row.name), ' · ' + t.qtyKept);
  $('revert').hidden = false;
  $('revert').focus({ preventScroll: true });
}
$('reduce').addEventListener('click', () => adjustQuantity(false));
$('keep-current').addEventListener('click', () => adjustQuantity(true));
$('revert').addEventListener('click', () => {
  const trigger = $('kept').hasChildNodes() ? $('keep-current') : $('reduce');
  $('undo').click();
  trigger.focus({ preventScroll: true });
});
$('example').addEventListener('click', () => {
  commit(starter());
  $('groceries').querySelector('input')?.focus();
});
$('clear').addEventListener('click', () => {
  if (problem === 'storage') problem = '';
  validateBudget(true);
  $('picked-only').checked = true;
  try { sessionStorage.removeItem(matchKey); } catch { /* Storage unavailable */ }
  commit(emptyList());
  $('add').focus();
});
$('undo').addEventListener('click', () => {
  if (!historyStack.length) return;
  validateBudget(true);
  list = historyStack.pop();
  persist();
  render();
  if ($('undo').hidden) $('add').focus({ preventScroll: true });
});

function clearEditError() {
  $('editor-error').hidden = true;
  for (const input of $('item-form').querySelectorAll('input[aria-invalid]')) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
  $('price').setAttribute('aria-describedby', 'line-amount');
}
function showEditError(field, message) {
  $('editor-error').textContent = message;
  $('editor-error').hidden = false;
  $(field).setAttribute('aria-invalid', 'true');
  $(field).setAttribute('aria-describedby', 'editor-error');
  $(field).focus();
}
function linePreview() {
  // Only whole quantities of two or more are eligible for a reduction.
  let qty;
  try { qty = parseQuantity($('qty').value); } catch { /* Validate on submit. */ }
  $('keep-field').hidden = picking || !Number.isInteger(qty) || qty < 2;
  const blank = !$('price').value.trim();
  $('line-amount').classList.toggle('hint', blank && !picking);
  if (blank && !picking) {
    $('line-amount').textContent = list.items[editing]?.checked ? t.clearPrice : t.priceLater;
    return;
  }
  let amount = '—';
  try {
    const price = parseMoney($('price').value);
    if (qty != null && price !== null) amount = money(lineAmount(qty, price));
  } catch { /* Report a specific error on submit. */ }
  $('line-amount').textContent = t.amount + ' · ' + amount;
}
function openEditor(index, atShelf = false) {
  editing = index;
  picking = atShelf;
  const row = list.items[index];
  $('edit-title').textContent = picking ? t.checkPrice : row ? t.itemEdit : t.add;
  $('remove').hidden = !row || picking;
  $('shelf-item').hidden = !picking;
  if (picking) {
    describeRow($('shelf-item'), row, totals(list));
    $('editor').setAttribute('aria-describedby', 'shelf-item');
  } else {
    $('shelf-item').replaceChildren();
    $('editor').removeAttribute('aria-describedby');
  }
  for (const input of [$('item'), $('qty')]) {
    input.closest('label').hidden = input.disabled = picking;
  }
  $('item').value = row?.name ?? '';
  $('price').value = row && row.price !== null ? String(row.price / 100) : '';
  $('price').placeholder = picking ? '' : t.optional;
  $('price').required = picking;
  $('price').autofocus = picking;
  $('item').autofocus = !picking;
  $('qty').value = row ? String(row.qty) : '1';
  // A price or quantity change in a weighed plan requires a fresh comparison.
  for(const id of ['item','qty','price']) $(id).readOnly=!!row?.weigh;
  $('keep-qty').disabled=!!row?.weigh;
  $('keep-qty').checked = row?.keepQty === true;
  $('save').textContent = picking ? t.saveTick : row ? t.done : t.add;
  clearEditError();
  linePreview();
  if(row?.weigh)$('line-amount').textContent+=' · '+weighReview[getLang()].fixed;
  $('editor').showModal();
  $(picking ? 'price' : 'item').focus();
}
function applyRows(items, index) {
  commit({ ...list, items });
  $('editor').close();
  const next = $('groceries').children[Math.min(index, items.length - 1)];
  (next?.querySelector(picking ? 'input' : '.edit') || $('add')).focus();
}
$('add').addEventListener('click', () => openEditor(-1));
$('cancel').addEventListener('click', () => $('editor').close());
$('remove').addEventListener('click', () => {
  if (editing < 0 || picking) return;
  applyRows(list.items.filter((_, i) => i !== editing), editing);
});
$('item-form').addEventListener('input', () => { clearEditError(); linePreview(); });
$('item-form').addEventListener('submit', event => {
  event.preventDefault();
  clearEditError();
  if(list.items[editing]?.weigh){$('editor').close();return;}
  const name = picking ? list.items[editing].name : $('item').value.trim();
  if (!name) return showEditError('item', t.itemError);
  try {
    const qty = picking ? list.items[editing].qty : parseQuantity($('qty').value);
    const price = parseMoney($('price').value);
    if (qty === null) return showEditError('qty', t.missingQty);
    if (picking && price === null) return showEditError('price', t.missingPrice);
    const items = [...list.items], index = editing < 0 ? items.length : editing;
    const previous = items[index];
    items[index] = { name, qty, price, checked: price !== null && (picking || !!previous?.checked) };
    if (picking ? previous?.keepQty : Number.isInteger(qty) && qty >= 2 && $('keep-qty').checked) {
      items[index].keepQty = true;
    }
    if (previous?.example === true) items[index].example = true;
    if (previous?.name === name && previous.presetKey) items[index].presetKey = previous.presetKey;
    if (previous?.name === name && previous.fromPicker) items[index].fromPicker = true;
    applyRows(items, index);
  } catch (e) {
    if (e.code === 'quantity') showEditError('qty', t.errQty);
    else showEditError('price', e.code === 'large' ? t.errLarge : e.code === 'rows' ? t.errRows : t.errMoney);
  }
});

$('checkout').addEventListener('click', () => {
  clearMessage();
  if (!list.items.length) return;
  try {
    const cart = forBill(list, checkoutAmount());
    if(list.sample)for(const row of cart)row.example=true;
    sessionStorage.setItem('tolu.cart.v1', JSON.stringify(cart));
  } catch (error) { $('action-msg').textContent = error.code === 'unpriced' ? t.needPrices : t.transferError; return; }
  location.assign('/bill/?cart=1&lang=' + getLang());
});
$('share').addEventListener('click', async () => {
  clearMessage();
  const text = listText(list, t);
  try {
    if (navigator.share) await navigator.share({ title: 'Tolu', text });
    else {
      await navigator.clipboard.writeText(text);
      $('action-msg').textContent = t.copied;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
    $('action-msg').textContent = t.fallback;
    $('plain').hidden = false;
    $('plain').value = text;
    $('plain').focus();
    $('plain').select();
  }
});

$('compare').addEventListener('click', event => {
  if (!list.items.some(row => row.price === null) || event.ctrlKey || event.shiftKey || event.metaKey) return;
  event.preventDefault();
  if (!$('budget-error').hidden) { $('budget').focus(); return; }
  const dialog = $('choose-item');
  const error = $('match-error');
  error.hidden = true;
  $('open-items').replaceChildren();
  list.items.forEach((row, index) => {
    if (row.price !== null) return;
    const btn = make('button');
    btn.type = 'button';
    const label = make('bdi');
    describeRow(label, row, totals(list));
    btn.append(label, icon('arrow'));
    btn.onclick = () => {
      try {
        startMatch(sessionStorage, list, index);
        location.assign('/packs/?from=list&lang=' + getLang());
      } catch (e) {
        error.textContent = e.message === 'expired' ? tripWords[getLang()].expired : t.transferError;
        error.hidden = false;
      }
    };
    $('open-items').append(btn);
  });
  dialog.showModal();
});
$('close-choice').onclick = () => $('choose-item').close();
$('choose-item').addEventListener('close',() => {
  $('open-items').replaceChildren();
  $('compare').focus({ preventScroll:true });
});

function reviewChoice(proposal) {
  const dialog = $('revision');
  const rows = (target, items) => {
    $(target).replaceChildren(...items.map(row=>{
      const p = make('p'), saved = localItem(row,getLang());
      p.append(make('bdi','',(row.checked?'✓ ':'')+row.qty+' × '+saved.name),
        row.price === null ? make('span','price-tag',t.checkPrice) :
          make('strong','',money(lineAmount(row.qty,row.price))));
      return p;
    }));
  };
  rows('prior-rows',proposal.previous);
  rows('incoming-rows',proposal.incoming);
  // Replacing an unpriced pack can finish a list that keeping both leaves
  // incomplete. In that case label each projected amount separately.
  const individualLabels = [proposal.replace,proposal.both].some(choice =>
    choice?.items.some(row => row.price === null));
  dialog.querySelector('.projected').hidden = individualLabels;
  const offer = (id,choice) => {
    const button = $(id);
    button.querySelector('small')?.remove();
    button.hidden = !choice;
    button.onclick = null;
    if (!choice) return;
    const { total, subtotal, unpriced } = totals(choice);
    button.querySelector('strong').textContent = money(total ?? subtotal);
    if (individualLabels) button.append(make('small','',
      unpriced ? t.knownTotal + ' · ' + t.pricesToCheck + ' · ' + unpriced : t.total));
    button.onclick = () => {
      commit(choice);
      dialog.close();
      $('undo').focus({preventScroll:true});
    };
  };
  offer('replace-pick',proposal.replace);
  offer('keep-both',proposal.both);
  $('revision-note').textContent = proposal.locked ? t.locked :
    !proposal.replace || !proposal.both ? t.errRows : '';
  if (proposal.shortage) {
    const {amount,unit} = proposal.shortage;
    const words = packWords(getLang());
    $('revision-note').append(make('bdi','',amount + ' ' + words[unit] + ' ' + words.short));
  }
  $('decline-pick').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (document.activeElement === document.body) $('groceries').querySelector('input')?.focus();
    $('prior-rows').replaceChildren();
    $('incoming-rows').replaceChildren();
    $('replace-pick').onclick = $('keep-both').onclick = null;
  }, { once:true });
  dialog.showModal();
}

load();
mountLanguages($('language'), () => { localize(); render(); });
localize();
const start = new URL(location.href);
if (start.searchParams.has('demo')) {
  const demo = start.searchParams.get('demo');
  if (demo === 'trip' && !list.items.length && !problem) commit(starter());
  if (Object.hasOwn(shelfChoices,demo) && !list.items.length && list.budget===null && !problem) {
    commit(familyErrand(getLang(),demo));
  }
  start.searchParams.delete('demo');
  history.replaceState(history.state, '', start);
}
render();
mountAssist($('shopping-note'), {
  kind:'list', notes:shoppingNotes(()=>list),
  onResult(rows) {
    const first=list.items.length;
    commit({ ...list, items:[...list.items,...rows] });
    const start=$('groceries').children[first];
    start.querySelector('input').focus({preventScroll:true});
    start.scrollIntoView({block:'nearest'});
  }
});
document.querySelector('.workspace').inert = false;
if (start.searchParams.get('note') === 'voice') {
  start.searchParams.delete('note');
  history.replaceState(history.state, '', start);
  // This is one fixed Hindi example. A link cannot record or transmit audio.
  if (!problem && !start.searchParams.has('review')) $('shopping-note').querySelector('.tolu-saved-clip')?.click();
}
if (start.searchParams.get('note') === '1') {
  start.searchParams.delete('note');
  history.replaceState(history.state, '', start);
  // The link can open an empty editor. It never reads the clipboard or sends input.
  if (!problem && start.searchParams.get('review')!=='1') $('shopping-note').querySelector('button')?.click();
}
if (['1','item'].includes(start.searchParams.get('review'))) {
  const linked = start.searchParams.get('review') === 'item';
  start.searchParams.delete('review');
  history.replaceState(history.state, '', start);
  try {
    const proposal = linked ? takeReview(sessionStorage,list) : takePending(sessionStorage,list);
    if (proposal && !problem) reviewChoice(proposal);
  } catch (e) { $('action-msg').textContent=e.message==='expired' ? tripWords[getLang()].expired : t.transferError; }
}
window.addEventListener('pagehide', () => {
  if ($('revision').open) $('revision').close();
  if ($('choose-item').open) $('choose-item').close();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted || document.body.hidden) return;
  // Another visit to Pack Picker might have changed this tab's list.
  if (!problem) {
    const previous = JSON.stringify(list);
    load();
    if (JSON.stringify(list) !== previous) {
      historyStack = [];
      validateBudget(true);
      if ($('editor').open) $('editor').close();
    }
  }
  localize();
  render();
});
