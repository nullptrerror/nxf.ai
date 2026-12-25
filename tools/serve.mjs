// Serves the built files like Cloudflare does: clean addresses, _headers, _redirects and the 404 page.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const TYPES = { html: 'text/html; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', txt: 'text/plain; charset=utf-8', xml: 'application/xml' };

/** The headers that _headers has for an address. */
export const headersFor = (rules, path) => {
  const headers = {};
  let applies = false;
  for (const line of rules.split('\n')) {
    if (line.startsWith('/')) applies = line === '/*' || line === path;
    else if (applies && line) { const [name, ...value] = line.trim().split(': '); headers[name.toLowerCase()] = value.join(': '); }
  }
  return headers;
};

export async function serve(files, port = 0) {
  const redirects = new Map(files['/_redirects'].trim().split('\n').map((line) => line.split(' ')).map(([from, to, code]) => [from, { to, code: Number(code) }]));
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    const redirect = redirects.get(path);
    if (redirect) { response.writeHead(redirect.code, { location: redirect.to }).end(); return; }
    const name = [path === '/' ? '/index.html' : path, `${path}.html`].find((candidate) => candidate in files && !candidate.startsWith('/_'));
    const found = name ?? '/404.html';
    response.writeHead(name ? 200 : 404, { 'content-type': TYPES[found.split('.').pop()], ...headersFor(files['/_headers'], path) }).end(files[found]);
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { url: `http://localhost:${server.address().port}`, close: () => { server.close(); server.closeAllConnections(); } };
}

/* node:coverage disable */
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Open ${(await serve(await build(), 8788)).url}`);
