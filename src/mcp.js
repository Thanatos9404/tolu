// Tolu for Sarvam Cowork. Stateless Streamable HTTP, one read-only tool.
// No env argument, fetch(), file access, names, uploads or account identifiers.
import { solve, limits } from '../public/lib/optimizer.js';

const version = '2026-07-28';
const previous = ['2025-11-25', '2025-06-18', '2025-03-26'];
const supported = [version, ...previous];
const serverInfo = { name: 'tolu', title: 'Tolu Pack Picker', version: '1.0.0' };
const capabilities = { tools: {} };
const instructions =
  'Compare whole packs of the same item. Use shelf prices in Indian rupees. Ask the shopper to confirm unclear quantities, units, offers or stock.';
const units = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], L: ['ml', 1000], pcs: ['pcs', 1] };
const unitSchema = { type: 'string', enum: Object.keys(units) };
const amount = { type: 'number', minimum: 0.001, maximum: 100000 };
const money = { type: 'number', maximum: limits.paise / 100 };
const tool = {
  name: 'pack_picker',
  title: 'Find the cheapest mix of packs',
  description:
    'Compare 1–6 offers for a single interchangeable grocery item. Provide the minimum quantity, each pack size and unit, and the price for one whole pack in rupees. Mix kg with g or L with ml. If a budget is too low, also find the most it can buy. Never places an order.',
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['need', 'unit', 'offers'],
    properties: {
      need: { ...amount, description: 'Minimum desired quantity, e.g. 7 with unit kg.' },
      unit: unitSchema,
      budget_rupees: {
        ...money,
        minimum: 0,
        description: 'Optional total available in rupees. Omit for no cap.'
      },
      offers: {
        type: 'array',
        minItems: 1,
        maxItems: limits.offers,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['size', 'unit', 'price_rupees'],
          properties: {
            size: { ...amount, description: 'Quantity in one whole pack.' },
            unit: unitSchema,
            price_rupees: {
              ...money,
              minimum: 0.01,
              description: 'Price for one pack in rupees, e.g. 501.50.'
            },
            stock: {
              type: 'integer',
              minimum: 0,
              maximum: limits.stock,
              description: 'Maximum available packs. Omit if unlimited.'
            }
          }
        }
      }
    }
  }
};

const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const validKeys = (v, keys) => record(v) && Object.keys(v).every((k) => Object.hasOwn(keys, k));
function check(ok, message) {
  if (!ok) throw new RangeError(message);
}

// Compare the decimal digits directly, including prices like 0.29 which
// cannot be represented exactly as binary floats. Never silently round.
function scaled(value, scale, min, max, message) {
  check(Number.isFinite(value) && value >= 0 && value <= max / scale, message);
  const [whole, fraction = ''] = String(value).split('.');
  const digits = String(scale).length - 1;
  check(/^\d+$/.test(whole) && /^\d*$/.test(fraction) && fraction.length <= digits, message);
  const result = Number(whole + fraction.padEnd(digits, '0'));
  check(Number.isSafeInteger(result) && result >= min && result <= max, message);
  return result;
}
function quantity(n, unit, base) {
  check(typeof unit === 'string' && Object.hasOwn(units, unit), 'Use g, kg, ml, L or pcs.');
  const [family, scale] = units[unit];
  check(
    !base || base === family,
    'Compare a single item by mass, volume or count. Do not mix those measures.'
  );
  return scaled(n, scale, 1, limits.quantity, 'Use 1 to 100,000 whole grams, millilitres or pieces.');
}
function paise(n, minimum = 1) {
  return scaled(
    n,
    100,
    minimum,
    limits.paise,
    'Use rupees up to 10,00,000 with at most two decimals. Pack prices must be positive.'
  );
}

function bounded(input) {
  const fields = tool.inputSchema.properties;
  check(validKeys(input, fields), 'Supply only need, unit, offers and optional budget_rupees.');
  const need = quantity(input.need, input.unit);
  const unit = units[input.unit][0];
  const budget = input.budget_rupees === undefined ? null : paise(input.budget_rupees, 0);
  check(
    Array.isArray(input.offers) && input.offers.length >= 1 && input.offers.length <= limits.offers,
    'Give one to six offers.'
  );
  let step = 0,
    passes = 0;
  const offers = input.offers.map((offer) => {
    check(
      validKeys(offer, fields.offers.items.properties),
      'Each offer uses size, unit, price_rupees and optional stock.'
    );
    const { stock: limit } = offer;
    check(
      limit === undefined || (Number.isSafeInteger(limit) && limit >= 0 && limit <= limits.stock),
      'Stock must be a whole number of packs from 0 to 10,00,000.'
    );
    const size = quantity(offer.size, offer.unit, unit);
    if (limit !== 0) {
      let b = size;
      while (b) [step, b] = [b, step % b];
      passes += limit === undefined || limit > Math.ceil(need / size) ? 1 : Math.ceil(Math.log2(limit + 1));
    }
    return { size, price: paise(offer.price_rupees), limit };
  });
  // Bound the solver's work on the public edge. Fine-grained large problems
  // still work in the browser, where the shopper has the full calculation.
  check(
    passes * (1 + Math.ceil(need / (step || need))) <= 20000,
    'These stock limits and sizes need a larger calculation. Use the browser Pack Picker at /packs/ with the original numbers.'
  );
  return { need, unit, budget, offers };
}

const rupees = (n) => '₹' + (n / 100).toFixed(n % 100 ? 2 : 0);
const measure = (n, u) => (u !== 'pcs' && n >= 1000 ? n / 1000 + (u === 'g' ? ' kg' : ' L') : n + ' ' + u);
function calculate(args) {
  const { need, unit, budget, offers } = bounded(args);
  const { best, withinBudget, shortfall, affordable, runnerUp } = solve({ need, budget, offers });
  const plan = (p) =>
    p && {
      quantity: p.quantity,
      total_rupees: p.cost / 100,
      packs: p.counts.flatMap((count, i) =>
        count
          ? [
              {
                offer: i + 1,
                count,
                size: offers[i].size,
                price_rupees: offers[i].price / 100,
                subtotal_rupees: (count * offers[i].price) / 100
              }
            ]
          : []
      )
    };
  const checkout = (p) => {
    const rows = p.counts.flatMap((count, i) =>
      count
        ? [count + ' × ' + measure(offers[i].size, unit) + ' at ' + rupees(offers[i].price) + ' each']
        : []
    );
    return rows.join(' + ') + ' = ' + measure(p.quantity, unit) + ' for ' + rupees(p.cost) + '.';
  };
  const lines = [];
  if (!best) lines.push('The listed stock cannot cover ' + measure(need, unit) + '.');
  else {
    lines.push('Lowest checkout for at least ' + measure(need, unit) + ' — ' + checkout(best));
    if (budget !== null)
      lines.push(
        withinBudget ? rupees(budget - best.cost) + ' left.' : rupees(shortfall) + ' over budget.'
      );
    if (runnerUp && withinBudget) {
      const note = budget !== null && runnerUp.cost > budget ? ' (over budget)' : '';
      lines.push('Next mix by price' + note + ' — ' + checkout(runnerUp));
    }
  }
  if (affordable) {
    if (!affordable.quantity) lines.push('No available pack fits this budget.');
    else
      lines.push(
        'Most within budget — ' +
          checkout(affordable) +
          ' Still short by ' +
          measure(need - affordable.quantity, unit) +
          '.'
      );
  }
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    isError: false,
    structuredContent: {
      unit,
      need,
      budget_rupees: budget === null ? null : budget / 100,
      status: !best ? 'insufficient_stock' : withinBudget ? 'meets_target' : 'over_budget',
      cheapest: plan(best),
      next_by_cost: plan(runnerUp),
      max_under_budget: plan(affordable),
      remaining_rupees: best && withinBudget && budget !== null ? (budget - best.cost) / 100 : null,
      shortfall_rupees: shortfall === null || budget === null ? null : shortfall / 100
    }
  };
}

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const maxBytes = 12288;
async function readBody(request) {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const bytes = new Uint8Array(maxBytes);
  let count = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (count + value.length > maxBytes) {
        reader.cancel().catch(() => {});
        throw new RangeError();
      }
      bytes.set(value, count);
      count += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, count)));
}

function nameHeader(value) {
  if (!value || !value.startsWith('=?base64?')) return value;
  if (value.length > 300 || !value.endsWith('?=')) return null;
  try {
    const raw = Uint8Array.from(atob(value.slice(9, -2)), (ch) => ch.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    return null;
  }
}

export async function handleMcp(request) {
  const h = request.headers;
  if (h.has('origin') && h.get('origin') !== new URL(request.url).origin)
    return new Response(null, { status: 403, headers });
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
  if (h.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return new Response(null, { status: 415, headers });
  const versionHeader = h.get('mcp-protocol-version');
  let id = null;
  const fail = (code, message, status = 400, data) =>
    Response.json(
      { jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } },
      { status, headers }
    );
  let body;
  try {
    body = await readBody(request);
  } catch (e) {
    return e instanceof RangeError ? fail(-32600, 'Request too large', 413) : fail(-32700, 'Parse error');
  }
  if (
    !record(body) ||
    body.jsonrpc !== '2.0' ||
    typeof body.method !== 'string' ||
    !body.method ||
    (body.params !== undefined && !record(body.params)) ||
    'error' in body ||
    'result' in body
  )
    return fail(-32600, 'Invalid request');
  const { method, params = {} } = body;
  const notification = !Object.hasOwn(body, 'id');
  if (!notification) {
    if (!Number.isSafeInteger(body.id) && !(typeof body.id === 'string' && body.id.length <= 128))
      return fail(-32600, 'Invalid id');
    id = body.id;
  }
  const meta = params._meta;
  const v = meta?.['io.modelcontextprotocol/protocolVersion'];
  const modern = versionHeader === version || v !== undefined;
  if (versionHeader && !supported.includes(versionHeader)) {
    return fail(-32022, 'Unsupported protocol version', 400, {
      supported,
      requested: versionHeader.slice(0, 32)
    });
  }
  if (modern && !notification) {
    const client = meta?.['io.modelcontextprotocol/clientInfo'];
    if (
      v !== version ||
      v !== versionHeader ||
      h.get('mcp-method') !== method ||
      (method === 'tools/call' &&
        (typeof params.name !== 'string' || nameHeader(h.get('mcp-name')) !== params.name))
    ) {
      return fail(-32020, 'Missing or mismatched MCP headers');
    }
    if (
      !record(client) ||
      typeof client.name !== 'string' ||
      typeof client.version !== 'string' ||
      !record(meta['io.modelcontextprotocol/clientCapabilities'])
    )
      return fail(-32602, 'Missing client metadata');
  }
  if (notification) return new Response(null, { status: 202, headers });
  const ok = (result) =>
    Response.json(
      {
        jsonrpc: '2.0',
        id,
        result: modern ? { resultType: 'complete', ...result } : result
      },
      { headers }
    );
  const catalogCache = modern ? { ttlMs: 300000, cacheScope: 'public' } : {};
  if (method === 'initialize' && !modern)
    return ok({
      protocolVersion: previous.includes(params.protocolVersion) ? params.protocolVersion : previous[0],
      serverInfo,
      capabilities,
      instructions
    });
  if (method === 'server/discover')
    return ok({
      supportedVersions: supported,
      capabilities,
      instructions,
      ...catalogCache,
      _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo }
    });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: [tool], ...catalogCache });
  if (method !== 'tools/call') return fail(-32601, 'Method not found', modern ? 404 : 200);
  if (params.name !== tool.name) return fail(-32602, 'Unknown tool', 200);
  try {
    return ok(calculate(params.arguments));
  } catch (e) {
    if (e instanceof RangeError) return ok({ content: [{ type: 'text', text: e.message }], isError: true });
    return fail(-32603, 'The calculation could not complete.', 200);
  }
}
