import { allLanguages, languages } from '../lib/language.js';
import { helpWords } from '../lib/help-words.js';
import { normalDigits, standardUnit } from '../lib/audit.js';
import { dictionaries as packs } from '../packs/words.js';
import { words } from './words.js';

// The other 12 questions come from assets/cashier.json at build time. No
// translation call, item text or speech request is needed to show this card.
const questions = {
  "as": "অনুগ্রহ কৰি আপুনি এই বিলখনত থকা পৰিমাণবোৰ মোৰ টোপোলাটোৰ সৈতে মিল আছে নে নাই পৰীক্ষা কৰিব পাৰিবনে?",
  "brx": "अन्नानै बे बिलनि बिबांफोरखौ आंनि खादाजों रुजुना नायनो हागोन नामा?",
  "doi": "क्या तुस कृपा करियै इस बिल्लै पर मात्राएं गी मेरी टोकरी दे खलाफ जांची सकदे ओ?",
  "ks": "مہربٲنی کٔرِتھ ہیٚکِو تُہۍ اَتھ بِلَس پٮ۪ٹھ مقدار میانہ ٹوٗکرِ سۭتۍ موازنہٕ کٔرِتھ؟",
  "kok": "तुमी ह्या बिलाचेर आशिल्ल्यो वस्तू म्हज्या बास्केटांतल्या वस्तूंकडेन जुळोवन पळोवंक शकता?",
  "mai": "अहाँ कृपया एहि बिल पर लिखल मात्रा केँ हमर टोकरी सँ मिला सकै छी?",
  "mni": "ꯅꯍꯥꯛꯅ ꯆꯥꯟꯕꯤꯗꯨꯅ ꯑꯩꯒꯤ ꯕꯥꯁꯀꯦꯠꯀ ꯆꯥꯟꯅꯍꯟꯅꯕ ꯕꯤꯜ ꯑꯁꯤꯗ ꯂꯩꯔꯤꯕ ꯃꯁꯤꯡꯁꯤꯡ ꯑꯗꯨ ꯌꯦꯡꯕꯤꯕ ꯌꯥꯒꯗ꯭ꯔꯥ?",
  "ne": "कृपया यो बिलमा भएको मात्रा मेरो टोकरीसँग मिलाउन सक्नुहुन्छ?",
  "sa": "कृपया भवती मम पेटिकायां विद्यमानैः सह अस्य विपणपत्रस्य मात्राः परीक्ष्यते?",
  "sat": "ᱫᱟᱭᱟ ᱠᱟᱛᱮ ᱱᱚᱶᱟ ᱵᱤᱞ ᱨᱮᱭᱟᱜ ᱯᱚᱨᱤᱢᱟᱱ ᱠᱚ ᱤᱧᱟᱹᱜ ᱵᱟᱥᱠᱮᱴ ᱥᱟᱶ ᱛᱩᱞᱩᱪ ᱫᱟᱲᱮᱭᱟᱜᱼᱟ ?",
  "sd": "छा तव्हां मेहरबानी करे इन बिल ते लिखियल रक़मनि खे मुंहिंजी टोकिरीअ सां मिलाए सघंदा आहियो?",
  "ur": "کیا آپ براہ کرم اس بل پر موجود مقداروں کو میری ٹوکری سے ملوا سکتے ہیں؟"
};
const labels = {
  en: ['Show cashier', 'Line', 'Line difference', 'Question language'],
  hi: ['कैशियर को दिखाएँ', 'पंक्ति', 'इस पंक्ति का अंतर', 'सवाल की भाषा'],
  bn: ['ক্যাশিয়ারকে দেখান', 'লাইন', 'এই লাইনের তফাত', 'প্রশ্নের ভাষা'],
  gu: ['કૅશિયરને બતાવો', 'પંક્તિ', 'આ પંક્તિનો તફાવત', 'પ્રશ્નની ભાષા'],
  kn: ['ಕ್ಯಾಶಿಯರ್‌ಗೆ ತೋರಿಸಿ', 'ಸಾಲು', 'ಈ ಸಾಲಿನ ವ್ಯತ್ಯಾಸ', 'ಪ್ರಶ್ನೆಯ ಭಾಷೆ'],
  ml: ['കാഷ്യറെ കാണിക്കുക', 'വരി', 'വ്യത്യാസം', 'ചോദ്യത്തിന്റെ ഭാഷ'],
  mr: ['कॅशियरला दाखवा', 'ओळ', 'या ओळीतील फरक', 'प्रश्नाची भाषा'],
  od: ['କ୍ୟାସିଅରଙ୍କୁ ଦେଖାନ୍ତୁ', 'ଧାଡ଼ି', 'ଏହି ଧାଡ଼ିର ତଫାତ', 'ପ୍ରଶ୍ନର ଭାଷା'],
  pa: ['ਕੈਸ਼ੀਅਰ ਨੂੰ ਦਿਖਾਓ', 'ਲਾਈਨ', 'ਇਸ ਲਾਈਨ ਦਾ ਫ਼ਰਕ', 'ਸਵਾਲ ਦੀ ਭਾਸ਼ਾ'],
  ta: ['காசாளரிடம் காட்டவும்', 'வரி', 'வித்தியாசம்', 'கேள்வியின் மொழி'],
  te: ['క్యాషియర్‌కు చూపించండి', 'వరుస', 'ఈ వరుసలో తేడా', 'ప్రశ్న భాష']
};
const tag = code => ({ od:'or', ks:'ks-Arab', mni:'mni-Mtei', sd:'sd-Deva', sat:'sat-Olck' })[code] || code;
const normalize = name => normalDigits(name).trim().toLowerCase().replace(/\s+/gu, ' ');
const products = new Map(Object.values(packs).flatMap(t =>
  ['flour', 'milk', 'soap'].map(key => [normalize(t[key]), key])));

// Never put arbitrary typed or scanned names on the public side of the card.
// Only the built-in grocery labels and a single known size can be translated.
function knownPack(name) {
  const match = /^(.+?) (\d{1,6}(?:\.\d{1,3})?)\s*([\p{L}\p{M}.]+)$/u.exec(normalize(name));
  if (!match) return null;
  const key = products.get(match[1]), size = Number(match[2]), unit = standardUnit(match[3]);
  return key && size && unit ? { key, size, unit } : null;
}

export function cashierView(audit) {
  if (!audit || audit.total == null || audit.total !== audit.calculated ||
      audit.expected == null || audit.repeats.length || audit.differences.length !== 1) return null;
  const d = audit.differences[0];
  if (!['extra','fewer'].includes(d.kind) || d.billedLines.length !== 1 || d.plannedLines.length !== 1 ||
      !Number.isInteger(d.quantity) || !Number.isInteger(d.plannedQty) ||
      d.amount * d.plannedQty !== d.plannedAmount * d.quantity) return null;

  const index = d.billedLines[0], pack = knownPack(d.name);
  const link = audit.links.find(row => row.index === index);
  // A price-only suggestion can link unrelated items. For a manually linked
  // row also require agreement on the item, size and unit across scripts.
  if (link) {
    const printed = knownPack(link.printed);
    if (!pack || !printed || printed.key !== pack.key ||
        printed.size !== pack.size || printed.unit !== pack.unit) return null;
  }
  return {
    line: index + 1, planned: d.plannedQty, billed: d.quantity, pack,
    delta: !audit.fees && !audit.discount && d.delta ? d.delta : null
  };
}

export function mountCashier(stopSpeech, money) {
  const el = name => document.getElementById('counter-' + name);
  const dialog = el('card'), button = el('open'), select = el('language');
  // If the opaque sheet or its privacy rules cannot load, keep the button hidden.
  if (!dialog?.showModal || !button || !select || !CSS.supports('selector(:has(*))') ||
      !getComputedStyle(dialog).getPropertyValue('--pad').trim()) return () => {};
  for (const [code, name] of Object.entries(allLanguages)) {
    const alt = { mni:'Manipuri · Meitei Mayek', sd:'Sindhi · Devanagari' }[code];
    const option = new Option(alt || name, code);
    option.lang = alt ? 'en' : tag(code);
    option.dir = 'auto';
    select.add(option);
  }
  let view, local, sample;
  function render() {
    const code = select.value;
    // For question-only languages keep the shopper's own labels and icons.
    const ui = Object.hasOwn(languages, code) ? code : local;
    const t = words(ui), pack = view.pack;
    dialog.lang = tag(ui);
    el('example').hidden = !sample;
    el('example').textContent = sample ? t.sample : '';
    el('name').textContent = labels[ui][1] + ' ' + view.line;
    el('quantity').hidden = !pack;
    el('quantity').textContent = pack ? packs[ui][pack.key] + ' · ' + pack.size + ' ' + packs[ui][pack.unit] : '';
    el('planned').textContent = t.planned;
    el('billed').textContent = t.billed;
    for (const id of ['planned','billed']) {
      const count = el(id + '-count');
      count.textContent = view[id];
      count.classList.toggle('long-qty', count.textContent.length > 3);
    }
    el('sum').hidden = !view.delta;
    el('total').textContent = view.delta ? labels[ui][2] : '';
    el('price').textContent = view.delta ? money(view.delta, true) : '';
    el('price').classList.toggle('large-sum', el('price').textContent.length > 8);
    const request = el('request');
    request.lang = tag(code);
    request.dir = code === 'ks' || code === 'ur' ? 'rtl' : 'ltr';
    request.textContent = questions[code] || helpWords(code).qExtra;
  }
  function clear() {
    if (dialog.open) dialog.close();
    for (const el of dialog.querySelectorAll('[data-clear]')) el.textContent = '';
    select.value = local;
  }
  select.addEventListener('change', () => { if (dialog.open) render(); });
  button.addEventListener('click', () => {
    if (!view || dialog.open) return;
    stopSpeech();
    select.value = local;
    render();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  el('close').addEventListener('click', clear);
  dialog.addEventListener('cancel', event => { event.preventDefault(); clear(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clear();
    if (!button.hidden) button.focus({ preventScroll:true });
  });
  window.addEventListener('pagehide', clear);
  return (next, lang, example) => {
    if (dialog.open) clear();
    view = next;
    local = lang;
    sample = example;
    button.hidden = !view;
    el('label').textContent = labels[local][0];
    el('tools').lang = tag(local);
    select.title = labels[local][3];
    select.setAttribute('aria-label', select.title);
    el('close').setAttribute('aria-label', helpWords(local).close);
  };
}
