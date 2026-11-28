// Tiny static server for the demo page: node test/serve.mjs  →  http://localhost:8765/test/demo.html
//
// Local use only: it listens on 127.0.0.1, serves just dist/ and test/ (never notes or .git)
// and answers only requests addressed to localhost, so a web page cannot reach it via
// DNS rebinding. Malformed URLs get 400 instead of crashing the process.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC_DIRS = ['dist', 'test'].map((dir) => resolve(ROOT, dir) + sep);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const PORT = 8765;
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);

/** Absolute file path for a request URL, or null when it is outside the public folders. */
function filePath(url) {
  const file = resolve(ROOT, '.' + decodeURIComponent(new URL(url, 'http://x').pathname));
  return PUBLIC_DIRS.some((dir) => file.startsWith(dir)) ? file : null;
}

createServer(async (req, res) => {
  if (!HOSTS.has(req.headers.host)) { res.writeHead(403).end(); return; }
  let file;
  try {
    file = filePath(req.url);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  if (!file) { res.writeHead(404).end('Not found'); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Demo: http://localhost:${PORT}/test/demo.html`));
