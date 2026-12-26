import { getLang, languages } from '../lib/language.js';
import { priceCard, questionChoices, showQuestion } from '../lib/counter-questions.js';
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

// Only selected numeric rows and trusted label keys enter the display.
// No notes, custom free text, family budget, spare cash or alternate offers.
export function mountCounter(beforeOpen) {
  const button = byId('open'), dialog = byId('card'), select = byId('language');
  if (!dialog.showModal) return () => {};
  questionChoices(select);
  let choice = null;

  function render() {
    const code = select.value, lang = Object.hasOwn(languages,code) ? code : getLang();
    const t = words(lang), help = helpWords(lang);
    const { unit, rows, name, partial, tag } = choice;
    const amount = rows.reduce((sum, row) => sum + row.count * row.size, 0);
    const total = rows.reduce((sum, row) => sum + row.count * row.price, 0);
    dialog.lang = lang === 'od' ? 'or' : lang;
    select.setAttribute('aria-label', t.language);
    byId('close').setAttribute('aria-label', help.close);
    byId('name').textContent = name ? t[name] : labels[lang][1];
    byId('quantity').textContent = measure(amount, unit, t);
    byId('example').hidden = !tag;
    byId('example').textContent = tag ? t[tag] : '';
    byId('partial').hidden = !partial;
    byId('partial').textContent = partial ? labels[lang][2] : '';
    byId('lines').replaceChildren(...rows.map(row => line(row, unit, t)));
    byId('total').textContent = t.total;
    byId('price').textContent = money(total);
    byId('price').classList.toggle('large-sum', money(total).length > 9);
    showQuestion(byId('request'),code,priceCard(code));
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
    choice = next;
    button.hidden = !choice;
    byId('label').textContent = labels[getLang()][0];
  };
}
