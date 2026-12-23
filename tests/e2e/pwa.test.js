'use strict';
// The offline cache (sw.template.js) of the installable app when the server misbehaves or a new
// version arrives. Run `python3 build.py` first.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { launch, ROOT } = require('./harness');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

test('installable app: opens from the cache when the server fails or hangs, and updates cleanly', async () => {
  let mode = 'ok', release = '';
  const server = http.createServer((req, res) => {
    const rel = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html', file = path.join(ROOT, 'app', rel);
    if (mode === 'hang') return; // connected, but no answer
    if (mode === 'error') { res.writeHead(503, { 'Content-Type': 'text/html' }); res.end('down'); return; }
    if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(file);
    if (release && rel === 'sw.js') body = String(body).replace(/'tbm-[0-9a-f]+'/, `'tbm-${release}'`);
    if (release && rel === 'index.html') body = String(body).replace('<title>', `<title>${release} `);
    // cached by the browser for 10 minutes, like GitHub Pages
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain', 'Cache-Control': rel === 'sw.js' ? 'no-cache' : 'max-age=600' });
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await launch();
  try {
    const context = await browser.newContext(), page = await context.newPage();
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const url = `http://127.0.0.1:${server.address().port}/`;
    const ready = () => page.waitForFunction(() => window.__tbm && document.querySelector('#store').textContent.startsWith('Storage:'), null, { timeout: 15000 });
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    for (mode of ['error', 'hang']) {
      await page.goto(url + '?' + mode, { timeout: 20000 });
      await ready();
    }
    server.closeAllConnections();
    // a failed file is an error, not the page
    mode = 'error';
    assert.equal(await page.evaluate(() => fetch('missing.js').then(r => r.status)), 503);
    // a new version replaces the old cache with fresh files, and leaves other caches alone
    mode = 'ok'; release = 'abc123';
    await page.evaluate(async () => {
      for (const n of ['tbm-fonts', 'other-app']) await (await caches.open(n)).put('x', new Response('x'));
      await (await navigator.serviceWorker.getRegistration()).update();
    });
    let names;
    for (let i = 0; i < 100; i++) {
      names = (await page.evaluate(() => caches.keys())).sort();
      if (names.length === 3 && names.includes('tbm-abc123')) break;
      await new Promise(r => setTimeout(r, 100));
    }
    assert.deepEqual(names, ['other-app', 'tbm-abc123', 'tbm-fonts']);
    assert.match(await page.evaluate(() => caches.open('tbm-abc123').then(c => c.match('index.html')).then(r => r.text())), /<title>abc123 /);
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
});
