import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcp } from '../src/mcp.js';

const url = 'https://tolu.example/mcp';
const demo = {
  need: 7,
  unit: 'kg',
  budget_rupees: 400,
  offers: [
    { size: 2, unit: 'kg', price_rupees: 119 },
    { size: 5, unit: 'kg', price_rupees: 278 },
    { size: 10, unit: 'kg', price_rupees: 501.5 }
  ]
};
const req = (method, params = {}) => ({ id: 'exact-7', jsonrpc: '2.0', method, params });
const call = (args) => req('tools/call', { name: 'pack_picker', arguments: args });
const post = (msg, headers = {}) =>
  handleMcp(
    new Request(url, {
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json; charset=utf-8',
        ...headers
      },
      body: typeof msg === 'string' ? msg : JSON.stringify(msg)
    })
  );
const ask = async (args) => {
  const response = await post(call(args));
  assert.equal(response.status, 200);
  return (await response.json()).result;
};
const meta = {
  'io.modelcontextprotocol/clientInfo': { name: 'shop', version: '1' },
  'io.modelcontextprotocol/clientCapabilities': {},
  'io.modelcontextprotocol/protocolVersion': '2026-07-28'
};
function modern(body, overrides = {}) {
  return post(
    { ...body, params: { ...body.params, _meta: meta } },
    {
      'mcp-protocol-version': '2026-07-28',
      'mcp-method': body.method,
      ...(body.params.name ? { 'mcp-name': body.params.name } : {}),
      ...overrides
    }
  );
}

test('MCP clients can initialize, acknowledge, ping and list one read-only tool', async () => {
  for (const protocolVersion of ['2025-11-25', '2025-06-18', '2025-03-26']) {
    const response = await post(
      req('initialize', { protocolVersion, clientInfo: { name: 'shop', version: '1' }, capabilities: {} })
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.has('mcp-session-id'), false);
    const { result, id } = await response.json();
    assert.equal(id, 'exact-7');
    assert.equal(result.protocolVersion, protocolVersion);
    assert.deepEqual(result.capabilities, { tools: {} });
  }
  const ack = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(ack.status, 202);
  assert.equal(await ack.text(), '');
  assert.deepEqual((await (await post(req('ping'))).json()).result, {});
  const { result } = await (await post(req('tools/list'))).json();
  assert.equal(result.tools.length, 1);
  assert.equal(result.tools[0].name, 'pack_picker');
  assert.equal(result.tools[0].annotations.readOnlyHint, true);
  assert.equal(result.tools[0].annotations.openWorldHint, false);
  assert.equal(result.tools[0].inputSchema.additionalProperties, false);
});

test('2026 discovery, catalog freshness, header matching and tool calls', async () => {
  const discovered = (await (await modern(req('server/discover'))).json()).result;
  assert.equal(discovered.resultType, 'complete');
  assert.ok(discovered.supportedVersions.includes('2026-07-28'));
  assert.equal(discovered._meta['io.modelcontextprotocol/serverInfo'].name, 'tolu');
  const listed = (await (await modern(req('tools/list'))).json()).result;
  assert.equal(listed.cacheScope, 'public');
  assert.ok(listed.ttlMs > 0);
  const answer = (
    await (await modern(call(demo), { 'mcp-name': '=?base64?' + btoa('pack_picker') + '?=' })).json()
  ).result;
  assert.equal(answer.resultType, 'complete');
  assert.equal(answer.structuredContent.cheapest.total_rupees, 397);
  const mismatch = await modern(call(demo), { 'mcp-name': 'another_tool' });
  assert.equal(mismatch.status, 400);
  assert.equal((await mismatch.json()).error.code, -32020);
  const unsupported = await modern(call(demo), { 'mcp-protocol-version': '1990-01-01' });
  assert.equal(unsupported.status, 400);
  assert.equal((await unsupported.json()).error.code, -32022);
  const missing = await modern(req('other-method'));
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, -32601);
});

test('attainable target gives the paid quantity, purchase mix, correct cost and explicitly larger comparison', async () => {
  const { isError, structuredContent: o, content } = await ask(demo);
  assert.equal(isError, false);
  assert.equal(o.status, 'meets_target');
  assert.equal(o.unit, 'g');
  assert.equal(o.cheapest.quantity, 7000);
  assert.deepEqual(
    o.cheapest.packs.map((x) => [x.offer, x.count, x.subtotal_rupees]),
    [
      [1, 1, 119],
      [2, 1, 278]
    ]
  );
  assert.equal(o.cheapest.total_rupees, 397);
  assert.equal(o.remaining_rupees, 3);
  assert.equal(o.next_by_cost.total_rupees, 476);
  assert.equal(o.next_by_cost.quantity, 8000);
  assert.equal(o.max_under_budget, null);
  assert.match(content[0].text, /7 kg for ₹397/);
  assert.match(content[0].text, /8 kg for ₹476/);
});

test('budget below target reports a partial option and never labels it complete', async () => {
  const { structuredContent: o, content } = await ask({ ...demo, budget_rupees: 390 });
  assert.equal(o.status, 'over_budget');
  assert.equal(o.remaining_rupees, null);
  assert.equal(o.shortfall_rupees, 7);
  assert.equal(o.max_under_budget.quantity, 6000);
  assert.equal(o.max_under_budget.total_rupees, 357);
  assert.match(content[0].text, /short by 1 kg/);
  const empty = await ask({ ...demo, budget_rupees: 0 });
  assert.deepEqual(empty.structuredContent.max_under_budget, { quantity: 0, total_rupees: 0, packs: [] });
  assert.match(empty.content[0].text, /No available pack/);
});

test('Cowork milk scenario recalculates when only one half-litre carton remains', async () => {
  const milk = (stock) => ask({
    need: 1, unit: 'L', budget_rupees: 69,
    offers: [
      {size: 500, unit: 'ml', price_rupees: 34, stock},
      {size: 1, unit: 'L', price_rupees: 80, stock: 1}
    ]
  });
  const first = (await milk(2)).structuredContent;
  assert.equal(first.status, 'meets_target');
  assert.equal(first.cheapest.quantity, 1000);
  assert.equal(first.cheapest.packs[0].count, 2);
  assert.equal(first.cheapest.total_rupees, 68);
  assert.equal(first.remaining_rupees, 1);
  const { structuredContent: after, content } = await milk(1);
  assert.equal(after.status, 'over_budget');
  assert.equal(after.cheapest.total_rupees, 80);
  assert.equal(after.shortfall_rupees, 11);
  assert.equal(after.max_under_budget.quantity, 500);
  assert.equal(after.max_under_budget.total_rupees, 34);
  assert.match(content[0].text, /Still short by 500 ml/);
});

test('kg and g can mix, and 0.29 rupees stays exactly 29 paise', async () => {
  const { structuredContent: o } = await ask({
    unit: 'kg',
    need: 0.001,
    budget_rupees: 0.3,
    offers: [{ size: 1, unit: 'g', price_rupees: 0.29 }]
  });
  assert.equal(o.cheapest.total_rupees, 0.29);
  assert.equal(o.remaining_rupees, 0.01);
  const { structuredContent: liquid } = await ask({
    unit: 'L',
    need: 1.5,
    offers: [
      { size: 500, unit: 'ml', price_rupees: 49.99, stock: 1 },
      { size: 1, unit: 'L', price_rupees: 95 }
    ]
  });
  assert.equal(liquid.cheapest.total_rupees, 144.99);
  assert.equal(liquid.cheapest.quantity, 1500);
  assert.equal(liquid.remaining_rupees, null);
});

test('limited stock, no budget and unavailable stock stay distinct', async () => {
  const stock = {
    unit: 'pcs',
    need: 6,
    offers: [
      { unit: 'pcs', size: 3, price_rupees: 35, stock: 1 },
      { unit: 'pcs', size: 1, price_rupees: 5, stock: 0 }
    ]
  };
  const unfilled = await ask(stock);
  assert.equal(unfilled.structuredContent.status, 'insufficient_stock');
  assert.equal(unfilled.structuredContent.cheapest, null);
  assert.equal(unfilled.structuredContent.shortfall_rupees, null);
  const partial = await ask({ ...stock, budget_rupees: 100 });
  assert.equal(partial.structuredContent.max_under_budget.quantity, 3);
});

test('unit errors, unclear prices, extra data and oversized calculations fail with a recoverable tool result', async () => {
  const offer = demo.offers[0];
  for (const diff of [
    { need: '7' },
    { unit: 'ml' },
    { unit: [] },
    { unit: 'grams' },
    { budget_rupees: -1 },
    { budget_rupees: null },
    { name: 'unnecessary details' },
    { offers: [] },
    { offers: Array(7).fill(offer) },
    { offers: [{ ...offer, size: 0.0001 }] },
    { offers: [{ ...offer, stock: 0.5 }] },
    { offers: [{ ...offer, price_rupees: 2.555 }] },
    { offers: [{ ...offer, price_rupees: 0 }] },
    { offers: [{ ...offer, price_rupees: 1e-8 }] },
    { offers: [{ ...offer, description: 'unnecessary details' }] },
    { need: 100, offers: [{ size: 0.001, unit: 'kg', price_rupees: 1 }] }
  ]) {
    const result = await ask({ ...demo, ...diff });
    assert.equal(result.isError, true, JSON.stringify(diff));
    assert.equal(result.structuredContent, undefined);
    assert.doesNotMatch(result.content[0].text, /unnecessary details/);
  }
});

test('HTTP transport bounds streamed bytes before parsing and rejects cross-origin browser calls', async () => {
  const get = await handleMcp(new Request(url));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await post(call(demo), { origin: 'https://another.example' })).status, 403);
  assert.equal((await post(call(demo), { origin: 'https://tolu.example' })).status, 200);
  assert.equal((await post(call(demo), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(' '.repeat(12289))).status, 413);
  assert.equal((await post(req('ping'), { 'content-length': '12289' })).status, 413);
  const chunks = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(8000));
      c.enqueue(new Uint8Array(8000));
      c.close();
    }
  });
  const oversized = new Request(url, {
    method: 'POST',
    body: chunks,
    duplex: 'half',
    headers: { 'content-type': 'application/json' }
  });
  assert.equal((await handleMcp(oversized)).status, 413);
});

test('malformed requests return JSON-RPC errors without reflecting user contents', async () => {
  for (const [msg, code] of [
    ['{', -32700],
    [[], -32600],
    [null, -32600],
    [{ ...req('ping'), id: null }, -32600],
    [req('tools/call', { name: 'unknown' }), -32602],
    [req('not-there'), -32601]
  ]) {
    const res = await post(msg);
    const body = await res.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.error.code, code);
    assert.equal(body.result, undefined);
  }
});
