// Some asset bindings return 200 even for valid byte ranges. Mobile Chrome then
// reports an empty seekable range. Keep delivery streaming, including on seeks.
// Compressed MP4 sizes double as a fallback if the binding omits Content-Length.
// tests/film.test.mjs checks each entry against the file in this release.
export const films = Object.freeze({
  '/assets/launch.mp4': 8847969,
  '/assets/launch-hi.mp4': 8830774,
  '/assets/walkthrough.mp4': 14434727,
  '/assets/family.mp4': 4812464,
  '/assets/checkpoint-2.mp4': 3708562
});

export function rangeOf(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!Number.isSafeInteger(start) || start < 0 || start > end) return false;
  return { start, end };
}

export function sliceStream(body, start, end) {
  const reader = body.getReader();
  let cursor = 0;
  return new ReadableStream({
    async pull(controller) {
      while (cursor <= end) {
        const { value, done } = await reader.read();
        if (done) throw new Error('Unexpected end of movie');
        const offset = cursor;
        cursor += value.byteLength;
        if (cursor <= start) continue;
        controller.enqueue(value.subarray(Math.max(start - offset, 0), end + 1 - offset));
        if (cursor > end) {
          controller.close();
          await reader.cancel().catch(() => {});
        }
        return;
      }
    },
    cancel(reason) { return reader.cancel(reason); }
  });
}

export async function serveFilm(request, assets, path) {
  const raw = await assets.fetch(request);
  if (raw.status !== 200 || request.method !== 'GET' || !raw.body || raw.headers.has('content-encoding')) return raw;
  const size = Number(raw.headers.get('content-length')) || films[path];
  const headers = new Headers(raw.headers);
  headers.set('Accept-Ranges', 'bytes');
  const precondition = request.headers.get('If-Range');
  const range = precondition && precondition !== headers.get('ETag')
    ? null : rangeOf(request.headers.get('Range') || '', size);
  if (range === null) return new Response(raw.body, { headers });
  if (!range) {
    await raw.body.cancel().catch(() => {});
    headers.set('Content-Range', 'bytes */' + size);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  const { start, end } = range;
  const length = end + 1 - start;
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  headers.set('Content-Length', String(length));
  let stream = length === size ? raw.body : sliceStream(raw.body, start, end);
  if (typeof FixedLengthStream !== 'undefined' && (length !== size || !raw.headers.has('content-length'))) {
    const { readable, writable } = new FixedLengthStream(length);
    // Propagate backpressure and cancel the asset read when a viewer skips ahead.
    stream.pipeTo(writable).catch(() => {});
    stream = readable;
  }
  return new Response(stream, { status: 206, headers });
}
