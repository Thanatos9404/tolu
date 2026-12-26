import { shelf, totalsForPick } from '../lib/practice.js';
import { solve } from '../lib/optimizer.js';
import { money } from '../lib/list.js';
import { getLang } from '../lib/language.js';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const $ = id => document.getElementById(id);
const el = (name, cls, text) => {
  const node = document.createElement(name);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const flip = {atta:'tight', tight:'atta', milk:'last', last:'milk'};
const url = new URL(location.href);
let round = url.searchParams.get('round');
if (!shelf(round)) round = 'atta';
let input = shelf(round), best = solve(input), counts = input.offers.map(() => 0);
let hi = getLang() === 'hi', auto = false;
const labels = {
  en: {
    skip:'Skip to the shelf', compare:'Compare packs', list:'My list', bill:'Check a bill',
    kicker:'Practice shelf · Sample prices', kind:'Item', atta:'Atta', milk:'Milk',
    shelf:'Pick your packs', reset:'Start over', bag:'Your bag', show:'Show Tolu’s pick',
    edit:'Change the prices →', proof:'How we checked these examples',
    about:'The shelf calculates on your device. The examples come from two private Hindi tests using Sarvam and the same calculator. No call or chat starts here.',
    voice:'Voice Agents · smaller budget ↗', cowork:'Cowork · fewer cartons ↗',
    privacy:'Privacy', watch:'Watch a shop', own:'Use my prices', add:'Add', remove:'Remove',
    start:'Tap + to put a pack in your bag.', exact:'You have enough.', over:'over budget',
    now:'You have the lowest total for this target.', better:'You can get enough for less.',
    short:'short', left:'left', stock:'in stock', unavailable:'That costs more than you have.',
    partial:'This is the most you can afford.', more:'Try adding a different pack.',
    complete:'No cheaper mix meets the target.', outside:'A full basket costs',
    extra:'over your budget.', limit:'Try up to 9 of each bag.',
    pivot:{atta:'What if you have ₹10 less?', tight:'What if you find ₹10?', milk:'Someone took a small carton.', last:'The shop restocked.'},
    swap:{atta:'Try ₹390', tight:'Back to ₹400', milk:'Try just 1 left', last:'Try 2 in stock'}
  },
  hi: {
    skip:'सीधे सामान पर जाएँ', compare:'पैक की तुलना', list:'मेरी सूची', bill:'बिल जाँचें',
    kicker:'अभ्यास के लिए · नमूना दाम', kind:'सामान', atta:'आटा', milk:'दूध',
    shelf:'पैक चुनें', reset:'फिर से शुरू करें', bag:'आपका थैला', show:'तोलू का सुझाव देखें',
    edit:'दाम बदलें →', proof:'हमने इन उदाहरणों को कैसे जाँचा',
    about:'हिसाब आपके फ़ोन पर होता है। हमने इसी कैलकुलेटर के साथ सरवम पर हिन्दी में दो निजी जाँच कीं। यहाँ कोई कॉल या चैट शुरू नहीं होती।',
    voice:'Voice Agents · कम बजट ↗', cowork:'Cowork · कम पैकेट ↗',
    privacy:'गोपनीयता', watch:'उदाहरण देखें', own:'अपने दाम डालें', add:'जोड़ें', remove:'हटाएँ',
    start:'पैक जोड़ने के लिए + दबाएँ।', exact:'मात्रा पूरी है।', over:'बजट से ज़्यादा',
    now:'पूरी मात्रा के लिए यही सबसे कम दाम है।', better:'यह मात्रा कम दाम में भी मिल सकती है।',
    short:'कम', left:'बचे', stock:'उपलब्ध', unavailable:'यह आपके बजट से ज़्यादा है।',
    partial:'इस बजट में इतनी ही मात्रा मिलेगी।', more:'दूसरा पैक जोड़कर देखें।',
    complete:'इससे सस्ते में ज़रूरत पूरी नहीं होगी।', outside:'पूरी मात्रा की कीमत',
    extra:'बजट से ज़्यादा।', limit:'हर आकार के 9 पैक तक आज़माएँ।',
    pivot:{atta:'अगर ₹10 कम हों तो?', tight:'अगर ₹10 और मिलें तो?', milk:'किसी ने छोटा पैकेट ले लिया।', last:'और दूध आ गया।'},
    swap:{atta:'₹390 में देखें', tight:'फिर से ₹400', milk:'सिर्फ़ 1 बचा है', last:'अब 2 उपलब्ध हैं'}
  }
};
const t = () => labels[hi ? 'hi' : 'en'];
const unit = size => {
  if (input.unit === 'g') return size / 1000 + (hi ? ' किलो' : ' kg');
  return size >= 1000 ? size / 1000 + (hi ? ' लीटर' : ' L') : size + (hi ? ' मिली' : ' ml');
};
function showBag() {
  const {cost, quantity} = totalsForPick(input, counts);
  const balance = input.budget - cost, short = input.need - quantity;
  const target = best.withinBudget ? best.best : best.affordable;
  const match = cost === target.cost && quantity === target.quantity;
  $('qty').textContent = unit(quantity);
  $('total').textContent = money(cost);
  $('missing').textContent = short > 0 ? unit(short) + ' ' + t().short : t().exact;
  $('left').textContent = money(Math.abs(balance)) + ' ' + (balance >= 0 ? t().left : t().over);
  $('status').className = balance < 0 ? 'over' : match && best.withinBudget ? 'won' : '';
  $('note').textContent = !quantity ? t().start : balance < 0 ? t().unavailable :
    match ? (best.withinBudget ? t().now : t().partial) : short <= 0 ?
      cost === target.cost ? t().complete : t().better : t().more;
  const details = [];
  if (quantity && !best.withinBudget && (match || auto || balance < 0)) {
    details.push(t().outside + ' ' + money(best.best.cost) + ' · ' + money(best.shortfall) + ' ' + t().extra);
  }
  if (auto || match) {
    details.push(counts.map((n,i) => n ? n + ' × ' + unit(input.offers[i].size) : '').filter(Boolean).join(' + ') + ' = ' + money(cost));
  } else if (input.type === 'atta' && counts.includes(9)) details.push(t().limit);
  $('tip').replaceChildren(...details.map(line => el('span','',line)));
  $('tip').hidden = !details.length;
  $('show').textContent = match ? (input.type === 'atta' ?
    (hi ? 'अब दूध चुनें' : 'Try the milk shelf') : (hi ? 'अब आटा चुनें' : 'Try the atta shelf')) : t().show;
  $('show').dataset.matched = String(match);
  $('reset').setAttribute('aria-disabled', String(!quantity));
  [...$('products').children].forEach((product, i) => {
    const limit = input.offers[i].limit ?? 9;
    product.querySelector('.count').textContent = counts[i];
    product.classList.toggle('chosen', !!counts[i]);
    product.querySelector('.subtract').setAttribute('aria-disabled', String(!counts[i]));
    product.querySelector('.add').setAttribute('aria-disabled', String(counts[i] >= limit));
  });
}
function adjust(i, d) {
  const n = counts[i] + d;
  if (n < 0 || n > (input.offers[i].limit ?? 9)) return;
  counts[i] = n;
  auto = false;
  showBag();
}
function product(offer, i) {
  const item = el('div','product');
  const label = unit(offer.size);
  const art = el('img');
  art.src = input.type === 'milk' ? '/assets/milk-carton.svg' : '/assets/landing-atta.svg';
  art.alt = '';
  art.className = 'size-' + i;
  const box = el('div','picture');
  box.append(art);
  const stepper = el('div','stepper');
  const control = (delta, mark, text) => {
    const b = el('button',delta === 1 ? 'add' : 'subtract',mark);
    b.type = 'button';
    b.setAttribute('aria-label', text + ' · ' + label);
    b.addEventListener('click', () => adjust(i, delta));
    return b;
  };
  stepper.append(control(-1,'−',t().remove),el('span','count','0'),control(1,'+',t().add));
  item.append(box,el('strong','size',label),el('span','cost',money(offer.price)));
  if (offer.limit != null) item.append(el('small','stock',offer.limit + ' ' + t().stock));
  item.append(stepper);
  return item;
}
function paint() {
  const lang = hi ? 'hi' : 'en';
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll('[data-w]')) node.textContent = t()[node.dataset.w];
  $('practice-language').textContent = hi ? 'English' : 'हिन्दी';
  $('practice-language').lang = hi ? 'en' : 'hi';
  $('kind').setAttribute('aria-label',t().kind);
  for (const button of $('kind').children) button.setAttribute('aria-pressed',String(button.dataset.kind === input.type));
  const food = t()[input.type];
  const need = unit(input.need);
  const top = money(input.budget);
  $('title').replaceChildren(
    document.createTextNode(hi ? need + ' ' + food + '। ' : need + ' of ' + food.toLowerCase() + '. '),
    el('span','',hi ? top + ' में?' : 'Got ' + top + '?')
  );
  document.title = $('title').textContent + ' — Tolu';
  $('products').className = input.type;
  $('products').replaceChildren(...input.offers.map(product));
  $('pivot-copy').textContent = t().pivot[round];
  $('swap').textContent = t().swap[round];
  $('edit').href = '/packs/?round=' + round + '&lang=' + lang;
  $('practice').hidden = false;
  showBag();
}
function reset() {
  counts.fill(0);
  auto = false;
  showBag();
}
function change(next) {
  const old = input.type;
  round = next;
  input = shelf(round);
  best = solve(input);
  counts = input.offers.map((o,i) => old === input.type ? Math.min(o.limit ?? 9,counts[i]) : 0);
  auto = false;
  sync();
  paint();
}
function sync() {
  const path = '/practice/?round=' + round + '&lang=' + (hi ? 'hi' : 'en');
  history.replaceState(null,'',path);
}
$('practice-language').addEventListener('click', () => { hi = !hi; sync(); paint(); });
$('swap').addEventListener('click', () => change(flip[round]));
for (const b of $('kind').children) b.addEventListener('click', () => {
  if (b.dataset.kind !== input.type) change(b.dataset.kind);
});
$('reset').addEventListener('click', reset);
$('show').addEventListener('click', () => {
  if ($('show').dataset.matched === 'true') {
    change(input.type === 'atta' ? 'milk' : 'atta');
    $('kind').querySelector('[aria-pressed=true]').focus();
    $('title').scrollIntoView({block:'start'});
    return;
  }
  counts = [...(best.withinBudget ? best.best : best.affordable).counts];
  auto = true;
  showBag();
});
paint();
