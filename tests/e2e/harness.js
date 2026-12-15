'use strict';
// Serves the built app over http and opens it in Chromium (Playwright). Network requests to
// CDNs are answered from vendor/ or dropped, so the tests run offline and give the same result.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.css': 'text/css' };

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    let file = path.resolve(ROOT, rel);
    // a folder serves its index.html, like GitHub Pages (the offline cache asks for app/ itself)
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

async function launch() {
  return chromium.launch();
}

// Opens a page and collects uncaught errors. `desktop` installs a stand-in for window.tbmDesktop.
async function open(browser, url, { desktop = false } = {}) {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    const u = route.request().url();
    if (u.includes('three.min.js')) return route.fulfill({ path: path.join(ROOT, 'vendor', 'three', 'three.min.js'), contentType: 'text/javascript' });
    return route.abort();
  });
  if (desktop) await context.addInitScript(fakeDesktop);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__tbm && document.querySelector('#store').textContent.startsWith('Storage:'));
  return { context, page, errors };
}

// Runs in the page: an in-memory library folder with the same API as desktop/preload.js.
function fakeDesktop() {
  const lib = { shapes: {}, boards: {}, prefs: {}, photos: {}, folders: [] }, calls = [];
  window.__deskCalls = calls;
  const rec = (name, fn) => async (...a) => { calls.push(name); return fn(...a); };
  window.tbmDesktop = {
    load: rec('load', async () => ({ folder: 'C:\\Users\\me\\Documents\\Tool Board Maker', shapes: Object.values(lib.shapes), folders: lib.folders, boards: Object.values(lib.boards), prefs: lib.prefs, portable: false })),
    saveShape: rec('saveShape', async s => { lib.shapes[s.id] = s; }),
    deleteShape: rec('deleteShape', async id => { delete lib.shapes[id]; }),
    saveBoard: rec('saveBoard', async b => { lib.boards[b.id] = b; }),
    deleteBoard: rec('deleteBoard', async id => { delete lib.boards[id]; }),
    savePrefs: rec('savePrefs', async p => { lib.prefs = p; }),
    makeFolder: rec('makeFolder', async n => { lib.folders.push(n); }),
    removeFolder: rec('removeFolder', async () => {}),
    savePhoto: rec('savePhoto', async (id, name, url) => { lib.photos[id] = url; return 'images/' + id + '.jpg'; }),
    photoURL: rel => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    openFolder: rec('openFolder', async () => {}),
    chooseFolder: rec('chooseFolder', async () => null),
    saveFile: rec('saveFile', async (name, data) => { window.__deskSaved = { name, size: data.length || data.byteLength }; return 'C:\\out\\' + name; }),
  };
  window.__deskLib = lib;
}

module.exports = { serve, launch, open, ROOT };
