import { checkExample } from '../lib/check-example.js';
import { paperReading } from './paper.js';
import { helpWords } from '../lib/help-words.js';
import { replayWords } from './replay-words.js';
import { audit, keyFor, BillError, billLimits, rowAmount, parseRoundOff, parseMoney, parseQuantity, matchChoices } from '../lib/audit.js';
import { getLang, mountLanguages } from '../lib/language.js';
import { mountAssist, bindSpeech } from '../lib/assist.js';
import { words } from './words.js';
import { receiptCheck, pendingCheck, compareTotals } from './confirmation.js';
import { cashierView, mountCashier } from './cashier.js';
import { listWords } from '../list/words.js';

const $ = id => document.getElementById(id);
const field = path => document.querySelector('[data-path="' + path + '"]');
const workspace = document.querySelector('.workspace');
const keys = ['name', 'qty', 'price'];
const adjustments = ['total', 'fees', 'discount', 'roundOff'];
const currency = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const savedKey = 'tolu.bill.v1', cartKey = 'tolu.cart.v1';
const url = new URL(location.href);
const mobile = () => matchMedia('(max-width: 820px)').matches;
const clone = data => JSON.parse(JSON.stringify(data));
const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
};
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}
function money(paise, signed = false) {
  if (paise == null) return '—';
  const value = Math.abs(paise), fraction = value % 100;
  return (paise < 0 ? '−' : signed && paise > 0 ? '+' : '') + '₹' +
    currency.format(Math.floor(value / 100)) + (fraction ? '.' + String(fraction).padStart(2, '0') : '');
}
function asRupees(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= billLimits.paise ?
    String(value / 100) : '';
}
// "3 for ₹100" has no exact price per unit. Keep independent fields so
// switching the basis can never silently reinterpret ₹100 as ₹100 each.
function rawRows(rows) {
  return rows.map(row => {
    const value = {
      name: typeof row?.name === 'string' ? row.name.slice(0, billLimits.name) : '',
      qty: Number.isFinite(row?.qty) ? String(row.qty) : '',
      price: asRupees(row?.price)
    };
    if (row?.basis === 'line') return {...value, basis:'line', price:asRupees(row.lineAmount)};
    if (row?.basis === 'review') return {...value, basis:'review', price:'',
      readings:{each:value.price,line:asRupees(row.lineAmount)}};
    return value;
  });
}
function parsedItem(row, path) {
  const qty = parseQuantity(row.qty, path+'.qty');
  if (qty == null) throw new BillError('missingQty', path+'.qty');
  if (row.basis === 'review') throw new BillError('basis', path+'.price');
  const value = parseMoney(row.price, path+'.price'), line = row.basis === 'line';
  if (value == null) throw new BillError(line ? 'missingLine' : 'missingPrice', path+'.price');
  return { name:row.name.trim(), qty, match:row.match,
    ...(line ? { basis:'line', price:null, lineAmount:value } : { price:value }) };
}
function chooseBasis(index, next) {
  const item = state.items[index], old = item.basis ?? 'each';
  if (next === old) return;
  remember();
  const readings = item.readings ?? {};
  if (old !== 'review') readings[old] = item.price;
  item.price = readings[next] ?? '';
  item.basis = next;
  item.readings = readings;
  state.linesVerified = false;
  const row = $('items').children[index];
  row.querySelector('.price').value = item.price;
  onEdit();
  row.querySelector('.price').focus();
}
function basisControl(index) {
  const group = node('div',null,'basis-control');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',t.receipt+' '+(index+1)+' · '+t.mode);
  const hint = node('small',null,'basis-hint');
  hint.id = 'basis-hint-'+index;
  group.append(hint);
  for (const mode of ['each','line']) {
    const button = node('button',null,'basis-option');
    button.type = 'button';
    button.dataset.basis = mode;
    button.addEventListener('click',()=>chooseBasis(index,mode));
    group.append(button);
  }
  return group;
}
function describeBasis(item,row,index) {
  const basis = item.basis ?? 'each', pending = basis === 'review';
  const control = row.querySelector('.basis-control'), hint=control.querySelector('small');
  const input = row.querySelector('.price');
  const label = basis === 'line' ? t.line : pending ? t.pricing : t.each;
  const caption = row.querySelector('.mobile-price');
  if (caption.textContent !== label) caption.textContent = label;
  input.setAttribute('aria-label',t.receipt+' '+(index+1)+' · '+label);
  input.disabled = pending;
  input.placeholder = pending ? '—' : '0.00';
  let qty = null;
  try { qty=parseQuantity(item.qty); } catch { /* Editing. */ }
  control.hidden = basis === 'each' && !item.readings && (qty == null || qty === 1);
  if (control.hidden) return;
  control.classList.toggle('choose-price',pending);
  hint.hidden = basis === 'each';
  hint.textContent = pending ? t.basis : t.totalHint;
  for (const b of control.querySelectorAll('button')) {
    const k=b.dataset.basis;
    b.setAttribute('aria-pressed',String(basis===k));
    const saved = k===basis ? '' : item.readings?.[k];
    let amount = '';
    if (saved) {
      try { amount = money(parseMoney(saved)); } catch { /* An unfinished field has no amount. */ }
    }
    b.textContent = !amount ? t[k] : k==='each' ? helpWords(lang).each.replace('{price}',amount) :
      replayWords[lang].totalLine+' · '+amount;
    if (pending) b.setAttribute('aria-describedby',hint.id);
    else b.removeAttribute('aria-describedby');
  }
}
const empty = () => ({ name: '', qty: '1', price: '' });
const clean = () => ({
  items: [empty()], expected: [], total: '', fees: '', discount: '', roundOff: '',
  source: 'manual', checked: false, sampleEdited: false, copied:false, linesVerified:false
});
const sample = () => ({
  ...clean(), source: 'sample', checked: true, exampleCart:true,
  items: [{ name: 'Atta 5 kg', qty: '1', price: '278' }, { name: 'Atta 2 kg', qty: '2', price: '119' }],
  expected: [{ name: 'Atta 5 kg', qty: '1', price: '278' }, { name: 'Atta 2 kg', qty: '1', price: '119' }],
  total: '516'
});

function milkSample(){
  const w=listWords(lang), name=w.milk+' 500 '+w.ml;
  return {
    ...clean(), source:'sample', checked:true, example:'milk', exampleCart:true,
    items:[{name,qty:'1',price:'25'}, {name,qty:'1',price:'37'}],
    expected:[{name,qty:'2',price:'31'}],
    total:'62'
  };
}

function draftState(data) {
  return {
    ...clean(), source: 'assist', items: data.items.length ? rawRows(data.items) : [empty()],
    total: asRupees(data.total), fees: asRupees(data.fees), discount: asRupees(data.discount),
    roundOff: data.roundOff ? (data.roundOff < 0 ? '−' : '+') + asRupees(Math.abs(data.roundOff)) : ''
  };
}
const paperSample = () => ({...draftState(paperReading),source:'sample',example:'paper'});
const hasPaper = () => state.source==='sample' && state.example==='paper';
function paperCaption() {
  const w = replayWords[lang];
  $('paper').querySelector('summary span').textContent = $('paper').open ? w.hide : w.source;
}
function paperLabels() {
  const w = replayWords[lang];
  $('try-paper').querySelector('span').textContent=w.title;
  $('paper').querySelector('summary strong').textContent=w.saved;
  $('paper').querySelector('p').textContent=w.descrip;
  $('paper-photo').alt = w.receiptAlt;
  $('paper').querySelector('a').setAttribute('aria-label',w.receiptAlt);
  $('paper-text').textContent=w.receiptAlt;
  paperCaption();
}
// The reference is above the form on narrow screens. Keep it first for
// keyboard navigation too, including after a change of orientation.
const compactPaper = matchMedia('(max-width: 820px)');
function placePaper() {
  const paper=$('paper'), active=paper.contains(document.activeElement) ? document.activeElement : null;
  if (compactPaper.matches) workspace.prepend(paper);
  else $('answer').after(paper);
  active?.focus({preventScroll:true});
}
compactPaper.addEventListener('change',placePaper);
placePaper();
function renderPaper() {
  const active=hasPaper();
  $('try-paper').hidden=hasChanges() || state.source!=='manual';
  $('paper').hidden=!active;
  workspace.classList.toggle('show-paper',active);
  if (active && !$('paper-photo').hasAttribute('src')) {
    $('paper-photo').src='/assets/bill-179.jpg';
  }
}
$('paper').addEventListener('toggle',paperCaption);
$('paper-photo').addEventListener('error',()=>{
  $('paper-photo').hidden=true;
  $('paper').querySelector('a').removeAttribute('href');
  $('paper-text').removeAttribute('aria-hidden');
});
$('try-paper').addEventListener('click',()=>{
  if (hasChanges()) remember();
  state=paperSample();
  $('paper').open=true;
  showNotice('');
  redraw();
  $('paper').querySelector('summary').focus({preventScroll:true});
  $('paper').scrollIntoView({block:'nearest'});
});

let lang = getLang(), t = words(lang);
let state = clean(), undo = [], last = null, previousSpeech = '';
let notice = '', hasStorage = true, readyToCheck = false;

function showNotice(code) {
  notice = code;
  $('notice').textContent = t[code] ?? '';
  $('notice').hidden = !code;
}
function safeState(value) {
  const valid = row => row && (row.basis == null || ['each','line','review'].includes(row.basis)) &&
    (row.readings == null || ['each','line'].every(k=>row.readings[k] == null ||
      typeof row.readings[k] === 'string' && row.readings[k].length <= 16)) && keys.every(k => typeof row[k] === 'string' && row[k].length <= (k === 'name' ? 80 : 16));
  return value && ['manual', 'sample', 'assist', 'cart'].includes(value.source) &&
    ['items', 'expected'].every(k => Array.isArray(value[k]) && value[k].length <= billLimits.rows && value[k].every(valid)) &&
    value.items.length > 0 && adjustments.every(k => typeof value[k] === 'string' && value[k].length <= 16);
}
function restore() {
  const navigation = performance.getEntriesByType('navigation')[0]?.type;
  const explicit = ['atta','milk','paper'].includes(url.searchParams.get('demo')) || url.searchParams.get('cart') === '1';
  try {
    const saved = JSON.parse(sessionStorage.getItem(savedKey));
    if (saved && typeof saved === 'object' && saved.roundOff == null) saved.roundOff='';
    if (safeState(saved)) {
      // Older sessions did not record if planned rows were copied. Ask the
      // shopper before treating a resumed checkout as line-verified.
      if (typeof saved.copied!=='boolean') {
        saved.copied=!!(saved.expected.length && saved.items.some(nonempty) &&
          (saved.source==='cart' || JSON.stringify(saved.items)===JSON.stringify(saved.expected)));
        saved.linesVerified=false;
      }
      if (saved.source==='sample' && saved.expected.length) saved.exampleCart=true;
      if (saved.exampleCart && saved.copied && saved.exampleReceipt==null) saved.exampleReceipt=true;
      // Header navigation resumes the current receipt. A new example or
      // checkout replaces it, but the shopper can undo that switch.
      if (!explicit || navigation === 'reload' || navigation === 'back_forward') {
        state = saved;
        return;
      }
      undo.push(saved);
    }
  } catch { /* The manual form also works without storage. */ }
  if (url.searchParams.get('demo') === 'paper') state = paperSample();
  else if (url.searchParams.get('demo') === 'milk') state = milkSample();
  else if (url.searchParams.get('demo') === 'atta') state = sample();
  else if (url.searchParams.get('cart') === '1') {
    try {
      const cart = JSON.parse(sessionStorage.getItem(cartKey));
      if (!Array.isArray(cart) || !cart.length || cart.length > billLimits.rows) throw new Error('empty');
      audit({ items: cart, expected: cart });
      state.expected = rawRows(cart);
      state.source = 'cart';
      state.exampleCart = cart.some(row=>row.example===true);
    } catch {
      if (undo.length) state = undo.pop();
      showNotice('unavailable');
    }
  }
}
function persist() {
  if (!hasStorage) return;
  try {
    if (hasChanges()) sessionStorage.setItem(savedKey, JSON.stringify(state));
    else sessionStorage.removeItem(savedKey);
  } catch {
    hasStorage = false;
    if (!notice && hasChanges()) showNotice('noStorage');
  }
}
function remember() {
  undo = [...undo.slice(-9), clone(state)];
}
function nonempty(row) {
  return Boolean(row.name.trim() || row.readings || row.basis === 'line' || row.price.trim() || (row.qty.trim() && row.qty.trim() !== '1'));
}
function hasChanges() {
  return state.items.length > 1 || state.items.some(nonempty) || state.expected.length > 0 ||
    adjustments.some(k => state[k] !== '');
}
function switchPanel(which, open) {
  const [id, toggle] = which === 'expected' ? ['plan-edit', 'plan-toggle'] : ['extras', 'extras-toggle'];
  $(id).hidden = !open;
  $(toggle).setAttribute('aria-expanded', String(open));
  if (which === 'expected') $('plan-summary').hidden = open;
}
function hydrateRow(section, data, index) {
  const row = $('row').content.firstElementChild.cloneNode(true);
  row.querySelector('.mobile-qty').textContent = t.qty;
  row.querySelector('.mobile-price').textContent = t.each;
  const area = section === 'items' ? t.receipt : t.plan;
  for (const key of keys) {
    const input = row.querySelector('.' + key);
    input.value = data[key];
    input.dataset.path = section + '.' + index + '.' + key;
    input.setAttribute('aria-label', area + ' ' + (index + 1) + ' · ' + t[{ name: 'item', qty: 'qty', price: 'each' }[key]]);
    if (key === 'name') {
      input.placeholder = t.placeholder;
      if (section === 'items') input.setAttribute('list', 'suggestions');
    }
    if (key === 'qty') input.placeholder = '1';
  }
  if (section === 'items') {
    row.append(basisControl(index));
    if (state.source === 'assist') {
      const notice=node('span',replayWords[lang].duplicate,'duplicate-note');
      notice.hidden=true;
      row.append(notice);
    }
  }
  const remove = row.querySelector('.remove');
  remove.setAttribute('aria-label', t.remove + ' ' + (index + 1) + ' · ' + area);
  remove.title = t.remove;
  remove.addEventListener('click', () => {
    remember();
    state[section].splice(index, 1);
    if(section==='items') state.linesVerified=false;
    if (!state[section].length) {
      if (section === 'items') state.items.push(empty());
      else switchPanel('expected', false);
    }
    drawRows(section);
    if (section === 'expected') suggestions();
    onEdit(section);
    const next = field(section + '.' + Math.min(index, state[section].length - 1) + '.name');
    (next ?? $('plan-toggle')).focus();
  });
  return row;
}
function drawRows(section) {
  $(section).replaceChildren(...state[section].map((data, i) => hydrateRow(section, data, i)));
}
function suggestions() {
  const names = new Set(state.expected.map(row => row.name.trim()).filter(Boolean));
  $('suggestions').replaceChildren(...[...names].map(name => node('option', name)));
}
function add(section) {
  if (state[section].length >= billLimits.rows) {
    report(new BillError('rows', section)); return;
  }
  remember();
  const index = state[section].length;
  state[section].push(empty());
  if(section==='items')state.linesVerified=false;
  $(section).append(hydrateRow(section, state[section][index], index));
  onEdit(section);
  field(section + '.' + index + '.name').focus();
}
function readRows(section) {
  return state[section].map((row, index) => parsedItem(row,section+'.'+index));
}
function compute() {
  const items = readRows('items'), expected = readRows('expected');
  return audit({
    items, expected, total: parseMoney(state.total, 'total'),
    fees: parseMoney(state.fees, 'fees') ?? 0, discount: parseMoney(state.discount, 'discount') ?? 0,
    roundOff: parseRoundOff(state.roundOff) ?? 0
  });
}
function resetErrors() {
  $('error').hidden = true;
  $('plan-error').hidden = true;
  document.querySelectorAll('[data-path][aria-invalid]').forEach(input => {
    input.removeAttribute('aria-invalid');
    if(input.id==='roundOff') input.setAttribute('aria-describedby','round-help');
    else input.removeAttribute('aria-describedby');
  });
}
function report(error) {
  const path = error.field ?? 'items';
  const planned = path.startsWith('expected');
  if (planned) switchPanel('expected', true);
  if (path === 'fees' || path === 'discount' || path === 'roundOff') switchPanel('extras', true);
  const box = $(planned ? 'plan-error' : 'error');
  const code = error.code ?? 'missing';
  box.textContent = path === 'roundOff' && code === 'money' ? t.roundError :
    t['err' + code[0].toUpperCase() + code.slice(1)] ?? t[code] ?? t.errMissing;
  box.hidden = false;
  const input = field(path);
  if (input?.disabled && code === 'basis') {
    input.closest('.shopping-line').querySelector('.basis-option').focus();
  } else if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', box.id);
    input.focus();
  } else box.scrollIntoView({ block: 'nearest' });
}
function renderAmounts() {
  const seen = new Set();
  $('price-heading').textContent = state.items.some(item=>item.basis==='review'||item.basis==='line') ? t.pricing : t.each;
  for (let i = 0; i < state.items.length; i++) {
    const item = state.items[i];
    let value = null;
    const row = $('items').children[i];
    const duplicate = row.querySelector('.duplicate-note');
    if (duplicate) {
      const label = keyFor(item.name);
      duplicate.hidden = !label || !seen.has(label);
      if (label) seen.add(label);
    }
    describeBasis(item,row,i);
    try { value = rowAmount(parsedItem(item,'items.'+i)); } catch { /* A partial entry has no amount. */ }
    $('items').children[i].querySelector('output').textContent = money(value);
  }
}
function renderPlan() {
  const list = $('plan-summary');
  list.replaceChildren();
  $('plan-total').textContent = '';
  $('plan-action').textContent = state.expected.length ? t.editPlan : t.addPlan;
  $('copy-plan').hidden = true;
  if (!state.expected.length) {
    list.textContent = t.noPlan;
    return;
  }
  try {
    const items = readRows('expected');
    const amount = audit({ items, expected: items }).calculated;
    $('plan-total').textContent = money(amount);
    $('copy-plan').hidden = state.items.some(nonempty);
    for (const row of items) {
      const line = node('div', null, 'plan-line');
      line.append(node('span', row.qty + ' × ' + row.name), node('span', money(rowAmount(row))));
      list.append(line);
    }
  } catch (error) {
    if (!(error instanceof BillError)) throw error;
    list.textContent = t.errMissing;
  }
}
function metric(label, value) {
  const row = node('div');
  row.append(node('dt', label), node('dd', money(value)));
  return row;
}
function locate(section, index, key) {
  if (section === 'expected') switchPanel(section, true);
  const input = field(section + '.' + index + '.' + key);
  if (!input) return;
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center' });
  input.select();
}
function linkLabels(index, name) {
  remember();
  if (name) state.items[index].match = name;
  else delete state.items[index].match;
  onEdit();
  $('answer').focus({ preventScroll: true });
}
function matchControl(index) {
  const row = state.items[index];
  const { choices, suggested } = matchChoices(row, readRows('expected'));
  const container = node('div', null, 'match-choice');
  if (suggested) {
    const oneTap = node('button', t.sameItem + '  ' + suggested, 'match-suggestion');
    oneTap.type = 'button';
    oneTap.addEventListener('click', () => linkLabels(index, suggested));
    container.append(oneTap);
  }
  if (!suggested || choices.length > 1) {
    const picker = node('select');
    picker.setAttribute('aria-label', t.link + ' ' + row.name);
    picker.append(new Option(t.link, ''), ...choices.map(name => new Option(name, name)));
    picker.addEventListener('change', () => { if (picker.value) linkLabels(index, picker.value); });
    container.append(picker);
  }
  return container;
}
// A weighted line can contain a whole number of kilos. Its quantity is
// still a weight, so suppress packet-count speech and cashier shortcuts.
function byWeight(diff) {
  return !!diff && (/\/kg\s*$/iu.test(diff.name) ||
    diff.plannedLines?.some(i=>/\/kg\s*$/iu.test(state.expected[i]?.name)));
}
function itemChange(diff) {
  const unit=byWeight(diff)?' kg':'';
  const button = node('button', null, 'change');
  button.type = 'button';
  const top = node('span', null, 'change-text');
  let explanation;
  if (diff.billedRates) {
    const showRates=rows=>rows.map(r=>r.qty+unit+' × '+money(r.price)).join(' + ');
    explanation = t.planned + ' ' + showRates(diff.plannedRates) + ' · ' +
      t.billed + ' ' + showRates(diff.billedRates);
  } else if (diff.kind === 'rounding') {
    explanation = t.rounding + ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
  } else if (diff.kind === 'amount') {
    explanation = t.change + ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
  } else if (diff.kind === 'price') {
    explanation = t.price + ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
  } else if (diff.kind === 'unplanned' || diff.kind === 'missing') {
    explanation = t[diff.kind] + ' · ' + t.qty + ' ' + (diff.quantity || diff.plannedQty) + unit;
  } else {
    explanation = t.planned + ' ' + diff.plannedQty + unit + ' · ' + t.billed + ' ' + diff.quantity + unit;
    const prices = (lines, rows) => [...new Set(lines.map(index => parseMoney(rows[index].price)))].sort((a,b) => a-b);
    const before = prices(diff.plannedLines, state.expected), after = prices(diff.billedLines, state.items);
    const span = values => values.length === 1 ? money(values[0]) : money(values[0]) + '–' + money(values.at(-1));
    if (diff.lineBased) {
      explanation += ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
    } else if (span(before) !== span(after)) {
      explanation += ' · ' + t.price + ' ' + span(before) + ' → ' + span(after);
    }
  }
  top.append(node('bdi', diff.name));
  if (diff.kind !== 'rates') top.append(node('span', money(diff.delta, true), diff.delta > 0 ? 'positive' : ''));
  const meta = node('span', explanation, 'change-meta');
  meta.append(icon('arrow'));
  button.append(top, meta);
  button.addEventListener('click', () => {
    if (!diff.billedLines.length) locate('expected', diff.plannedLines[0], 'name');
    else locate('items', diff.billedLines[0], ['price','rates','rounding','amount'].includes(diff.kind) ? 'price' : diff.kind === 'unplanned' ? 'name' : 'qty');
  });
  if (diff.kind !== 'unplanned') return button;
  const group = node('div', null, 'unmatched');
  group.append(button, matchControl(diff.billedLines[0]));
  return group;
}
function renderChanges(result) {
  const host = $('changes'), changes = result.differences.map(itemChange);
  for (const repeat of result.repeats) {
    const button = node('button', repeat.name + ' · ' + t.repeat, 'repeat');
    button.type = 'button';
    button.addEventListener('click', () => locate('items', repeat.lines[0], 'qty'));
    changes.push(button);
  }
  const adjustment = result.fees - result.discount + result.roundOff;
  if (result.expected != null && adjustment) {
    const extra = node('button', t.adjustments + '  ' + money(adjustment, true), 'repeat');
    extra.type = 'button';
    extra.addEventListener('click', () => {
      switchPanel('extras', true);
      $(result.roundOff ? 'roundOff' : result.fees > result.discount ? 'fees' : 'discount').focus();
    });
    changes.push(extra);
  }
  host.replaceChildren(...changes.slice(0, 3));
  if (changes.length > 3) {
    const more = node('details');
    more.append(node('summary', t.showAll + ' (' + changes.length + ')'), ...changes.slice(3));
    host.append(more);
  }
  $('linked').replaceChildren(...result.links.map(link => {
    const row = node('div', null, 'confirmed');
    const undoLink = node('button', t.unlink, 'link');
    undoLink.type = 'button';
    undoLink.addEventListener('click', () => linkLabels(link.index, null));
    row.append(node('span', link.printed + ' → ' + link.planned), undoLink);
    return row;
  }));
  $('name-hint').hidden = !result.differences.some(d => ['missing', 'unplanned'].includes(d.kind));
}
function presentComparison(result) {
  const { amount, tone, meaning, baseline, label }=compareTotals(result);
  $('answer').dataset.tone=tone;
  $('figure').textContent=money(amount);
  $('figure').classList.toggle('long',money(amount).length>6);
  $('meaning').textContent=meaning==='equal'?t.matches:t[meaning];
  $('breakdown').replaceChildren(metric(t[label],baseline),metric(t.printed,result.total));
  $('finding').hidden=false;
  $('finding').textContent=receiptCheck[lang][2];
  $('changes').replaceChildren();
  $('linked').replaceChildren();
  $('name-hint').hidden=true;
}
function present(result) {
  const { total, calculated, expected, mathDelta, planDelta, differences, repeats } = result;
  const mathOff = mathDelta !== 0;
  const largeRound = Math.abs(result.roundOff) > 100;
  const mismatch = largeRound || mathOff || planDelta > 0 || differences.length || repeats.length;
  $('answer').dataset.tone = mismatch ? 'review' : 'good';
  let amount = total, meaning = 'matches';
  if (mathOff) {
    amount = Math.abs(mathDelta);
    meaning = mathDelta > 0 ? 'higher' : 'lower';
  } else if (planDelta) {
    amount = Math.abs(planDelta);
    meaning = planDelta > 0 ? 'more' : 'less';
  } else if (expected !== null) {
    const costOnly=differences.length && differences.every(d=>['rates','price','amount','rounding'].includes(d.kind));
    const byLine=differences.some(d=>d.kind==='amount'||d.kind==='rounding');
    meaning=costOnly ? byLine ? 'differentLines' : 'samePricesTotal' : differences.length?'same':'equal';
  }
  if (largeRound && !mathOff && !planDelta && !differences.length) meaning='checkRound';
  $('figure').textContent = money(amount);
  $('figure').classList.toggle('long', money(amount).length > 6);
  $('meaning').textContent = t[meaning];
  const comparePlan = expected !== null && !mathOff;
  $('breakdown').replaceChildren(
    metric(comparePlan ? t.planned : t.calculated, comparePlan ? expected : calculated),
    metric(t.printed, total)
  );
  const finding = $('finding');
  finding.replaceChildren();
  finding.hidden = !mathOff && expected === null && !repeats.length && !result.hasLineAmounts && !result.roundOff;
  if (!mathOff && !largeRound) finding.append(icon('tick'));
  const description = node('span', mathOff ? t.mathOff : t.mathOK);
  if (mathOff && expected != null) description.append(' ' + t.planned + ' ' + money(expected) + '.');
  if (result.roundOff) description.append(' '+t.round.replace(/,?\s*₹$/u,'')+' '+money(result.roundOff,true)+'.');
  if (largeRound) description.append(' '+t.largeRound);
  if (result.hasLineAmounts) description.append(' '+t.unknownRate);
  finding.append(description);
  renderChanges(result);
}
function speechNumbers(value) {
  const { total, calculated, expected, differences } = value;
  const detail = { total, calculated, expected };
  // A single matched row can be identified without sending the item name.
  // Avoid attributing changes to a row when several lines are grouped.
  const change = !value.hasLineAmounts && Math.abs(value.roundOff)<=100 && differences.length === 1 ? differences[0] : null;
  if(byWeight(change))return detail;
  if (total === calculated && expected != null &&
      (change?.kind === 'extra' || change?.kind === 'fewer') &&
      change.billedLines.length === 1 && change.plannedLines.length === 1 &&
      Number.isInteger(change.quantity) && Number.isInteger(change.plannedQty)) {
    detail.quantityChange = {
      line: change.billedLines[0] + 1, planned: change.plannedQty, billed: change.quantity
    };
  }
  if (total === calculated && expected != null && change?.kind === 'rates' &&
      change.plannedRates.length === 1 && change.plannedRates[0].qty === 2 &&
      change.billedRates.length === 2 && change.billedRates.every(r=>r.qty === 1)) {
    const [low, high] = change.billedRates;
    detail.splitPrices = {planned:change.plannedRates[0].price,low:low.price,high:high.price};
  }
  return detail;
}
function publishSpeech(value) {
  const detail = value ? speechNumbers(value) : null;
  const key = lang + JSON.stringify(detail);
  if (key === previousSpeech) return;
  previousSpeech = key;
  document.dispatchEvent(new CustomEvent('tolu:bill', { detail }));
}
function refresh() {
  // A receipt and a planned basket are independent sources. A fresh scan
  // cannot certify the plan, and removing the plan cannot certify its copy.
  if (!state.expected.length) {
    delete state.exampleCart;
    delete state.verifiedCart;
  }
  const cart = state.exampleCart === true, receipt = state.exampleReceipt === true;
  const example = state.source === 'sample' || (cart && !state.verifiedCart) || (receipt && !state.verifiedReceipt);
  $('sample-check').hidden = state.source === 'sample' || !(cart || receipt);
  $('sample-sources').textContent = [t.sample,cart && t.plan,receipt && t.receipt].filter(Boolean).join(' · ');
  $('sample-confirm').textContent = checkExample[lang][1];
  $('example-verified').checked = !example && (cart || receipt);
  $('badge').hidden = !example && state.source !== 'assist';
  $('badge').textContent = example ? t.sample : t.draft;
  $('outcome-badge').hidden = !example;
  $('outcome-badge').textContent = t.sample;
  $('review').hidden = state.source !== 'assist' || state.checked;
  $('undo').hidden = !undo.length;
  $('clear').hidden = !hasChanges();
  $('example').hidden = state.source === 'sample' && !state.sampleEdited;
  $('example').querySelector('span').textContent = state.source === 'sample' ? t.reset : t.try;
  renderPaper();
  renderPlan();
  renderAmounts();
  last = null;
  try { last = compute(); } catch { /* Surface errors when the user asks for a check. */ }
  $('estimate').textContent = money(last?.calculated);
  try { $('round-alert').hidden = !(Math.abs(parseRoundOff(state.roundOff))>100); }
  catch { $('round-alert').hidden = true; }
  $('roundOff').setAttribute('aria-describedby',$('round-alert').hidden?'round-help':'round-help round-alert');
  const display = state.checked && last?.total != null;
  const pending=pendingCheck(state);
  $('copy-check').hidden=!state.copied;
  $('lines-verified').checked=state.linesVerified===true;
  $('copied-label').textContent=receiptCheck[lang][0];
  $('confirm-label').textContent=receiptCheck[lang][1];
  $('check').querySelector('span').textContent=pending?receiptCheck[lang][3]:t.check;
  $('speak').hidden=pending;
  $('welcome').hidden = display;
  $('details').hidden = !display;
  $('answer').setAttribute('aria-labelledby', display ? 'verdict' : 'welcome-title');
  workspace.classList.toggle('checked', state.checked);
  if (display && pending) presentComparison(last);
  else if (display) present(last);
  else {
    delete $('answer').dataset.tone;
    const fromCart = state.expected.length && !state.items.some(nonempty);
    $('welcome-title').textContent = fromCart ? t.ready : t.welcome;
    $('welcome-text').textContent = fromCart ? t.readyText : t.welcomeText;
  }
  publishSpeech(display && !pending ? last : null);
  setCashier(display && !pending && Math.abs(last.roundOff)<=100 && !last?.differences.some(byWeight) ? cashierView(last) : null, lang, example);
  if (readyToCheck) persist();
}
function onEdit(section='items') {
  resetErrors();
  if (section==='expected') delete state.verifiedCart;
  else delete state.verifiedReceipt;
  // A deleted or renamed plan item invalidates earlier confirmations.
  const plannedNames = new Set(state.expected.map(row => row.name.trim()));
  for (const row of state.items) if (row.match && !plannedNames.has(row.match)) delete row.match;
  if (state.source === 'sample') state.sampleEdited = true;
  refresh();
}
function redraw(resetPanels = true) {
  resetErrors();
  for (const k of adjustments) $(k).value = state[k];
  if (resetPanels) {
    switchPanel('extras', Boolean(state.fees || state.discount || state.roundOff));
    switchPanel('expected', false);
  }
  drawRows('items');
  drawRows('expected');
  suggestions();
  refresh();
}
function goToAnswer() {
  $('answer').focus({ preventScroll: true });
  const box = $('answer').getBoundingClientRect();
  if (mobile() || box.y < 0 || box.y > innerHeight * .45) $('answer').scrollIntoView({ block: 'start' });
}
function translate(nextLang) {
  lang = nextLang;
  t = words(lang);
  paperLabels();
  document.documentElement.lang = (lang === 'od' ? 'or' : lang) + '-IN';
  document.title = t.bill + ' — Tolu';
  document.querySelectorAll('[data-msg]').forEach(el => { el.textContent = t[el.dataset.msg]; });
  $('language').setAttribute('aria-label', t.language);
  document.querySelector('aside').setAttribute('aria-label', t.bill);
  document.querySelector('.tools a').href = '/packs/?lang=' + lang;
  $('list-link').textContent = listWords(lang).nav;
  $('list-link').href = '/list/?lang=' + lang;
  showNotice(notice);
  redraw(false);
}
function applyAssisted(data,_terms,_savedCode,origin) {
  // Submitted values are drafts, even when a sum happens to match.
  if (!Array.isArray(data?.items) || data.items.length > billLimits.rows) {
    report(new BillError('rows', 'items')); return;
  }
  if (hasChanges()) remember();
  state = { ...draftState(data), expected:state.expected,
    exampleCart:state.exampleCart===true, verifiedCart:state.verifiedCart===true,
    exampleReceipt:!!origin };
  showNotice('');
  redraw();
  $('review').focus({ preventScroll:true });
  $('review').scrollIntoView({ block: 'center' });
}

function editField(event) {
  const path = event.target.dataset.path;
  if (!path) return;
  const [area, index, key] = path.split('.');
  if (index == null) state[area] = event.target.value;
  else {
    const row = state[area][index];
    if (area==='items' && key==='name' && row.basis!=='review' &&
        keyFor(row.name)!==keyFor(event.target.value)) delete row.readings;
    row[key] = event.target.value;
    if(area==='items')state.linesVerified=false;
    if (area === 'items' && key === 'name') delete state.items[index].match;
    if (area === 'expected' && key === 'name') suggestions();
  }
  onEdit(area);
}
$('receipt-form').addEventListener('input', editField);
$('expected').addEventListener('input', editField);
$('receipt-form').addEventListener('submit', event => {
  event.preventDefault();
  resetErrors();
  try {
    const result = compute();
    if (result.total == null) throw new BillError('total', 'total');
    state.checked = true;
    refresh();
    goToAnswer();
  } catch (error) { report(error); }
});
$('example').addEventListener('click', () => {
  if (hasChanges()) remember();
  state = hasPaper() ? paperSample() : state.source === 'sample' && state.example === 'milk' ? milkSample() : sample();
  showNotice('');
  redraw();
  if (hasPaper()) {
    $('paper').open=true;
    $('paper').querySelector('summary').focus();
  } else goToAnswer();
});
$('clear').addEventListener('click', () => {
  state = clean();
  undo = [];
  showNotice('');
  // Remove deep-link triggers so reloading a cleared form can't refill it.
  const next = new URL(location.href);
  next.searchParams.delete('demo');
  next.searchParams.delete('cart');
  history.replaceState(null, '', next);
  redraw();
  $('receipt-heading').scrollIntoView({ block: 'nearest' });
  $('example').focus({ preventScroll: true });
});
$('undo').addEventListener('click', () => {
  if (!undo.length) return;
  state = undo.pop();
  redraw();
  if ($('undo').hidden) {
    const firstChoice=$('items').querySelector('.choose-price .basis-option');
    const next=firstChoice ?? (state.checked && !$('details').hidden ? $('answer') : field('items.0.name'));
    next?.focus({preventScroll:false});
  }
});
$('add').addEventListener('click', () => add('items'));
$('plan-add').addEventListener('click', () => add('expected'));
$('round-sign').addEventListener('click',()=>{
  const input = $('roundOff');
  let v = input.value.trim();
  try {
    const cents = parseRoundOff(v);
    v = cents == null ? '−' : (cents < 0 ? '+' : '−') + asRupees(Math.abs(cents));
  } catch {
    if (v === '−' || v === '-') v = '+';
    else if (v === '+') v = '−';
    else { report(new BillError('money','roundOff')); return; }
  }
  remember();
  input.value = state.roundOff = v;
  onEdit();
  input.focus();
  input.setSelectionRange(v.length,v.length);
});
$('extras-toggle').addEventListener('click', () => switchPanel('extras', $('extras').hidden));
$('edit').addEventListener('click', () => locate('items', 0, 'name'));
$('copy-plan').addEventListener('click', () => {
  remember();
  state.items = clone(state.expected);
  if(state.exampleCart) state.exampleReceipt=true;
  state.copied=true;
  state.linesVerified=false;
  drawRows('items');
  onEdit();
  $('total').focus();
});
$('example-verified').addEventListener('change',()=>{
  if($('sample-check').hidden)return;
  const checked=$('example-verified').checked;
  if(state.exampleCart)state.verifiedCart=checked;
  if(state.exampleReceipt)state.verifiedReceipt=checked;
  refresh();
});
$('lines-verified').addEventListener('change',()=>{
  if(!state.copied)return;
  state.linesVerified=$('lines-verified').checked;
  refresh();
});
function closePlan() {
  resetErrors();
  try {
    if (state.expected.length === 1 && !nonempty(state.expected[0])) {
      state.expected = [];
      drawRows('expected');
    }
    if (state.expected.length) {
      const items = readRows('expected');
      audit({ items, expected: items });
    }
    switchPanel('expected', false);
    suggestions();
    refresh();
    $('plan-toggle').focus();
  } catch (error) {
    if (error.field?.startsWith('items')) error.field = error.field.replace('items', 'expected');
    report(error);
  }
}
$('plan-done').addEventListener('click', closePlan);
$('plan-toggle').addEventListener('click', () => {
  if (!$('plan-edit').hidden) { closePlan(); return; }
  switchPanel('expected', true);
  if (!state.expected.length) add('expected');
  else field('expected.0.name').focus();
});
$('plan-clear').addEventListener('click', () => {
  remember();
  state.expected = [];
  switchPanel('expected', false);
  drawRows('expected');
  suggestions();
  onEdit('expected');
  $('plan-toggle').focus();
});
document.querySelector('.tools [aria-current]').addEventListener('click', event => {
  event.preventDefault();
  $('workspace').scrollIntoView({ block: 'start' });
});

const setCashier = mountCashier(() => stopSpeech(), money);
restore();
translate(lang);
mountLanguages($('language'), translate);
mountAssist($('assist'), { kind: 'bill', onResult: applyAssisted });
const stopSpeech = bindSpeech($('speak'), () => last && state.checked && !pendingCheck(state) ? {
  kind: 'bill', ...speechNumbers(last)
} : null);
readyToCheck = true;
previousSpeech = '';
redraw();
$('receipt-form').inert = false;
window.addEventListener('pageshow', event => {
  if (event.persisted && !document.body.hidden) translate(getLang());
});

