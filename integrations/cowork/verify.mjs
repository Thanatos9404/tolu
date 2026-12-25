// Run in a temporary directory with the two optional clients in docs/cowork.md.
// Use the local Worker by default. The test sends only invented shopping data.
import assert from 'node:assert/strict';
import { Client as Legacy } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as LegacyHttp } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const endpoint = new URL(process.argv[2] ?? 'http://127.0.0.1:8787/mcp');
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

for (const [era, Api, Transport, settings] of [
  ['2025-11-25', Legacy, LegacyHttp, {}],
  ['2026-07-28', Client, StreamableHTTPClientTransport, { versionNegotiation: { mode: 'auto' } }]
]) {
  const client = new Api({ name: 'tolu-verify', version: '1.0.0' }, settings);
  try {
    await client.connect(new Transport(endpoint), { timeout: 10000 });
    if (era === '2026-07-28') assert.ok((await client.discover()).supportedVersions.includes(era));
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((x) => x.name),
      ['pack_picker']
    );
    assert.ok(tools[0].annotations.readOnlyHint);
    const ask = (args) => client.callTool({ name: 'pack_picker', arguments: args });
    const result = await ask(demo);
    assert.equal(result.isError, false);
    assert.equal(result.structuredContent.cheapest.total_rupees, 397);
    assert.equal(result.structuredContent.remaining_rupees, 3);
    assert.deepEqual(
      result.structuredContent.cheapest.packs.map((p) => p.count),
      [1, 1]
    );
    const tight = await ask({ ...demo, budget_rupees: 390 });
    assert.equal(tight.structuredContent.status, 'over_budget');
    assert.equal(tight.structuredContent.shortfall_rupees, 7);
    assert.equal(tight.structuredContent.max_under_budget.quantity, 6000);
    assert.equal(tight.structuredContent.max_under_budget.total_rupees, 357);
    console.log(era + ' PASS\n' + result.content[0].text);
  } finally {
    await client.close();
  }
}
