import { normalDigits, standardUnit } from '../public/lib/audit.js';

// Only normalize a literal amount next to a known unit. Keep the shopper's
// original transcript in the browser for comparison. Never infer a price.
const units = { kg: ['g',1000], g: ['g',1], L: ['ml',1000], ml: ['ml',1], pcs: ['pcs',1] };
export function packText(source) {
  const measures = [];
  const text = normalDigits(source).replace(/(?<![\d.,\p{L}])(\d{1,6}(?:\.\d{1,3})?)\s*([\p{L}\p{M}]+(?:\.[\p{L}\p{M}]+)*)/gu,
    (full, digits, word) => {
      const code = standardUnit(word);
      if (!code) return full;
      const [unit,factor] = units[code];
      const n = Math.round(Number(digits) * 1000) * factor / 1000;
      if (!Number.isInteger(n) || n < 1 || n > 100000) return full;
      measures.push({unit, n});
      return digits + ' ' + code;
    });
  return {text, measures};
}

// When every requested and offered size can be checked independently, leave
// an unsupported size blank for the shopper. A 2 x 500 g offer can correctly
// be 1 kg even if the combined amount never appeared in the request.
export function guardMeasures(draft, evidence) {
  const {text, measures} = evidence;
  if (!draft.unit || !draft.offers.length || /\d\s*(?:x|×|\*|packs?\s+of)\s*\d/iu.test(text)) return draft;
  const same = measures.filter(m => m.unit === draft.unit);
  if (same.length !== measures.length || same.length < 2 ||
      same.length !== draft.offers.length + Number(draft.need != null)) return draft;
  const referenced = new Set(same.map(m => m.n));
  const unknown = draft.offers.flatMap((o,i) => o.size && !referenced.has(o.size) ? [i] : []);
  const target = draft.need != null && !referenced.has(draft.need);
  if (!target && !unknown.length) return draft;
  // A warning is safer than substituting a possible price/size association.
  return {
    ...draft, caution: true, checkSizes: { rows: unknown, target },
    need: target ? null : draft.need,
    offers: draft.offers.map((offer,i) => unknown.includes(i) ? { ...offer, size: null } : offer)
  };
}
