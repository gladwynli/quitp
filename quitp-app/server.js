// Zero-dependency static server for working on Untempted locally.
// Run:  node server.js   →  http://localhost:4173
// It follows vercel.json so a page behaves here as it will once deployed: the same response
// headers, addresses without ".html" (/privacy), and 404.html for anything that doesn't exist.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4173;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

/* The headers vercel.json sets on every address. Caching rules are left out: nothing is cached locally. */
const HEADERS = {};
for (const rule of JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers || []) {
  if (rule.source !== '/(.*)') continue;
  for (const h of rule.headers) if (h.key.toLowerCase() !== 'cache-control') HEADERS[h.key] = h.value;
}

function send(res, status, file, buf) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(buf);
}

http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(req.url.split('?')[0]); } catch { rel = '/'; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  // the file itself, else the same name with .html, else the 404 page
  const tries = path.extname(file) ? [file] : [file, file + '.html'];
  const next = () => {
    const f = tries.shift();
    if (!f) return fs.readFile(path.join(ROOT, '404.html'), (err, buf) => err ? (res.writeHead(404, { 'Content-Type': 'text/plain' }), res.end('Not found')) : send(res, 404, '404.html', buf));
    fs.readFile(f, (err, buf) => err ? next() : send(res, 200, f, buf));
  };
  next();
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Untempted running at http://localhost:${PORT}`);
});
