// Receipt arithmetic is independent of OCR and speech. Amounts are always integer
// paise. Quantities are measured in thousandths, rounded half up once per line.
export const billLimits = Object.freeze({ rows: 100, paise: 999_999_999, qty: 100_000, name: 80 });

export class BillError extends RangeError {
  constructor(code, field) {
    super(code + ' (' + field + ')');
    this.code = code;
    this.field = field;
  }
}

// Bengali, Devanagari, Gujarati, Gurmukhi, Kannada, Malayalam, Odia, Tamil,
// Telugu and Arabic digits often appear in typed and copied amounts.
const zeros = [0x966, 0x9e6, 0xae6, 0xa66, 0xce6, 0xd66, 0xb66, 0xbe6, 0xc66, 0x660, 0x6f0, 0xabf0, 0x1c50];
export function normalDigits(raw) {
  return String(raw ?? '').normalize('NFKC').replace(/\p{Nd}/gu, digit => {
    const code = digit.codePointAt(0);
    const zero = zeros.find(n => n <= code && code <= n + 9);
    return zero ? String(code - zero) : digit;
  });
}

function decimal(raw, places, field, code, maximum) {
  let value = normalDigits(raw).trim().replaceAll('٫', '.').replaceAll('٬', ',');
  if (!value) return null;
  if (places === 2) value = value.replace(/^(?:₹|INR|Rs\.?)\s*/i, '');
  const [int, frac = '', ...more] = value.split('.');
  // Accept either Indian or Western grouping but don't reinterpret 12,50 as 1250.
  if (value.length > 32 || more.length || (!int && !frac) ||
      (int && !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(int)) ||
      !/^\d*$/.test(frac) || frac.length > places) throw new BillError(code, field);
  const result = Number(int.replaceAll(',', '') + frac.padEnd(places, '0'));
  if (!Number.isSafeInteger(result) || result > maximum) throw new BillError(code, field);
  return result;
}

export function parseMoney(raw, field = 'price') {
  return decimal(raw, 2, field, 'money', billLimits.paise);
}

// Only the invoice round-off can have either sign. Some printed bills use
// "(-) 0.60". Do not infer a sign from a discrepancy or a trailing mark.
export function parseRoundOff(raw, field = 'roundOff') {
  if (raw == null) return null;
  if (typeof raw !== 'string' && typeof raw !== 'number') throw new BillError('money', field);
  const value = normalDigits(raw).trim();
  if (!value) return null;
  if (value.length > 48 || /[\r\n]/u.test(value)) throw new BillError('money', field);
  // A spoken or copied adjustment can be in paise already. Recognize only
  // whole subunits, with at most one unambiguous sign and no rupee symbol.
  const subunits = /^([+\-−]|\([+\-−]\)|minus|plus|माइनस|प्लस)?\s*(\d{1,9})\s*(?:पैसे|पैसा|paise|paisa|পয়সা|পয়সা|પૈસા|ਪੈਸੇ|ಪೈಸೆ|പൈസ|பைசா|పైసలు|ପଇସା|پیسے)$/iu.exec(value);
  if (subunits) {
    const cents = Number(subunits[2]);
    return cents && /[-−]|minus|माइनस/iu.test(subunits[1]) ? -cents : cents;
  }
  const m = /^(?:(₹|Rs\.?|INR)\s*)?([+\-−]|\([+\-−]\))?\s*(?:(₹|Rs\.?|INR)\s*)?([\d.,٫٬]*\d)$/iu.exec(value);
  if (!m || (m[1] && m[3])) throw new BillError('money', field);
  const amount = parseMoney(m[4], field);
  return amount && /[-−]/u.test(m[2]) ? -amount : amount;
}

export function parseQuantity(raw, field = 'qty') {
  const q = decimal(raw, 3, field, 'quantity', billLimits.qty * 1000);
  if (q === 0) throw new BillError('quantity', field);
  return q === null ? null : q / 1000;
}

function paise(amount, field) {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > billLimits.paise) {
    throw new BillError('money', field);
  }
  return amount;
}

export function thousandths(qty, field) {
  if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 ||
      qty > billLimits.qty || Math.round(qty * 1000) / 1000 !== qty) {
    throw new BillError('quantity', field);
  }
  return Math.round(qty * 1000);
}

export function lineAmount(qty, price, field = 'items') {
  const units = thousandths(qty, field + '.qty');
  const cents = paise(price, field + '.price');
  const value = Math.round(units * cents / 1000);
  // All valid results have an exact integer product below 10^12.
  if (value > billLimits.paise) throw new BillError('large', field + '.price');
  return value;
}

// Both modes use the same visible amount field. In line mode the printed
// amount already covers the whole quantity. Never round it to a unit price.
export function rowAmount(row, field = 'items') {
  if (row?.basis === 'line') {
    thousandths(row.qty, field + '.qty');
    return paise(row.lineAmount, field + '.price');
  }
  if (row?.basis != null && row.basis !== 'each') throw new BillError('basis', field + '.price');
  if (row?.basis == null && row?.lineAmount != null && row.price == null) {
    throw new BillError('basis', field + '.price');
  }
  const amount = lineAmount(row?.qty, row?.price, field);
  if (row.basis == null && row.lineAmount != null && row.lineAmount !== amount) {
    throw new BillError('basis', field + '.price');
  }
  return amount;
}

export function keyFor(name) {
  // Only match repeated labels and obvious spacing/unit variants. Never guess
  // that two different flavours or pack sizes are interchangeable.
  return normalDigits(name).toLowerCase().trim().replace(/\s+/gu, ' ')
    .replace(/(\d)\s*[×x]\s*(?=\d)/gu, '$1x')
    .replace(/(\d)\s+(?=(?:kg|ml|gm|g|l|pcs?)\b)/giu, '$1');
}

// "500" is not enough to match 500 ml of milk against 500 g of sugar.
// Use explicit unit conflicts to withhold a shortcut. Manual choices stay open.
const unitGroups = [
  "kg kgs kilogram kilograms किलो किलोग्राम किलोग्राम् किलोचं किलोको கிலோ కిలో కిలోలు కిలోల ಕೆಜಿ ಕಿಲೋ കിലോ കിലോയ്ക്ക് କିଲୋ কেজি কেজির কেজিরটা কিলো কিলোৰ ਕਿੱਲੋ ਕਿਲੋ કિલો કિલોનું کلو کِلو ڪلو ᱠᱤᱞᱚ ꯀꯤꯂꯣ",
  'g gm gms gram grams ग्राम ग्रॅम கிராம் గ్రా ಗ್ರಾಂ ഗ്രാം ଗ୍ରାମ গ্রাম ਗ੍ਰਾਮ ગ્રામ',
  'l lt ltr ltrs litre litres liter liters लीटर लिटर லி లీ ಲೀ ലി ଲିଟର লিটার ਲੀਟਰ લિટર',
  'ml mls millilitre millilitres milliliters मिली मिलीलीटर மிலி మి.లీ ಮಿಲಿ മിലി ମିଲି মিলি ਮਿਲੀ મિલી',
  'pc pcs piece pieces नग எண் పీసులు ನಗ എണ്ണം ଟି টি ਨਗ નંગ'
];
const unitIds = new Map(unitGroups.flatMap((words,i) => words.split(' ').map(word => [word.normalize('NFKC'),i])));
export const standardUnit = label => ['kg','g','L','ml','pcs'][unitIds.get(label.normalize('NFKC').toLowerCase())];
// Recognize only the exact built-in labels across languages. Two unfamiliar
// scripts, a price or a single matching pack size cannot identify a product.
const groceryNames = new Map([
  'atta|आटा|আটা|લોટ|ಗೋಧಿ ಹಿಟ್ಟು|ആട്ട|गव्हाचे पीठ|ଅଟା|ਆਟਾ|கோதுமை மாவு|గోధుమ పిండి',
  'milk|दूध|দুধ|દૂધ|ಹಾಲು|പാൽ|କ୍ଷୀର|ਦੁੱਧ|பால்|పాలు',
  'soap|साबुन|সাবান|સાબુ|ಸಾಬೂನು|സോപ്പ്|साबण|ସାବୁନ|ਸਾਬਣ|சோப்பு|సబ్బు'
].flatMap((row,i)=>row.split('|').map(word=>[keyFor(word),i])));

// Limit shortcuts to a named product and a single explicit trailing size.
// A barcode, a price or the first number of a bundle is too ambiguous.
function packCue(label) {
  const m = /^([^\d]+?)\s*(\d+(?:\.\d{1,3})?)\s*([\p{L}\p{M}.]+)$/u.exec(keyFor(label));
  if (!m || !/\p{L}/u.test(m[1])) return null;
  const unit = standardUnit(m[3]);
  if (!unit) return null;
  const base = unit === 'kg' ? 'g' : unit === 'L' ? 'ml' : unit;
  const size = Math.round(Number(m[2]) * 1000) * (base === unit ? 1 : 1000);
  if (!Number.isSafeInteger(size) || size < 1) return null;
  return { product:m[1], category:groceryNames.get(m[1]), base, size };
}

/** Show one possible match with an explicit size and a compatible product.
 * Even a unique suggestion is only a question. The shopper must opt in.
 * A match points to the planned label and never overwrites the printed one.
 */
export function matchChoices(item, expected) {
  const choices = [...new Set(expected.map(row => row.name.trim()).filter(Boolean))];
  const itemCue = packCue(item.name);
  if (!itemCue) return { choices, suggested:null };
  const exact = new Set(), compatibleSizes = new Map();
  for (const row of expected) {
    const cue = packCue(row.name);
    if (!cue || cue.base !== itemCue.base || cue.size !== itemCue.size) continue;
    const name = row.name.trim();
    compatibleSizes.set(name, cue.category);
    if (cue.product === itemCue.product) exact.add(name);
  }
  let suggested = null;
  if (exact.size === 1) suggested = [...exact][0];
  else if (!exact.size && compatibleSizes.size === 1 && itemCue.category != null) {
    const [[name,category]] = compatibleSizes;
    if (category === itemCue.category) suggested = name;
  }
  return { choices, suggested };
}

function summarize(lines, field, needsName) {
  if (!Array.isArray(lines) || lines.length > billLimits.rows) throw new BillError('rows', field);
  const groups = new Map();
  let sum = 0, hasLineAmounts = false;
  for (let i = 0; i < lines.length; i++) {
    const row = lines[i], at = field + '.' + i;
    if (!row || typeof row.name !== 'string' || row.name.length > billLimits.name ||
        (needsName && !row.name.trim())) throw new BillError('name', at + '.name');
    const amount = rowAmount(row, at);
    if (row.basis === 'line') hasLineAmounts = true;
    sum += amount;
    if (sum > billLimits.paise) throw new BillError('large', at + '.price');
    const name = row.name.trim();
    if (!name) continue;
    const key = keyFor(name);
    const group = groups.get(key) ?? { name, units: 0, cost: 0, lines: [], rates: new Map() };
    const units = Math.round(row.qty * 1000);
    group.units += units;
    if (row.basis === 'line') group.lineBased = true;
    else group.rates.set(row.price, (group.rates.get(row.price) || 0) + units);
    group.cost += amount;
    group.lines.push(i);
    groups.set(key, group);
  }
  return { sum, groups, hasLineAmounts };
}

/**
 * audit({items, total?, fees?, discount?, roundOff?, expected?})
 * - Use {name, qty, price} in paise per unit or {name, qty, basis:'line',
 *   lineAmount} in paise for the whole row. Resolve 'review' before auditing.
 * - total is the final printed amount. A missing total is different from zero.
 * - fees are additional charges only. Discount is a positive amount to subtract.
 * - roundOff is an explicit signed adjustment in paise, never a tolerance.
 * - expected is a pre-adjustment list. Equal totals can hide different items.
 * - For different scripts, set item.match to an existing planned name only
 *   after confirmation. An outdated match cannot hide a missing item.
 * - A positive mathDelta means the receipt's total exceeds the computed total.
 * - A positive planDelta means the printed amount exceeds the basket cost.
 */
export function audit({ items, total = null, fees = 0, discount = 0, roundOff = 0, expected = [] } = {}) {
  if (!Array.isArray(items) || !items.length) throw new BillError('empty', 'items');
  if (total !== null) paise(total, 'total');
  paise(fees, 'fees');
  paise(discount, 'discount');
  roundOff ??= 0;
  if (!Number.isSafeInteger(roundOff) || Math.abs(roundOff) > billLimits.paise) {
    throw new BillError('money', 'roundOff');
  }
  const plan = summarize(expected, 'expected', true);
  const hasPlan = expected.length > 0;
  const links = [];
  const resolved = items.map((row, index) => {
    if (!row || typeof row.name !== 'string' || !row.name.trim() || row.name.length > billLimits.name ||
        typeof row.match !== 'string' || row.match.length > billLimits.name ||
        !row.match.trim() || !plan.groups.has(keyFor(row.match))) return row;
    const name = plan.groups.get(keyFor(row.match)).name;
    links.push({ index, printed: row.name, planned: name });
    return { ...row, name };
  });
  const bill = summarize(resolved, 'items', hasPlan);
  const base = bill.sum + fees - discount;
  if (base < 0) throw new BillError('negative', 'discount');
  if (base > billLimits.paise) throw new BillError('large', 'fees');
  const calculated = base + roundOff;
  if (calculated < 0) throw new BillError('negative', 'roundOff');
  if (calculated > billLimits.paise) throw new BillError('large', 'roundOff');
  const differences = [], repeats = [];
  const keys = new Set([...bill.groups.keys(), ...plan.groups.keys()]);
  for (const key of keys) {
    const planned = plan.groups.get(key), billed = bill.groups.get(key);
    if (billed?.lines.length > 1) repeats.push({ name: billed.name, lines: [...billed.lines] });
    if (!hasPlan) continue;
    const quantity = (billed?.units ?? 0) / 1000;
    const plannedQty = (planned?.units ?? 0) / 1000;
    const amount = billed?.cost ?? 0, plannedAmount = planned?.cost ?? 0;
    let kind = !planned ? 'unplanned' : !billed ? 'missing' :
      quantity > plannedQty ? 'extra' : quantity < plannedQty ? 'fewer' : 'price';
    const lineBased = Boolean(planned?.lineBased || billed?.lineBased);
    if (kind === 'price' && lineBased) {
      // One unknown rate makes the whole group's rate distribution unknown.
      if (amount === plannedAmount) continue;
      kind = 'amount';
    }
    if (kind === 'price') {
      // Two at ₹31 and one each at ₹25 and ₹37 both add up to ₹62.
      // Compare quantity per selling price, independent of receipt order.
      const sameRates = billed.rates.size === planned.rates.size &&
        [...billed.rates].every(([price,units]) => planned.rates.get(price) === units);
      if (sameRates && amount === plannedAmount) continue;
      if (sameRates) kind = 'rounding';
      else if (amount === plannedAmount) kind = 'rates';
    }
    const diff = {
      name: billed?.name ?? planned.name, kind, quantity, plannedQty,
      amount, plannedAmount, delta: amount - plannedAmount,
      billedLines: billed?.lines ?? [], plannedLines: planned?.lines ?? []
    };
    if (lineBased) diff.lineBased = true;
    if (kind === 'rates' || (kind === 'price' && (billed.rates.size>1 || planned.rates.size>1))) {
      const buckets = group => [...group.rates].sort(([a],[b])=>a-b)
        .map(([price,units])=>({qty:units/1000,price}));
      diff.plannedRates = buckets(planned);
      diff.billedRates = buckets(billed);
    }
    differences.push(diff);
  }
  return {
    subtotal: bill.sum, fees, discount, roundOff, calculated, total,
    hasLineAmounts: bill.hasLineAmounts || plan.hasLineAmounts,
    expected: hasPlan ? plan.sum : null,
    mathDelta: total === null ? null : total - calculated,
    planDelta: hasPlan && total !== null ? total - plan.sum : null,
    itemDelta: hasPlan ? bill.sum - plan.sum : null,
    differences, repeats, links
  };
}

