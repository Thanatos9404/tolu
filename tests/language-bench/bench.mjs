/** Local scoring only. No key, network access, model calls or retries. */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = new URL('../../', import.meta.url);
export const { normalizeMoney, cleanDraft, inputs, locales } = await import(new URL('src/sarvam.js', root));
const { solve } = await import(new URL('public/lib/optimizer.js', root));

const freeze = v => {
  if (v && typeof v === 'object') {
    Object.values(v).forEach(freeze);
    Object.freeze(v);
  }
  return v;
};
export const cases = freeze(JSON.parse(readFileSync(new URL('cases.json', import.meta.url), 'utf8')));
export const fixtureHash = createHash('sha256').update(JSON.stringify(cases)).digest('hex');
// Independent gold values. Tolu returns integer grams and paise after cleanDraft.
export const expected = freeze({
  unit: 'g', need: 7000, budget: 40000,
  offers: [
    { size: 2000, price: 11900, limit: null },
    { size: 5000, price: 27800, limit: null },
    { size: 10000, price: 50150, limit: null }
  ]
});

export function validateCases() {
  const languages = cases.map(c => c.lang);
  if (languages.length !== 23 || new Set(languages).size !== 23 ||
      !isDeepStrictEqual([...inputs].sort(), [...languages].sort())) {
    throw new Error('Expected exactly one fixture for every Tolu input language');
  }
  const digitSets = new Set(), orders = new Set();
  let pairs = 0;
  for (const { lang, text, script, style } of cases) {
    const alphabet = new RegExp('\\p{Script=' + script + '}', 'u');
    const letters = [...text].filter(char => /\p{L}/u.test(char));
    if (!letters.length || !letters.every(char => alphabet.test(char)) ||
        /[\u0000-\u001f\ufffd<>]/u.test(text) || text.length > 950) {
      throw new Error(lang + ' has missing or unexpected writing');
    }
    if (!['request', 'note'].includes(style) || (locales.includes(lang) && style !== 'request')) {
      throw new Error(lang + ' needs an explicit fixture style');
    }
    // Every prompt starts with the quantity 7, followed by 400. Native
    // numeral sets for the same value let us count coverage without
    // treating languages with a shared script as different digit sets.
    digitSets.add(text.match(/\p{Nd}/u)?.[0]);
    const normalized = normalizeMoney(text);
    const tokens = normalized.match(/[0-9]+(?:\.[0-9]+)?/gu) ?? [];
    const pairsBySize = [2, 4, 6].map(i => tokens.slice(i, i + 2).join('='));
    if (tokens.length !== 8 || tokens[0] !== '7' || tokens[1] !== '400' ||
        !isDeepStrictEqual([...pairsBySize].sort(), ['10=501.50', '2=119', '5=278']) ||
        !normalized.includes('₹501.50')) {
      throw new Error(lang + ' did not keep fully paired amounts');
    }
    if (!text.match(/\p{Nd}\.\p{Nd}/u)) pairs++;
    orders.add(pairsBySize.join(','));
  }
  return { cases: cases.length, explicitPairs: pairs, decimalPrices: cases.length - pairs,
    digitSets: digitSets.size, offerOrders: orders.size, fixtureHash };
}

const same = isDeepStrictEqual;
const signature = (o, qty) => [o?.size, o?.price, qty];
const sorted = rows => rows.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]));
const bag = (plan, offers) => !plan ? null : sorted(plan.counts.flatMap((qty, i) =>
  qty ? [signature(offers[i], qty)] : []));

// Separate example arithmetic from transcription fidelity. A wrong price for
// a pack we didn't buy can still lead to the right ₹397 checkout.
function simulate(draft, offers) {
  const result = { plan397: false, fallback390: false, paiseBoundary: false };
  if (draft?.unit !== 'g' || offers.length < 1 || offers.length > 6) return result;
  try {
    const plan = solve({ need: draft.need, budget: draft.budget, offers });
    result.plan397 = draft.need === 7000 && draft.budget === 40000 && plan.withinBudget &&
      plan.best?.quantity === 7000 && plan.best.cost === 39700 &&
      same(bag(plan.best, offers), [[2000,11900,1], [5000,27800,1]]);
  } catch (error) { if (!(error instanceof RangeError)) throw error; }
  // These two stress tests intentionally replace the target and budget.
  // They use the same extracted offers without requesting another prediction.
  try {
    const low = solve({ need: 7000, budget: 39000, offers });
    result.fallback390 = !low.withinBudget && low.shortfall === 700 &&
      low.affordable?.cost === 35700 && low.affordable.quantity === 6000 &&
      same(bag(low.affordable, offers), [[2000,11900,3]]);
    const close = solve({ need: 10000, budget: 50149, offers });
    result.paiseBoundary = !close.withinBudget && close.shortfall === 1 &&
      close.best?.cost === 50150 && close.best.quantity === 10000 &&
      same(bag(close.best, offers), [[10000,50150,1]]) &&
      close.affordable?.cost === 47600 && close.affordable.quantity === 8000 &&
      same(bag(close.affordable, offers), [[2000,11900,4]]);
  } catch (error) { if (!(error instanceof RangeError)) throw error; }
  return result;
}

/** Pass an already normalized extract() draft or /api/read {draft,terms} fields.
 * Never pass the raw provider JSON with its rupee amounts here. */
export function compare(draft, terms) {
  const offers = Array.isArray(draft?.offers) ? draft.offers : [];
  const shape = offers.length === 3 && offers.every(o => o && o.limit == null);
  const sizes = shape && same(offers.map(o => o.size).sort((a,b) => a - b), [2000,5000,10000]);
  const correct = expected.offers.map(row => {
    const found = offers.filter(o => o?.size === row.size);
    return found.length === 1 && found[0].price === row.price;
  });
  const numbers = {
    unit: draft?.unit === expected.unit, need: draft?.need === expected.need,
    budget: draft?.budget === expected.budget, sizes,
    twoKg: correct[0], fiveKg: correct[1], tenKgPaise: correct[2]
  };
  const termsChecked = terms?.unchecked !== true && typeof terms?.mixed === 'boolean' &&
    typeof terms?.conditions === 'boolean';
  const exact = Object.values(numbers).every(Boolean);
  const plans = simulate(draft, offers);
  return {
    exact, ...numbers, ...plans,
    namePresent: typeof draft?.name === 'string' && !!draft.name.trim(),
    caution: typeof draft?.caution === 'boolean' ? draft.caution : null,
    termsChecked,
    mixed: termsChecked ? terms.mixed : null,
    conditions: termsChecked ? terms.conditions : null,
    mismatches: Object.keys(numbers).filter(field => !numbers[field])
  };
}

function counts(rows) {
  const count = property => rows.filter(row => row[property] === true).length;
  return Object.fromEntries([['total', rows.length], ...[
    'attempted', 'received', 'exact', 'unit', 'need', 'budget', 'sizes',
    'twoKg', 'fiveKg', 'tenKgPaise', 'plan397', 'fallback390', 'paiseBoundary',
    'namePresent', 'caution', 'termsChecked', 'mixed', 'conditions'
  ].map(field => [field, count(field)])]);
}

/** One row per attempted language. Reject retries or unknown codes. Count
 * missing and failed rows explicitly so a partial run cannot score 23/23. */
export function summarize(rows) {
  if (!Array.isArray(rows)) throw new Error('Expected an array of prediction rows');
  const byLanguage = new Map();
  for (const row of rows) {
    if (!inputs.includes(row?.lang)) throw new Error('Unknown or missing language code');
    if (byLanguage.has(row.lang)) throw new Error('Duplicate prediction for ' + row.lang);
    byLanguage.set(row.lang, row);
  }
  const results = cases.map(({ lang, language, style }) => {
    const row = byLanguage.get(lang);
    return { lang, language, style, attempted: !!row,
      received: !!row?.draft && Array.isArray(row.draft.offers),
      ...compare(row?.draft, row?.terms) };
  });
  return { fixtureHash,
    total: counts(results),
    core: counts(results.filter(r => locales.includes(r.lang))),
    additional: counts(results.filter(r => !locales.includes(r.lang))),
    missing: results.filter(r => !r.attempted).map(r => r.lang),
    unavailable: results.filter(r => r.attempted && !r.received).map(r => r.lang),
    results };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const check = validateCases();
  if (!process.argv[2]) {
    console.log('Offline fixture integrity only. No extraction requests or accuracy scores.');
    console.log(JSON.stringify(check, null, 2));
  } else {
    const predictions = JSON.parse(readFileSync(process.argv[2], 'utf8'));
    console.log(JSON.stringify(summarize(predictions), null, 2));
  }
}
