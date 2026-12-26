import { getLang, languages } from '../lib/language.js';
import { fixedQuestion, priceCard, questionChoices, showQuestion } from '../lib/counter-questions.js';
import { weightQuestion } from '../lib/weight-questions.js';
import { looseWords } from '../lib/loose-words.js';
import { helpWords } from '../lib/help-words.js';
import { words } from './words.js';

// Button, title for items without a built-in translation, partial quantity marker.
const labels = {
  en: ['Show shopkeeper', 'These packs', 'Partial quantity'],
  hi: ['दुकानदार को दिखाएँ', 'ये पैकेट', 'आंशिक मात्रा'],
  bn: ['দোকানিকে দেখান', 'এই প্যাকেটগুলো', 'আংশিক পরিমাণ'],
  gu: ['દુકાનદારને બતાવો', 'આ પૅકેટો', 'આંશિક જથ્થો'],
  kn: ['ಅಂಗಡಿಯವರಿಗೆ ತೋರಿಸಿ', 'ಈ ಪ್ಯಾಕ್‌ಗಳು', 'ಭಾಗಶಃ ಪ್ರಮಾಣ'],
  ml: ['കടക്കാരനെ കാണിക്കുക', 'ഈ പാക്കുകൾ', 'ഭാഗിക അളവ്'],
  mr: ['दुकानदाराला दाखवा', 'ही पाकिटे', 'कमी प्रमाणात'],
  od: ['ଦୋକାନୀଙ୍କୁ ଦେଖାନ୍ତୁ', 'ଏହି ପ୍ୟାକେଟ୍‌ଗୁଡ଼ିକ', 'ଆଂଶିକ ପରିମାଣ'],
  pa: ['ਦੁਕਾਨਦਾਰ ਨੂੰ ਦਿਖਾਓ', 'ਇਹ ਪੈਕਟ', 'ਅੰਸ਼ਕ ਮਾਤਰਾ'],
  ta: ['கடைக்காரரிடம் காட்டவும்', 'இந்தப் பொதிகள்', 'பகுதி அளவு'],
  te: ['దుకాణదారుడికి చూపించండి', 'ఈ ప్యాక్‌లు', 'పాక్షిక పరిమాణం']
};
const byId = id => document.getElementById('counter-' + id);
const make = (tag, text = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const money = paise => '₹' + (paise / 100).toLocaleString('en-IN', {
  minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2
});
function measure(amount, unit, t) {
  if (unit === 'pcs' || amount < 1000) return amount + ' ' + t[unit];
  return amount / 1000 + ' ' + (unit === 'g' ? t.kg : t.L);
}

function line({ count, size, price }, unit, t) {
  const row = make('li'), packs = make('div'), cost = make('div');
  packs.append(make('b', count + ' ×'), make('span', measure(size, unit, t)));
  cost.append(make('strong', money(count * price)));
  if (count > 1) cost.append(make('small', money(price) + ' / ' + t.pack));
  row.append(packs, cost);
  return row;
}

// Ignore totals supplied by a caller. Keep only the selected numbers and
// known pack labels so an order cannot expose a custom name or a budget.
const positive = (n, limit) => Number.isSafeInteger(n) && n > 0 && n <= limit;
export function counterOrder(input) {
  if (!input || !['g', 'ml', 'pcs'].includes(input.unit) || !Array.isArray(input.rows)) return null;
  const { unit } = input, rows = [];
  let amount = 0, total = 0, loose = null;
  if (input.rows.length > (input.loose == null ? 6 : 5)) return null;
  for (const item of input.rows) {
    const { count, size, price } = item ?? {};
    if (!positive(count, 100000) || !positive(size, 100000) || !positive(price, 100000000)) return null;
    rows.push({ count, size, price });
    amount += count * size;
    total += count * price;
  }
  if (input.loose != null) {
    const { grams, rate } = input.loose;
    if (unit !== 'g' || !positive(grams, 100000) || !positive(rate, 100000000)) return null;
    // One weighing, one half-up rounding to a paisa. The product is at most 10^13.
    const cost = Math.floor((grams * rate + 500) / 1000);
    if (!cost) return null;
    loose = { grams, rate, cost };
    amount += grams;
    total += cost;
  }
  // The last pack can take the selected quantity just beyond a 100 kg target.
  if (!positive(amount, 199999)) return null;
  const name = !loose && ['milk', 'flour', 'soap'].includes(input.name) ? input.name : null;
  const tag = ['sample', 'draft'].includes(input.tag) ? input.tag : null;
  return { unit, rows, loose, amount, total, name, tag, partial: input.partial === true };
}

function weighedLine({ grams, rate, cost }, t, w) {
  const row = make('li'), weight = make('div'), charge = make('div');
  const quantity = make('span', measure(grams, 'g', t));
  quantity.append(make('small', w.weighed));
  weight.append(quantity);
  charge.append(make('strong', money(cost)), make('small', money(rate) + ' / ' + t.kg));
  row.append(weight, charge);
  return row;
}

// A pack-price question would be misleading for loose goods. For a
// question-only language use the saved total check until a weight phrase exists.
export function weighQuestion(code) {
  return looseWords[code]?.cashier || weightQuestion[code] || fixedQuestion(code, 'math');
}

export function mountCounter(beforeOpen) {
  const button = byId('open'), dialog = byId('card'), select = byId('language');
  if (!dialog?.showModal || !CSS.supports('selector(:has(*))') ||
      !getComputedStyle(dialog).getPropertyValue('--pad').trim()) return () => {};
  questionChoices(select);
  let choice = null;

  function render() {
    const code = select.value, lang = Object.hasOwn(languages,code) ? code : getLang();
    const t = words(lang), help = helpWords(lang);
    if (!choice) return;
    const { unit, rows, name, partial, tag, loose, amount, total } = choice;
    const w = looseWords[lang] || looseWords.en;
    dialog.lang = lang === 'od' ? 'or' : lang;
    dialog.classList.toggle('weight-order', !!loose);
    select.setAttribute('aria-label', t.language);
    byId('close').setAttribute('aria-label', help.close);
    byId('name').textContent = loose ? (rows.length ? w.mixed : w.looseOnly)
      : name ? t[name] : labels[lang][1];
    byId('quantity').textContent = measure(amount, unit, t);
    byId('example').hidden = !tag;
    byId('example').textContent = tag ? t[tag] : '';
    byId('partial').hidden = !partial;
    byId('partial').textContent = partial ? labels[lang][2] : '';
    const lines = rows.map(row => line(row, unit, t));
    if (loose) lines.push(weighedLine(loose, t, w));
    byId('lines').replaceChildren(...lines);
    byId('total').textContent = t.total;
    byId('price').textContent = money(total);
    byId('price').classList.toggle('large-sum', money(total).length > 9);
    showQuestion(byId('request'), code, loose ? weighQuestion(code) : priceCard(code));
  }

  select.addEventListener('change', render);
  button.addEventListener('click', () => {
    beforeOpen();
    if (!choice || dialog.open) return;
    select.value = getLang();
    render();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  byId('close').addEventListener('click', () => dialog.close());
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (!dialog.open && !button.hidden) button.focus({ preventScroll: true });
  });
  return next => {
    if (dialog.open) dialog.close();
    choice = counterOrder(next);
    button.hidden = !choice;
    byId('label').textContent = labels[getLang()][0];
  };
}
