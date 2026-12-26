import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { handleMcp } from '../src/mcp.js';
import { replay } from '../integrations/verify.mjs';

const cli = fileURLToPath(new URL('../integrations/verify.mjs', import.meta.url));

test('the default replay stays offline and checks both pairs of decisions', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network call'));
  const turns = await replay();
  assert.deepEqual(turns.map(t => t.round), ['atta', 'tight', 'milk', 'last']);
  const [first, tight, milk, last] = turns.map(t => t.input);
  assert.deepEqual(first, {
    need: 7, unit: 'kg', budget_rupees: 400,
    offers: [
      { size: 2, unit: 'kg', price_rupees: 119 },
      { size: 5, unit: 'kg', price_rupees: 278 },
      { size: 10, unit: 'kg', price_rupees: 501.5 }
    ]
  });
  assert.deepEqual(tight, { ...first, budget_rupees: 390 });
  assert.deepEqual(milk, {
    need: 1, unit: 'L', budget_rupees: 69,
    offers: [
      { size: 500, unit: 'ml', price_rupees: 34, stock: 2 },
      { size: 1, unit: 'L', price_rupees: 80, stock: 1 }
    ]
  });
  assert.deepEqual(last, { ...milk, offers: [{ ...milk.offers[0], stock: 1 }, milk.offers[1]] });
});

test('the CLI exposes structured inputs and labels local results as a replay', () => {
  const report = JSON.parse(execFileSync(process.execPath, [cli, '--json'], { encoding: 'utf8' }));
  assert.equal(report.mode, 'Offline MCP handler');
  assert.match(report.scope, /No Sarvam conversation/);
  assert.deepEqual(report.turns.map(t => t.output.cheapest.total_rupees), [397, 397, 68, 80]);
  assert.deepEqual(report.turns.map(t => t.output.max_under_budget?.quantity ?? 0), [0, 6000, 0, 500]);
});

test('one discovery, one listing and four calculator calls use a fixed destination', async () => {
  const methods = [];
  await replay(request => {
    assert.equal(request.url, 'https://tolu.ringback-cloud.workers.dev/mcp');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    methods.push(request.headers.get('mcp-method'));
    return handleMcp(request);
  });
  assert.deepEqual(methods, ['server/discover', 'tools/list', ...Array(4).fill('tools/call')]);
});

test('a rate limit stops the replay immediately', async () => {
  let calls = 0;
  await assert.rejects(replay(async () => {
    calls++;
    return new Response(null, { status: 429 });
  }), /HTTP 429/);
  assert.equal(calls, 1);
});

test('incorrect prices, quantities and misleading text each fail verification', async () => {
  for (const mutate of [
    result => result.structuredContent.cheapest.total_rupees++,
    result => result.structuredContent.max_under_budget.quantity++,
    result => result.content[0].text = result.content[0].text.replace('1 kg.', '0 kg.')
  ]) {
    await assert.rejects(replay(async request => {
      const body = await (await handleMcp(request)).json();
      if (body.id === 4) mutate(body.result); // Revised atta budget.
      return Response.json(body);
    }), { name: 'AssertionError' });
  }
});
