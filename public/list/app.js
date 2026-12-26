import { billLimits, lineAmount, parseMoney, parseQuantity } from '../lib/audit.js';
import { getLang, mountLanguages } from '../lib/language.js';
import { checkedList, emptyList, forBill, listText, money, oneLess, readList, takePending, totals, writeList } from '../lib/list.js';
import { listWords, localItem } from './words.js';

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
  $('compare').href = '/packs/?new=1&lang=' + lang;
}

function grocery(row, index) {
  const li = make('li'), label = make('label'), box = make('input'), mark = make('span', 'mark');
  const info = make('span', 'product-info'), name = make('bdi', '', row.name);
  const edit = make('button', 'edit');
  box.type = 'checkbox';
  box.checked = row.checked;
  box.addEventListener('change', () => {
    const items = [...list.items];
    items[index] = { ...items[index], checked: box.checked };
    commit({ ...list, items }, false);
  });
  mark.append(icon('check'));
  info.append(name, make('small', '', row.qty + ' × ' + money(row.price)));
  const amount = make('strong', 'subtotal', money(lineAmount(row.qty, row.price)));
  li.classList.toggle('wide', amount.textContent.length > 7);
  label.append(box, mark, info, amount);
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
function checkoutAmount() {
  const { total, picked } = totals(list);
  const only = !$('partial').hidden && $('picked-only').checked;
  $('bill-cost').textContent = money(only ? picked : total);
  return only;
}
function summarize() {
  clearMessage();
  const { count, total, picked, remaining, balance } = totals(list);
  const n = list.items.length, full = n > 0 && count === n;
  const budgetValid = $('budget-error').hidden;
  $('storage-msg').hidden = !problem;
  $('storage-msg').textContent = problem ? t[problem] : '';
  $('undo').hidden = !historyStack.length;
  $('clear').hidden = !n && list.budget === null && budgetValid && problem !== 'storage';
  $('progress').hidden = !n;
  $('progress-label').textContent = full ? t.ready : count + ' / ' + n;
  $('progress-label').classList.toggle('complete', full);
  $('bar').max = n || 1;
  $('bar').value = count;
  $('all').textContent = full ? t.none : t.all;
  $('add').disabled = n >= billLimits.rows;
  $('empty').hidden = n > 0;
  $('sample').hidden = $('example-msg').hidden = !list.sample;
  $('grand').textContent = money(total);
  $('grand').classList.toggle('long', money(total).length > 7);
  $('grand').classList.toggle('extra-long', money(total).length > 10);
  $('summary').classList.toggle('warn', budgetValid && balance < 0);
  $('summary').classList.toggle('complete', full);
  $('balance').hidden = balance === null || !budgetValid;
  $('balance').textContent = $('balance').hidden ? '' :
    money(Math.abs(balance)) + ' ' + (balance < 0 ? t.over : t.left);
  $('picked').textContent = money(picked);
  $('remaining').textContent = money(remaining);
  const suggestion = budgetValid && balance < 0 ? oneLess(list) : null;
  $('revert').hidden = true;
  $('adjustment').hidden = !suggestion;
  $('suggestion').replaceChildren();
  if (suggestion) {
    const row = list.items[suggestion.index];
    $('suggestion').append(make('bdi', '', row.name), ' · ' + t.qty + ' ' + row.qty + ' → ' + suggestion.qty,
      make('br'), t.total + ' · ' + money(suggestion.total));
  }
  $('jump').hidden = !n;
  $('jump').classList.toggle('over', budgetValid && balance < 0);
  $('jump').querySelector('span').textContent = money(total);
  $('jump').setAttribute('aria-label', t.total + ' ' + money(total));
  $('partial').hidden = count === 0 || full;
  document.querySelector('.checkout').hidden = !n;
  checkoutAmount();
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
  const checked = !list.items.every(item => item.checked);
  commit({ ...list, items: list.items.map(row => ({ ...row, checked })) });
});
$('picked-only').addEventListener('change', checkoutAmount);
$('reduce').addEventListener('click', () => {
  const suggestion = oneLess(list);
  if (!suggestion || !$('budget-error').hidden) return;
  const items = [...list.items];
  items[suggestion.index] = { ...items[suggestion.index], qty: suggestion.qty };
  commit({ ...list, items });
  $('revert').hidden = false;
  $('revert').focus({ preventScroll: true });
});
$('revert').addEventListener('click', () => {
  $('undo').click();
  $('reduce').focus({ preventScroll: true });
});
$('example').addEventListener('click', () => {
  commit(starter());
  $('groceries').querySelector('input')?.focus();
});
$('clear').addEventListener('click', () => {
  if (problem === 'storage') problem = '';
  validateBudget(true);
  $('picked-only').checked = true;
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
  for (const input of $('item-form').querySelectorAll('input')) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}
function showEditError(field, message) {
  $('editor-error').textContent = message;
  $('editor-error').hidden = false;
  $(field).setAttribute('aria-invalid', 'true');
  $(field).setAttribute('aria-describedby', 'editor-error');
  $(field).focus();
}
function linePreview() {
  let amount = '—';
  try {
    const qty = parseQuantity($('qty').value), price = parseMoney($('price').value);
    if (qty !== null && price !== null) amount = money(lineAmount(qty, price));
  } catch { /* Report a specific error on submit. */ }
  $('line-amount').textContent = t.amount + ' · ' + amount;
}
function openEditor(index) {
  editing = index;
  const row = list.items[index];
  $('edit-title').textContent = row ? t.itemEdit : t.add;
  $('remove').hidden = !row;
  $('item').value = row?.name ?? '';
  $('price').value = row ? String(row.price / 100) : '';
  $('qty').value = row ? String(row.qty) : '1';
  $('save').textContent = row ? t.done : t.add;
  clearEditError();
  linePreview();
  $('editor').showModal();
}
function applyRows(items, index) {
  commit({ ...list, items });
  $('editor').close();
  const next = $('groceries').children[Math.min(index, items.length - 1)];
  (next?.querySelector('.edit') || $('add')).focus();
}
$('add').addEventListener('click', () => openEditor(-1));
$('cancel').addEventListener('click', () => $('editor').close());
$('remove').addEventListener('click', () => {
  if (editing < 0) return;
  applyRows(list.items.filter((_, i) => i !== editing), editing);
});
$('item-form').addEventListener('input', () => { clearEditError(); linePreview(); });
$('item-form').addEventListener('submit', event => {
  event.preventDefault();
  clearEditError();
  const name = $('item').value.trim();
  if (!name) return showEditError('item', t.itemError);
  try {
    const qty = parseQuantity($('qty').value), price = parseMoney($('price').value);
    if (qty === null) return showEditError('qty', t.missingQty);
    if (price === null) return showEditError('price', t.missingPrice);
    const items = [...list.items], index = editing < 0 ? items.length : editing;
    const previous = items[index];
    items[index] = { name, qty, price, checked: !!previous?.checked };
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
    sessionStorage.setItem('tolu.cart.v1', JSON.stringify(cart));
  } catch { $('action-msg').textContent = t.transferError; return; }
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

function reviewChoice(proposal) {
  const dialog = $('revision');
  const rows = (target, items) => {
    $(target).replaceChildren(...items.map(row=>{
      const p = make('p'), saved = localItem(row,getLang());
      p.append(make('bdi','',(row.checked?'✓ ':'')+row.qty+' × '+saved.name),
        make('strong','',money(lineAmount(row.qty,row.price))));
      return p;
    }));
  };
  rows('prior-rows',proposal.previous);
  rows('incoming-rows',proposal.incoming);
  const offer = (id,choice) => {
    const button = $(id);
    button.hidden = !choice;
    button.onclick = null;
    if (!choice) return;
    button.querySelector('strong').textContent = money(totals(choice).total);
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
  if (start.searchParams.get('demo') === 'trip' && !list.items.length && !problem) commit(starter());
  start.searchParams.delete('demo');
  history.replaceState(history.state, '', start);
}
render();
document.querySelector('.workspace').inert = false;
if (start.searchParams.get('review') === '1') {
  start.searchParams.delete('review');
  history.replaceState(history.state, '', start);
  try {
    const proposal = takePending(sessionStorage,list);
    if (proposal && !problem) reviewChoice(proposal);
  } catch { $('action-msg').textContent=t.transferError; }
}
window.addEventListener('pagehide', () => {
  if ($('revision').open) $('revision').close();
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
