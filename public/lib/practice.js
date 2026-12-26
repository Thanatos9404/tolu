// These four public fixtures are the complete list of permitted practice
// links. A URL never supplies pack names, prices or free-form content.
export const rounds = ['atta', 'tight', 'milk', 'last'];

export function shelf(key) {
  if (!rounds.includes(key)) return null;
  const milk = key === 'milk' || key === 'last';
  return milk ? {
    type: 'milk', need: 1000, unit: 'ml', budget: 6900,
    offers: [
      { size: 500, price: 3400, limit: key === 'milk' ? 2 : 1 },
      { size: 1000, price: 8000, limit: 1 }
    ]
  } : {
    type: 'atta', need: 7000, unit: 'g', budget: key === 'atta' ? 40000 : 39000,
    offers: [
      { size: 2000, price: 11900 },
      { size: 5000, price: 27800 },
      { size: 10000, price: 50150 }
    ]
  };
}

// Use the same row format as an editable Pack Picker comparison. Opening
// an example does not save it over an earlier shopping session.
export function example(key) {
  const input = shelf(key);
  if (!input) return null;
  const milk = input.type === 'milk', source = milk ? 'cartons' : 'atta';
  const unit = milk ? 'L' : 'kg';
  return {
    name: milk ? 'Milk' : 'Atta',
    need: String(input.need / 1000), unit, budget: String(input.budget / 100),
    source, sampleName: source, limited: milk,
    offers: input.offers.map(({ size, price, limit }) => ({
      size: String(size < 1000 ? size : size / 1000), unit: size < 1000 ? input.unit : unit,
      price: (price / 100).toFixed(price % 100 ? 2 : 0), limit: limit == null ? '' : String(limit)
    }))
  };
}

export function totalsForPick(input, counts) {
  if (!Array.isArray(counts) || counts.length !== input.offers.length) throw new Error('Invalid counts');
  let cost = 0, quantity = 0;
  input.offers.forEach(({price, size, limit}, i) => {
    const n = counts[i];
    if (!Number.isInteger(n) || n < 0 || n > (limit ?? 9)) throw new Error('Invalid pack count');
    cost += n * price;
    quantity += n * size;
  });
  return {cost, quantity};
}
