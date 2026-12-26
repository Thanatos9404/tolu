// Amounts use a single unit throughout a basket (grams, millilitres or pieces).
// Prices are integer paise. This module deliberately makes no network calls.
export const limits = Object.freeze({
  quantity: 100_000, paise: 100_000_000, stock: 1_000_000, offers: 6
});

function integer(value, min, max, message) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(message);
  }
}

function validate(need, budget, offers) {
  integer(need, 1, limits.quantity, 'Enter a target of 1 to 100,000 whole g, ml or pieces.');
  if (budget != null) {
    integer(budget, 0, limits.paise, 'Enter a budget from ₹0 to ₹10,00,000 in whole paise.');
  }
  if (!Array.isArray(offers) || !offers.length || offers.length > limits.offers) {
    throw new RangeError('Add one to six pack options.');
  }
  for (let i = 0; i < offers.length; i++) {
    const pack = offers[i];
    const label = 'Pack ' + (i + 1);
    integer(pack?.size, 1, limits.quantity, label + ' needs a size of 1 to 100,000 whole g, ml or pieces.');
    integer(pack?.price, 1, limits.paise, label + ' needs a price from ₹0.01 to ₹10,00,000 in whole paise.');
    if (pack.limit != null) {
      integer(pack.limit, 0, limits.stock, label + ' stock must be a whole number from 0 to 10,00,000.');
    }
  }
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

/**
 * Minimise checkout cost for at least `need`. Break ties by less excess,
 * then fewer packs, then fewer packs from later rows. Offers are distinct
 * by position, even when their sizes and prices coincide. A finite stock of
 * zero means unavailable. Omitted or null stock means unlimited.
 *
 * If the best plan exceeds a supplied budget or the target is unreachable,
 * affordable is the largest quantity that budget buys, at the lowest cost.
 * With no usable packs this is the empty basket. No plan is silently rounded.
 */
export function solve(input) {
  return packIndex(input).result;
}

// Query the existing pack table for different residual demands. Every query
// is bounded by the original target, so a second DP is never needed.
export function packIndex(input) {
  const { need, offers, budget = null } = input ?? {};
  validate(need, budget, offers);

  // Every attainable quantity is a multiple of step. Rounding the *target*
  // up to the next step preserves the feasible set and every actual total.
  const step = offers.reduce((g, o) => o.limit === 0 ? g : gcd(g, o.size), 0) || need;
  const target = Math.ceil(need / step);
  const slots = 2 * (target + 1);

  // For each minimum demand d, slots 2d and 2d+1 hold its top two different
  // baskets. Adding a fixed set of packs preserves the order, so a third
  // subplan cannot become one of the top two. Demand zero starts empty.
  const costs = new Float64Array(slots).fill(Infinity);
  const amounts = new Uint32Array(slots);
  const packs = new Uint32Array(slots);
  const history = [];
  costs[0] = 0;

  for (const offer of offers) {
    const { size, price } = offer;
    const stock = offer.limit ?? Infinity;
    if (!stock) {
      history.push(null);
      continue;
    }

    // Store the count of this offer and a pointer into the preceding row.
    // These two numbers identify the physical basket, independent of the
    // order in which chunks were added. They also let us recover its counts.
    const taken = new Uint32Array(slots);
    const from = new Uint32Array(slots);
    for (let s = 0; s < slots; s++) from[s] = s;
    history.push({ taken, from });

    function insert(dest, source, count) {
      if (costs[source] === Infinity) return;
      const cost = costs[source] + count * price;
      if (cost > costs[dest + 1]) return;
      const origin = from[source];
      const own = taken[source] + count;
      const amount = amounts[source] + count * size;
      const total = packs[source] + count;
      for (let s = dest; s <= dest + 1; s++) {
        if (own === taken[s] && origin === from[s]) return;
        if (cost > costs[s]) continue;
        if (cost === costs[s]) {
          if (amount > amounts[s]) continue;
          if (amount === amounts[s]) {
            if (total > packs[s]) continue;
            if (total === packs[s] && (own > taken[s] ||
                (own === taken[s] && origin > from[s]))) continue;
          }
        }
        if (s === dest) {
          costs[s + 1] = costs[s];
          amounts[s + 1] = amounts[s];
          packs[s + 1] = packs[s];
          taken[s + 1] = taken[s];
          from[s + 1] = from[s];
        }
        costs[s] = cost;
        amounts[s] = amount;
        packs[s] = total;
        taken[s] = own;
        from[s] = origin;
        return;
      }
    }

    function addChunk(count, reusable) {
      const units = count * (size / step);
      // Forward iteration reuses a pack. Backward iteration consumes a
      // bounded chunk at most once, just like 0/1 knapsack.
      const end = reusable ? target + 1 : -1;
      const direction = reusable ? 1 : -1;
      for (let d = reusable ? 0 : target; d !== end; d += direction) {
        const dest = 2 * d;
        const source = 2 * Math.max(0, d - units);
        insert(dest, source, count);
        // The best plan at zero demand is always empty. Adding a pack
        // to its runner-up can never beat adding it to the empty basket.
        if (d > 0) insert(dest, source + 1, count);
      }
    }

    // With more than ceil(need/size)+1 copies, dropping one or two
    // still meets demand and costs less. Such a plan can never win or
    // be runner-up. Treat sufficiently large stocks as unbounded.
    if (stock >= Math.ceil(need / size) + 1) {
      addChunk(1, true);
    } else {
      // Chunks 1, 2, 4, ... and the remainder represent every count up
      // to stock. A remainder can duplicate a combination (handled above).
      for (let power = 1, left = stock; left > 0; power *= 2) {
        const count = Math.min(power, left);
        addChunk(count, false);
        left -= count;
      }
    }
  }

  function plan(slot) {
    if (costs[slot] === Infinity) return null;
    const counts = Array(offers.length).fill(0);
    const result = { counts, quantity: amounts[slot], cost: costs[slot] };
    for (let i = offers.length - 1; i >= 0; i--) {
      const row = history[i];
      if (!row) continue;
      counts[i] = row.taken[slot];
      slot = row.from[slot];
    }
    return result;
  }

  const best = plan(2 * target);
  const runnerUp = plan(2 * target + 1);
  const singles = offers.map(({ size, price, limit }, i) => {
    const n = Math.ceil(need / size);
    if (n > (limit ?? Infinity)) return null;
    const counts = Array(offers.length).fill(0);
    counts[i] = n;
    return { counts, quantity: size * n, cost: price * n };
  });
  const withinBudget = best !== null && (budget === null || best.cost <= budget);
  const shortfall = !best ? null : withinBudget ? 0 : best.cost - budget;
  function atLeast(amount, rank = 0) {
    integer(amount, 0, need, 'Residual demand must be between zero and the original target.');
    integer(rank, 0, 1, 'Only the first two results are retained.');
    return plan(2 * Math.ceil(amount / step) + rank);
  }
  // Return the best full basket if possible. Otherwise return the most
  // quantity that can be bought. A null cap means stock alone is binding.
  function upToTarget(cap) {
    if (cap != null) integer(cap, 0, limits.paise, 'Invalid budget.');
    let lo = 0, hi = target + 1;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2), cost = costs[2 * mid];
      if (cost < Infinity && (cap == null || cost <= cap)) lo = mid;
      else hi = mid;
    }
    return plan(2 * lo);
  }
  const affordable = budget !== null && !withinBudget ? upToTarget(budget) : null;
  return {
    result: { best, runnerUp, singles, affordable, withinBudget, shortfall },
    atLeast, upToTarget
  };
}
