import { audit, BillError, billLimits, lineAmount, parseMoney, parseQuantity, matchChoices } from '../lib/audit.js';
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
const adjustments = ['total', 'fees', 'discount'];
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
function rawRows(rows) {
  return rows.map(row => ({
    name: typeof row?.name === 'string' ? row.name.slice(0, billLimits.name) : '',
    qty: Number.isFinite(row?.qty) ? String(row.qty) : '',
    price: asRupees(row?.price)
  }));
}
const empty = () => ({ name: '', qty: '1', price: '' });
const clean = () => ({
  items: [empty()], expected: [], total: '', fees: '', discount: '',
  source: 'manual', checked: false, sampleEdited: false, copied:false, linesVerified:false
});
const sample = () => ({
  ...clean(), source: 'sample', checked: true,
  items: [{ name: 'Atta 5 kg', qty: '1', price: '278' }, { name: 'Atta 2 kg', qty: '2', price: '119' }],
  expected: [{ name: 'Atta 5 kg', qty: '1', price: '278' }, { name: 'Atta 2 kg', qty: '1', price: '119' }],
  total: '516'
});

function milkSample(){
  const w=listWords(lang), name=w.milk+' 500 '+w.ml;
  return {
    ...clean(), source:'sample', checked:true, example:'milk',
    items:[{name,qty:'1',price:'25'}, {name,qty:'1',price:'37'}],
    expected:[{name,qty:'2',price:'31'}],
    total:'62'
  };
}

let lang = getLang(), t = words(lang);
let state = clean(), undo = [], last = null, previousSpeech = '';
let notice = '', hasStorage = true, readyToCheck = false;

function showNotice(code) {
  notice = code;
  $('notice').textContent = t[code] ?? '';
  $('notice').hidden = !code;
}
function safeState(value) {
  const valid = row => row && keys.every(k => typeof row[k] === 'string' && row[k].length <= (k === 'name' ? 80 : 16));
  return value && ['manual', 'sample', 'assist', 'cart'].includes(value.source) &&
    ['items', 'expected'].every(k => Array.isArray(value[k]) && value[k].length <= billLimits.rows && value[k].every(valid)) &&
    value.items.length > 0 && adjustments.every(k => typeof value[k] === 'string' && value[k].length <= 16);
}
function restore() {
  const navigation = performance.getEntriesByType('navigation')[0]?.type;
  const explicit = ['atta','milk'].includes(url.searchParams.get('demo')) || url.searchParams.get('cart') === '1';
  try {
    const saved = JSON.parse(sessionStorage.getItem(savedKey));
    if (safeState(saved)) {
      // Older sessions did not record if planned rows were copied. Ask the
      // shopper before treating a resumed checkout as line-verified.
      if (typeof saved.copied!=='boolean') {
        saved.copied=!!(saved.expected.length && saved.items.some(nonempty) &&
          (saved.source==='cart' || JSON.stringify(saved.items)===JSON.stringify(saved.expected)));
        saved.linesVerified=false;
      }
      // Header navigation resumes the current receipt. A new example or
      // checkout replaces it, but the shopper can undo that switch.
      if (!explicit || navigation === 'reload' || navigation === 'back_forward') {
        state = saved;
        return;
      }
      undo.push(saved);
    }
  } catch { /* The manual form also works without storage. */ }
  if (url.searchParams.get('demo') === 'milk') state = milkSample();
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
  return Boolean(row.name.trim() || row.price.trim() || (row.qty.trim() && row.qty.trim() !== '1'));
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
    onEdit();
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
  onEdit();
  field(section + '.' + index + '.name').focus();
}
function readRows(section) {
  return state[section].map((row, index) => {
    const path = section + '.' + index;
    const qty = parseQuantity(row.qty, path + '.qty');
    const price = parseMoney(row.price, path + '.price');
    if (qty == null) throw new BillError('missingQty', path + '.qty');
    if (price == null) throw new BillError('missingPrice', path + '.price');
    return { name: row.name.trim(), qty, price, match: row.match };
  });
}
function compute() {
  const items = readRows('items'), expected = readRows('expected');
  return audit({
    items, expected, total: parseMoney(state.total, 'total'),
    fees: parseMoney(state.fees, 'fees') ?? 0, discount: parseMoney(state.discount, 'discount') ?? 0
  });
}
function resetErrors() {
  $('error').hidden = true;
  $('plan-error').hidden = true;
  document.querySelectorAll('[data-path][aria-invalid]').forEach(input => {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
}
function report(error) {
  const path = error.field ?? 'items';
  const planned = path.startsWith('expected');
  if (planned) switchPanel('expected', true);
  if (path === 'fees' || path === 'discount') switchPanel('extras', true);
  const box = $(planned ? 'plan-error' : 'error');
  const code = error.code ?? 'missing';
  box.textContent = t['err' + code[0].toUpperCase() + code.slice(1)] ?? t[code] ?? t.errMissing;
  box.hidden = false;
  const input = field(path);
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', box.id);
    input.focus();
  } else box.scrollIntoView({ block: 'nearest' });
}
function renderAmounts() {
  for (let i = 0; i < state.items.length; i++) {
    const item = state.items[i];
    let value = null;
    try { value = lineAmount(parseQuantity(item.qty), parseMoney(item.price)); } catch { /* A partial entry has no amount. */ }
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
      line.append(node('span', row.qty + ' × ' + row.name), node('span', money(lineAmount(row.qty, row.price))));
      list.append(line);
    }
  } catch { list.textContent = t.errMissing; }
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
  const { choices, suggested } = matchChoices({ ...row, price: parseMoney(row.price) }, readRows('expected'));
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
function itemChange(diff) {
  const button = node('button', null, 'change');
  button.type = 'button';
  const top = node('span', null, 'change-text');
  let explanation;
  if (diff.billedRates) {
    const showRates=rows=>rows.map(r=>r.qty+' × '+money(r.price)).join(' + ');
    explanation = t.planned + ' ' + showRates(diff.plannedRates) + ' · ' +
      t.billed + ' ' + showRates(diff.billedRates);
  } else if (diff.kind === 'rounding') {
    explanation = t.rounding + ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
  } else if (diff.kind === 'price') {
    explanation = t.price + ' · ' + money(diff.plannedAmount) + ' → ' + money(diff.amount);
  } else if (diff.kind === 'unplanned' || diff.kind === 'missing') {
    explanation = t[diff.kind] + ' · ' + t.qty + ' ' + (diff.quantity || diff.plannedQty);
  } else {
    explanation = t.planned + ' ' + diff.plannedQty + ' · ' + t.billed + ' ' + diff.quantity;
    const prices = (lines, rows) => [...new Set(lines.map(index => parseMoney(rows[index].price)))].sort((a,b) => a-b);
    const before = prices(diff.plannedLines, state.expected), after = prices(diff.billedLines, state.items);
    const span = values => values.length === 1 ? money(values[0]) : money(values[0]) + '–' + money(values.at(-1));
    if (span(before) !== span(after)) {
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
    else locate('items', diff.billedLines[0], ['price','rates','rounding'].includes(diff.kind) ? 'price' : diff.kind === 'unplanned' ? 'name' : 'qty');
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
  if (result.expected != null && (result.fees !== result.discount)) {
    const extra = node('button', t.adjustments + '  ' + money(result.fees - result.discount, true), 'repeat');
    extra.type = 'button';
    extra.addEventListener('click', () => {
      switchPanel('extras', true);
      $(result.fees > result.discount ? 'fees' : 'discount').focus();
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
  const mismatch = mathOff || planDelta > 0 || differences.length || repeats.length;
  $('answer').dataset.tone = mismatch ? 'review' : 'good';
  let amount = total, meaning = 'matches';
  if (mathOff) {
    amount = Math.abs(mathDelta);
    meaning = mathDelta > 0 ? 'higher' : 'lower';
  } else if (planDelta) {
    amount = Math.abs(planDelta);
    meaning = planDelta > 0 ? 'more' : 'less';
  } else if (expected !== null) {
    const priceOnly=differences.length && differences.every(d=>d.kind==='rates'||d.kind==='price');
    meaning=priceOnly?'samePricesTotal':differences.length?'same':'equal';
  }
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
  finding.hidden = !mathOff && expected === null && !repeats.length;
  if (!mathOff) finding.append(icon('tick'));
  const description = node('span', mathOff ? t.mathOff : t.mathOK);
  if (mathOff && expected != null) description.append(' ' + t.planned + ' ' + money(expected) + '.');
  finding.append(description);
  renderChanges(result);
}
function speechNumbers(value) {
  const { total, calculated, expected, differences } = value;
  const detail = { total, calculated, expected };
  // A single matched row can be identified without sending the item name.
  // Avoid attributing changes to a row when several lines are grouped.
  const change = differences.length === 1 ? differences[0] : null;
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
  const example = state.source === 'sample' || state.exampleCart === true;
  $('badge').hidden = !example && state.source !== 'assist';
  $('badge').textContent = example ? t.sample : t.draft;
  $('outcome-badge').hidden = !example;
  $('outcome-badge').textContent = t.sample;
  $('review').hidden = state.source !== 'assist' || state.checked;
  $('undo').hidden = !undo.length;
  $('clear').hidden = !hasChanges();
  $('example').hidden = state.source === 'sample' && !state.sampleEdited;
  $('example').querySelector('span').textContent = state.source === 'sample' ? t.reset : t.try;
  renderPlan();
  renderAmounts();
  last = null;
  try { last = compute(); } catch { /* Surface errors when the user asks for a check. */ }
  $('estimate').textContent = money(last?.calculated);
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
  setCashier(display && !pending ? cashierView(last) : null, lang, state.source === 'sample' || state.exampleCart === true);
  if (readyToCheck) persist();
}
function onEdit() {
  resetErrors();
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
    switchPanel('extras', Boolean(state.fees || state.discount));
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
function applyAssisted(data) {
  // Submitted values are drafts, even when a sum happens to match.
  if (!Array.isArray(data?.items) || data.items.length > billLimits.rows) {
    report(new BillError('rows', 'items')); return;
  }
  if (hasChanges()) remember();
  state = {
    ...clean(), source: 'assist', items: data.items.length ? rawRows(data.items) : [empty()],
    total: asRupees(data.total), fees: asRupees(data.fees), discount: asRupees(data.discount),
    expected: state.expected
  };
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
    state[area][index][key] = event.target.value;
    if(area==='items')state.linesVerified=false;
    if (area === 'items' && key === 'name') delete state.items[index].match;
    if (area === 'expected' && key === 'name') suggestions();
  }
  onEdit();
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
  state = state.source === 'sample' && state.example === 'milk' ? milkSample() : sample();
  showNotice('');
  redraw();
  goToAnswer();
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
  if (undo.length) { state = undo.pop(); redraw(); }
});
$('add').addEventListener('click', () => add('items'));
$('plan-add').addEventListener('click', () => add('expected'));
$('extras-toggle').addEventListener('click', () => switchPanel('extras', $('extras').hidden));
$('edit').addEventListener('click', () => locate('items', 0, 'name'));
$('copy-plan').addEventListener('click', () => {
  remember();
  state.items = clone(state.expected);
  state.copied=true;
  state.linesVerified=false;
  drawRows('items');
  onEdit();
  $('total').focus();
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
  onEdit();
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

