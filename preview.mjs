import { createReadStream, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Choose a port from 1 to 65535. Example: node preview.mjs 4180');
  process.exit(1);
}

const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const assets = new Map();
const routes = new Set([
  '/',
  '/missions',
  '/focus',
  '/sheets',
  '/practice',
  '/tracker',
  '/skills',
  '/settings',
]);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function isSpaRoute(route) {
  return routes.has(route) || route.startsWith('/sheets/');
}

function indexAssets(directory, prefix) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const url = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      indexAssets(file, url);
    } else if (entry.isFile()) {
      assets.set(url, file);
    }
  }
}

try {
  indexAssets(dist, '');
  if (!assets.has('/index.html')) {
    throw new Error('Missing index.html');
  }
} catch {
  console.error('The dist folder needs a build. Extract the full release, or run npm ci and npm run build.');
  process.exit(1);
}

const server = createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const route = pathname.replace(/\/$/, '') || '/';
  const file = assets.get(isSpaRoute(route) ? '/index.html' : pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => response.destroy());
  stream.pipe(response);
  response.on('close', () => stream.destroy());
});

server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${port} is in use. Try node preview.mjs ${port === 65535 ? 4173 : port + 1}`
      : error.message,
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log(`Polaris is available at http://127.0.0.1:${port}/`));
