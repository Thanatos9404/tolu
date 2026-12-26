// Serve static assets under the production CSP. No backend or customer data.
import { createServer } from 'node:http';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, resolve } from 'node:path';

const base = fileURLToPath(new URL('../public/', import.meta.url));
const csp = readFileSync(base + '_headers', 'utf8').match(/Content-Security-Policy: (.+)/)[1];
const types = {
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.webp':'image/webp', '.mp3':'audio/mpeg','.png':'image/png','.woff2':'font/woff2'
};
export function serve(port = 0) {
  const server = createServer((req, res) => {
    try {
      const host = '127.0.0.1:' + server.address().port;
      if (req.method !== 'GET' || req.headers.host !== host) throw Error('Local GET requests only');
      const url = new URL(req.url, 'http://' + host);
      if (url.host !== host) throw Error('Local files only');
      let name = url.pathname;
      if (name.endsWith('/')) name += 'index.html';
      const file = resolve(base, '.' + name), type = types[extname(file)];
      if (!file.startsWith(base) || !type || !statSync(file).isFile()) throw Error('Static files only');
      res.writeHead(200, {'Content-Security-Policy': csp, 'Content-Type': type, 'Cache-Control': 'no-store'});
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port,'127.0.0.1',()=>ok({server,origin:'http://127.0.0.1:' + server.address().port}));
  });
}
if (process.argv[2] === '--preview') {
  const {server,origin} = await serve(8808);
  console.log(origin);
  process.on('SIGINT', () => server.close());
  setTimeout(() => server.close(), 10 * 60 * 1000).unref();
}
