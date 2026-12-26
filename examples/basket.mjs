import {solve} from '../public/lib/optimizer.js';
import {reviewOf} from '../public/lib/review.js';

export const sample={
  name:'Atta',need:7000,budget:40000,unit:'g',
  offers:[{size:2000,price:11900},{size:5000,price:27800},{size:10000,price:50150}]
};

// This CLI has one known Hindi input and a corresponding receipt photo.
// Stop on a transcription mismatch. Never overwrite a model result with the fixture.
export function plannedBasket(draft,terms={}) {
  const reason=reviewOf(draft,terms);
  if(reason||draft.checkSizes)throw new Error('Review the draft before calculating. Check '+(reason||'sizes')+'.');
  const signature=d=>JSON.stringify([
    d.need,d.budget,d.unit,
    d.offers.map(o=>[o.size,o.price,o.limit??null]).sort(([a],[b])=>a-b)
  ]);
  if(signature(draft)!==signature(sample))throw new Error('The reading differs from the example. Check the Hindi note and shelf prices.');
  const {best}=solve(draft);
  if(!best||best.quantity<draft.need||best.cost>draft.budget)throw new Error('No full basket in budget');
  const expected=draft.offers.map((o,i)=>({ ...o,qty:best.counts[i] }))
    .filter(o=>o.qty>0).sort((a,b)=>b.size-a.size)
    .map(o=>({name:'Atta '+o.size/1000+' kg',qty:o.qty,price:o.price}));
  return {best,expected};
}
