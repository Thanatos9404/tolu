// Recheck four documented tool decisions. No Sarvam account or model is used.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { handleMcp } from '../src/mcp.js';
import { example, shelf, totalsForPick } from '../public/lib/practice.js';

const endpoint = 'https://tolu.ringback-cloud.workers.dev/mcp';
const version = '2026-07-28';
const meta = {
  'io.modelcontextprotocol/protocolVersion': version,
  'io.modelcontextprotocol/clientInfo': { name: 'tolu-replay', version: '1.0.0' },
  'io.modelcontextprotocol/clientCapabilities': {}
};

// Full and partial pack counts follow the shelf order in the published examples.
// Expected decisions are independent of the optimiser.
const cases = [
  { key: 'atta',  source: 'Voice Agents', budget: 400, full: [1, 1, 0], total: 397, left: 3 },
  { key: 'tight', source: 'Voice Agents', budget: 390, full: [1, 1, 0], total: 397, gap: 7,
    partial: [3, 0, 0], paid: 357, short: 1000 },
  { key: 'milk',  source: 'Cowork', budget: 69, full: [2, 0], total: 68, left: 1 },
  { key: 'last',  source: 'Cowork', budget: 69, full: [0, 1], total: 80, gap: 11,
    partial: [1, 0], paid: 34, short: 500 }
];

function toolInput(key) {
  const { need, unit, budget, offers } = example(key);
  return {
    need: Number(need), unit, budget_rupees: Number(budget),
    offers: offers.map(({ size, unit, price, limit }) => ({
      size: Number(size), unit, price_rupees: Number(price),
      ...(limit === '' ? {} : { stock: Number(limit) })
    }))
  };
}

function checkPlan(input, counts, total, short = 0) {
  // The browser's shelf counts actual packs using integer paise and stock caps.
  const { quantity, cost } = totalsForPick(input, counts);
  assert.equal(cost, total * 100);
  assert.equal(quantity, input.need - short);
  const packs = counts.flatMap((count, i) => {
    const { size, price } = input.offers[i];
    return count ? [{ offer: i + 1, count, size,
      price_rupees: price / 100, subtotal_rupees: count * price / 100 }] : [];
  });
  return { quantity, total_rupees: total, packs };
}

function checkResult(c, result) {
  const input = shelf(c.key);
  assert.equal(result.isError, false);
  const out = result.structuredContent;
  assert.equal(out.need, input.need);
  assert.equal(out.unit, input.unit);
  assert.equal(out.budget_rupees, c.budget);
  assert.equal(out.status, c.partial ? 'over_budget' : 'meets_target');
  assert.deepEqual(out.cheapest, checkPlan(input, c.full, c.total));
  assert.equal(out.remaining_rupees, c.left ?? null);
  assert.equal(out.shortfall_rupees, c.gap ?? 0);
  assert.deepEqual(out.max_under_budget, c.partial
    ? checkPlan(input, c.partial, c.paid, c.short) : null);
  const text = result.content[0].text;
  assert.ok(text.includes('for ₹' + c.total + '.'));
  if (c.partial) {
    assert.ok(text.includes('₹' + c.gap + ' over budget.'));
    const missing = c.key === 'tight' ? '1 kg' : '500 ml';
    assert.ok(text.includes('for ₹' + c.paid + '. Still short by ' + missing + '.'));
  } else {
    assert.ok(text.includes('₹' + c.left + ' left.'));
  }
  return text;
}

export async function replay(send = handleMcp) {
  let sequence = 0;
  async function rpc(method, params = {}) {
    const id = ++sequence;
    const response = await send(new Request(endpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: {
        accept: 'application/json, text/event-stream', 'content-type': 'application/json',
        'mcp-protocol-version': version, 'mcp-method': method,
        ...(params.name ? { 'mcp-name': params.name } : {})
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params: { ...params, _meta: meta } })
    }));
    assert.equal(response.status, 200, method + ' returned HTTP ' + response.status);
    const body = await response.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.id, id);
    assert.equal(body.error, undefined);
    assert.equal(body.result.resultType, 'complete');
    return body.result;
  }
  const info = await rpc('server/discover');
  assert.ok(info.supportedVersions.includes(version));
  assert.equal(info._meta['io.modelcontextprotocol/serverInfo'].name, 'tolu');
  const { tools } = await rpc('tools/list');
  assert.deepEqual(tools.map(t => t.name), ['pack_picker']);
  assert.equal(tools[0].annotations.readOnlyHint, true);
  const turns = [];
  for (const c of cases) {
    const input = toolInput(c.key);
    const result = await rpc('tools/call', { name: 'pack_picker', arguments: input });
    const text = checkResult(c, result);
    turns.push({ source: c.source, round: c.key, input, output: result.structuredContent, text });
  }
  return turns;
}

async function main(args) {
  const usage = 'Run node integrations/verify.mjs [--public] [--json]';
  if (args.includes('--help')) {
    return console.log(usage + '\nOffline by default. --public sends six sample requests to ' +
      endpoint + '. --json includes inputs and results.');
  }
  for (const arg of args) if (!['--public', '--json'].includes(arg)) throw new Error(usage);
  const online = args.includes('--public');
  const turns = await replay(online ? fetch : handleMcp);
  const mode = online ? 'Public MCP endpoint' : 'Offline MCP handler';
  const scope = 'Replayed the calculator inputs only. No Sarvam conversation was started.';
  if (args.includes('--json')) return console.log(JSON.stringify({ mode, scope, turns }, null, 2));
  console.log(mode + ' · ' + scope);
  for (const { source, round, input, text } of turns) {
    const context = source === 'Cowork' ? ' · 500 ml packs in stock ' + input.offers[0].stock : '';
    console.log('\n' + source + ' · ' + round + ' · budget ₹' + input.budget_rupees + context);
    console.log(text);
  }
  console.log('\nPASS · 4 of 4 decisions match the documented examples.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Replay failed. ' + error.message);
    process.exitCode = 1;
  });
}
