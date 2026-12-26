// Compare one grocery by weight. Money is integer paise, weight is whole g.
// Rate is paise per kg. Weigh the loose part once, even if it spans many steps.
import {limits,packIndex} from './optimizer.js';

function whole(n, min, max, message) {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new RangeError(message);
  return n;
}

function charge(grams, rate) {
  // Round half up at one paise. The largest product is 10^13, exactly
  // representable, and the divisor converts grams to kg, matching Bill Check.
  return Math.floor((grams * rate + 500) / 1000);
}

function order(a,b) {
  // Each loose purchase is one bag. Prefer fewer bags, then less loose
  // weight, then earlier pack rows. Compare equal quantities for ties.
  const bags = p=>p.counts.reduce((n,c)=>n+c, p.loose > 0 ? 1 : 0);
  const value = a.cost-b.cost || a.quantity-b.quantity || bags(a)-bags(b) || a.loose-b.loose;
  if (value) return value;
  for (let i=a.counts.length-1; i>=0; i--) {
    if (a.counts[i]!==b.counts[i]) return a.counts[i]-b.counts[i];
  }
  return 0;
}

function combine(plan, loose, looseCost) {
  if (!plan) return null;
  return {
    counts:plan.counts, loose, looseCost,
    cost:plan.cost+looseCost, quantity:plan.quantity+loose
  };
}

/**
 * Compare packs with a loose offer. A shop quoting 250 g steps weighs 250 g,
 * 500 g, etc., in a single transaction. A minimum must be a multiple of step.
 * With mixing off, loose-only and packs-only are the only candidate types.
 * Null stock means available up to our 100 kg limit. Empty stock means none.
 * A partial answer is always separate from the price of meeting the target.
 */
export function solveLoose(input) {
  const {need,unit,offers,budget=null,loose,allowMix=false}=input??{};
  if (unit!=='g') throw new RangeError('Enter weights in grams and a loose price per kilogram.');
  if (typeof allowMix!=='boolean') throw new RangeError('Choose whether the two forms can be mixed.');
  if (!Array.isArray(offers)||!offers.length||offers.length>limits.offers-1) {
    throw new RangeError('Enter one to five packaged options and one loose offer.');
  }
  const rate=whole(loose?.rate,1,limits.paise,'Use a positive price in paise per kg.');
  const step=whole(loose.step,1,limits.quantity,'Enter the weighing increment in whole grams.');
  const minimum=whole(loose.minimum??step,step,limits.quantity,'Check the minimum loose purchase.');
  if (minimum%step) throw new RangeError('The minimum must be a whole number of weighing increments.');
  if (minimum*rate<500) throw new RangeError('A minimum purchase must cost at least half a paisa.');
  const stock=whole(loose.stock??limits.quantity,0,limits.quantity,'Loose stock must be in whole grams.');
  const index=packIndex({need,budget,offers});
  const empty=index.atLeast(0);
  const packOnly=combine(index.result.best,0,0);
  let best=packOnly,runnerUp=combine(index.result.runnerUp,0,0);
  const enough=Math.max(minimum,Math.ceil(need/step)*step);
  const looseOnly=enough<=stock ? combine(empty,enough,charge(enough,rate)) : null;
  // Above the first loose-only amount that meets the target, at most one
  // additional step can be runner-up. Costs never decrease with weight.
  const end=Math.min(stock,enough+step);

  const consider=plan=>{
    if (!plan) return;
    if (!best || order(plan,best)<0) {runnerUp=best;best=plan;}
    else if (!runnerUp || order(plan,runnerUp)<0) runnerUp=plan;
  };
  if (allowMix) {
    for (let grams=minimum; grams<=end; grams+=step) {
      const due=charge(grams,rate),remaining=Math.max(0,need-grams);
      // Addition of a single fixed loose bag preserves the pack ordering.
      // Third-place packaged plans therefore cannot place in the top two.
      consider(combine(index.atLeast(remaining),grams,due));
      consider(combine(index.atLeast(remaining,1),grams,due));
    }
  } else if (looseOnly) {
    consider(looseOnly);
    if (enough+step<=stock) consider(combine(empty,enough+step,charge(enough+step,rate)));
  }

  const withinBudget=best!==null&&(budget===null||best.cost<=budget);
  let affordable=null;
  if (!withinBudget) {
    affordable=combine(index.upToTarget(budget),0,0);
    // Even with no budget, show the missing quantity if stock runs out.
    for (let grams=minimum; grams<need && grams<=stock; grams+=step) {
      const due=charge(grams,rate);
      if (budget!==null && due>budget) break;
      const packed=allowMix ? index.upToTarget(budget===null ? null : budget-due) : empty;
      const partial=combine(packed,grams,due);
      if (partial.quantity>affordable.quantity ||
          (partial.quantity===affordable.quantity&&order(partial,affordable)<0)) affordable=partial;
    }
  }
  return {
    best,runnerUp,packOnly,looseOnly,affordable,withinBudget,
    shortfall:best===null ? null : withinBudget ? 0 : best.cost-budget
  };
}
