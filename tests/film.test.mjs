import test from 'node:test';
import { strict as assert } from 'node:assert';
import { stat, readFile } from 'node:fs/promises';
import { films, rangeOf, serveFilm, sliceStream } from '../src/film.js';

test('All released videos are routed and sized for seeking', async () => {
  assert.equal(Object.keys(films).length,5);
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url)));
  for (const [path, expected] of Object.entries(films)) {
    assert.equal((await stat(new URL('../public' + path, import.meta.url))).size, expected);
    assert.ok(config.assets.run_worker_first.includes(path));
  }
});

test('Byte ranges include both endpoints and stop at the asset size', () => {
  for (const [r, result] of [['0-', [0, 9]], ['9-', [9, 9]], ['-2', [8, 9]],
    ['-20', [0, 9]], ['4-20', [4, 9]], ['4-6', [4, 6]]]) {
    const { start, end } = rangeOf('bytes=' + r, 10);
    assert.deepEqual([start, end], result);
  }
  for (const r of ['-0', '10-', '3-2']) assert.equal(rangeOf('bytes=' + r, 10), false);
  for (const r of ['', 'bytes=-', 'bytes=0-3,5-6', 'bytes=other', 'units=0-1']) assert.equal(rangeOf(r, 10), null);
});

test('A mid-stream chapter transition skips old data and stops the source early', async () => {
  let n = 0, cancelled = false;
  const source = new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array([n++, n++, n++])); },
    cancel() { cancelled = true; }
  });
  const bytes = await new Response(sliceStream(source, 7, 13)).arrayBuffer();
  assert.deepEqual([...new Uint8Array(bytes)], [7,8,9,10,11,12,13]);
  assert.equal(cancelled, true);
  assert.ok(n <= 18);
});

test('Range headers, ETag mismatch, invalid offsets and upstream 206 pass-through', async () => {
  const path = Object.keys(films)[0];
  const request = h => new Request('https://example.org' + path, { headers: h });
  const assets = { fetch: () => new Response('abcdefghij', { headers: { 'Content-Length': '10', 'ETag': '"v1"' } }) };
  const valid = await serveFilm(request({ Range: 'bytes=5-6' }), assets, path);
  assert.equal(valid.status, 206);
  assert.equal(valid.headers.get('Content-Range'), 'bytes 5-6/10');
  assert.equal(valid.headers.get('Content-Length'), '2');
  assert.equal(await valid.text(), 'fg');
  const stale = await serveFilm(request({ Range: 'bytes=0-1', 'If-Range': '"v0"' }), assets, path);
  assert.equal(stale.status, 200);
  assert.equal(await stale.text(), 'abcdefghij');
  const out = await serveFilm(request({ Range: 'bytes=10-' }), assets, path);
  assert.equal(out.status, 416);
  assert.equal(out.headers.get('Content-Range'), 'bytes */10');
  const partial = new Response('ij', { status: 206 });
  assert.equal(await serveFilm(request({ Range: 'bytes=8-' }), { fetch: () => partial }, path), partial);
});
