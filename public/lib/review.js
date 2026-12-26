// A clarification changes what can be accepted, not just the colour of a
// warning. The Worker, the browser and the recorded-response test share this.
export const reasons = Object.freeze([
  'clear','amount','size','price','unit','mixed','stock','condition','loose','budget','unclear'
]);

export function reviewOf(draft,terms={},fromPhoto=false) {
  if (!draft) return 'unclear';
  const decision=draft.review;
  if (decision && decision!=='clear') return reasons.includes(decision)?decision:'unclear';
  if (terms?.mixed) return 'mixed';
  if (terms?.conditions) return 'condition';
  if (!draft.unit) return 'unit';
  if (!draft.offers?.length) return 'unclear';
  if (draft.offers.some(o=>o.price==null)) return 'price';
  // A literal-size disagreement already blocks calculation. Keep partially
  // transcribed rows and focus the exact field that must be typed by hand.
  if (draft.checkSizes) return null;
  if (draft.offers.some(o=>o.size==null)) return 'size';
  if (!fromPhoto && draft.need==null) return 'amount';
  // The original shelf-photo reader supplies a caution flag, without a
  // reason code. Do not automatically treat an unqualified price as valid.
  if ((draft.caution && !draft.advisory) || terms?.unchecked) return 'unclear';
  return null;
}
