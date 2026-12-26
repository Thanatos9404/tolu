import { normalDigits, standardUnit } from '../public/lib/audit.js';
import { shelfSignal } from './shelf-signals.js';

// Only normalize a literal amount next to a known unit. Keep the shopper's
// original transcript in the browser for comparison. Never infer a price.
const units = { kg: ['g',1000], g: ['g',1], L: ['ml',1000], ml: ['ml',1], pcs: ['pcs',1] };
const followsCurrency = (source,offset) => /(?:₹|(?:^|\s)rs\.?)\s*$/iu.test(source.slice(Math.max(0,offset-9),offset));
export function packText(source) {
  const canonical = normalDigits(source).replace(/(?<![\d.,\p{L}])(\d{1,6}(?:\.\d{1,3})?)\s*([\p{L}\p{M}]+(?:\.[\p{L}\p{M}]+)*)/gu,
    (full, digits, word, offset, original) => {
      if (followsCurrency(original,offset)) return full;
      const code = standardUnit(word);
      if (!code) return full;
      const [unit,factor] = units[code];
      const n = Math.round(Number(digits) * 1000) * factor / 1000;
      if (!Number.isInteger(n) || n < 1 || n > 100000) return full;
      return digits + ' ' + code;
    });
  // A compound measure needs both units, descending, with no comma, price
  // or conjunction between them. Do not join a row of adjacent shelf sizes
  // followed by a price. Preserve the original note for shopper review.
  const text=canonical.replace(/(?<![\d.,₹×*])(\d{1,3})\s+(kg|L)\s+(\d{1,3})\s+(g|ml)(?![\p{L}\p{M}]|\s*(?:₹|Rs\.?\s*\d|@|for\s+\d))/gu,
    (full,whole,major,part,minor,offset,source)=>{
      if (followsCurrency(source,offset) || units[major][0]!==minor || !Number(part) || !Number(whole) ||
        /(?:[×*]|\d\s*x)\s*$/i.test(source.slice(Math.max(0,offset-6),offset)))return full;
      const total=Number(whole)*1000+Number(part);
      return total<=100000?total+' '+minor:full;
    });
  const measures=[];
  for (const m of text.matchAll(/(?<![\d.,\p{L}])(\d{1,6}(?:\.\d{1,3})?) (kg|g|L|ml|pcs)(?![\p{L}\p{M}])/gu)) {
    if (followsCurrency(text,m.index))continue;
    const [unit,factor]=units[m[2]],n=Math.round(Number(m[1])*1000)*factor/1000;
    if (Number.isInteger(n)&&n>0&&n<=100000)measures.push({unit,n});
  }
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

// A family size or serving count is not a weight or volume. When each
// explicit measure is already used by a pack, a model's extra target has
// no independent source. Retain requests like 'half a kilo' or 'one litre'
// where the unit appears in words as well as next to the pack sizes.
export function onlyShelfSizes(draft,{text,measures}){
  if (!draft.need || !['g','ml'].includes(draft.unit) ||
      draft.offers.length!==measures.length || !measures.length) return false;
  const names=[...text.matchAll(/[\p{L}\p{M}]+(?:\.[\p{L}\p{M}]+)*/gu)];
  let count=0;
  for (const [word] of names){
    const code=standardUnit(word);
    if (code&&units[code][0]===draft.unit)count++;
    else if(draft.unit==='g' && /^kilos?$/i.test(word))count++;
    else if (!code && word.length>3) {
      // A declined or compound word can contain a unit without being a
      // literal label. Keep the shopper's words and avoid a false block.
      for(let end=3;end<Math.min(word.length,24);end++){
        const prefix=standardUnit(word.slice(0,end));
        if(prefix&&units[prefix][0]===draft.unit)return false;
      }
    }
  }
  if (count!==measures.length)return false;
  const sizes=draft.offers.map(o=>o.size).sort((a,b)=>a-b);
  return measures.every(m=>m.unit===draft.unit) &&
    measures.map(m=>m.n).sort((a,b)=>a-b).every((n,i)=>n===sizes[i]);
}

// An extraction can look complete even though the original contains a
// second unit, an unavailable pack or another currency amount. These checks
// can only ask a question. They never insert numbers into a shopping plan.
export function guardNote(draft,{text,measures}) {
  const hold=review=>({...draft,caution:true,review});
  const signal=shelfSignal(text);
  if (signal)return hold(signal);
  const dimensions=new Set(measures.map(m=>m.unit).filter(unit=>unit!=='pcs'));
  if (dimensions.size>1 || (dimensions.size===1 && draft.unit && !dimensions.has(draft.unit)))
    return hold(dimensions.size>1&&draft.unit==='pcs'?'mixed':'unit');
  // Count spelled-out units as well when the transcript itself raises
  // doubt, e.g. 'grams or millilitres?' without a number beside both.
  if (draft.review==='unit'||/(?:\bor\b|की|या|અથવા|किंवा)/iu.test(text)) {
    const unitsSeen=new Set(dimensions);
    for(const match of text.matchAll(/[\p{L}\p{M}]+(?:\.[\p{L}\p{M}]+)*/gu)) {
      const code=standardUnit(match[0]);
      if(code&&code!=='pcs')unitsSeen.add(units[code][0]);
    }
    if(unitsSeen.size>1)return hold('unit');
  }
  if (/\b(?:sold out|out of stock|limited stock|only (?:one|two|three|\d+) (?:[^।.!?,]{0,32} )?(?:left|available|in stock))\b|स्टॉक में सिर्फ|खत्म हो गया|स्टॉक खत्म/iu.test(text)) return hold('stock');
  if (/\b(?:sold loose|sold by weight|loose (?:flour|rice|sugar)|by the scoop)\b|खुला |खुली |तौल कर|तौल के/iu.test(text)) return hold('loose');

  // If the note has two different prices for one size the lower one may
  // refer to another variety, a member price or an outdated label.
  if (/\s(?:and|or|और|व|અને|आणि|aur)\s|[+&]/iu.test(draft.name))return hold('mixed');
  const pricePerSize=new Map();
  for (const {size,price} of draft.offers){
    if (size==null||price==null)continue;
    if (pricePerSize.has(size)&&pricePerSize.get(size)!==price) return hold('price');
    pricePerSize.set(size,price);
  }
  // A missing budget sometimes comes back as a zero. Do not treat the
  // shopper as having no money or silently change a possible zero to infinity.
  if (draft.budget===0&&!/(?:^|[^\d.])0(?:\.00?)?(?!\d|\.\d)|\bzero\b|शून्य|शुन्य|જીરો/iu.test(text))
    return hold('budget');
  const amounts=new Set(draft.offers.map(o=>o.price));
  if (draft.budget!=null) amounts.add(draft.budget);
  const prices=[...text.matchAll(/(?:₹|(?<!\p{L})rs\.?)\s*(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)(?!\d|\.\d|\s*%)/giu)];
  // Corrections or MRP + offer pairs can legitimately remove an amount.
  const correction=/\b(?:sorry|correction|actually|was|mrp|instead|old price|now|nahi)\b|नहीं|गलत|दुरुस्ती|બદલે/iu.test(text);
  for(const m of prices){
    const value=Math.round(Number(m[1].replaceAll(',',''))*100);
    const before=text.slice(Math.max(0,m.index-34),m.index);
    const after=text.slice(m.index+m[0].length,m.index+m[0].length+24);
    const cap=/(?:budget|can spend|have got|on me|can pay|up to|spend at most|with me|मेरे पास|बजट|mere paas)\s*(?:is|of|:|है)?\s*$/iu.test(before) ||
      /^\s*(?:enough|in (?:cash|my wallet)|to spend|tak\b|तक(?:\s|$))/iu.test(after);
    if (cap && draft.budget!==value && !correction) return hold('budget');
    if (!amounts.has(value) && !correction) return hold('price');
  }
  if (onlyShelfSizes(draft,{text,measures}))return hold('amount');
  // Generic product/unit/amount guesses alone were noisy in our first
  // offline evaluation. Keep them as visible, explicit review prompts
  // when the fields are complete. Missing values and Prism still block.
  if (['amount','mixed','unit'].includes(draft.review)) {
    const {review,...rest}=draft;
    return {...rest,advisory:review};
  }
  return draft;
}
