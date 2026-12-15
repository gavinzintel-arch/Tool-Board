'use strict';
// The real desktop app (Electron, desktop/main.js + preload.js + library.js) driving the built page.
// Needs `npm ci` in desktop/ and `python3 build.py` first; on Linux without a display run it
// under xvfb-run. Skipped when Electron is not installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { _electron } = require('playwright');
const { ROOT } = require('./harness');

const DESKTOP = path.join(ROOT, 'desktop');
let electronPath = null;
try { electronPath = require(path.join(DESKTOP, 'node_modules', 'electron')); } catch {}
const skip = !electronPath && 'Electron is not installed (run npm ci in desktop/)';

async function start(env) {
  execFileSync(process.execPath, [path.join(DESKTOP, 'scripts', 'copy-web.js')], { stdio: 'ignore' });
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--no-sandbox'], env: { ...process.env, ...env } });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => window.__tbm && document.querySelector('#store').textContent.startsWith('Storage:'), null, { timeout: 30000 });
  return { app, page, errors };
}

test('portable desktop app keeps the library in a folder beside the exe', { skip }, async () => {
  const stick = fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-stick-'));
  const lib = path.join(stick, 'Tool Board Maker Data', 'Library');
  fs.mkdirSync(path.join(lib, 'shapes', 'Bench'), { recursive: true });
  const tool = { id: 'w1', name: 'Wrench', folder: 'Bench', pts: [[-50, -10], [50, -10], [50, 10], [-50, 10]], w: 100, h: 20, area: 2000, clr: 1, depth: 12, created: 1 };
  fs.writeFileSync(path.join(lib, 'shapes', 'Bench', 'w1.json'), JSON.stringify(tool));
  const { app, page, errors } = await start({ TBM_PORTABLE_DIR: stick });
  try {
    assert.equal(await page.textContent('#store'), 'Storage: portable folder beside the app');
    assert.equal(await page.textContent('#diskpath'), lib);
    assert.deepEqual(await page.evaluate(() => window.__tbm.S.shapes.map(s => s.name + '/' + s.folder)), ['Wrench/Bench']);
    // generate a board from the folder: it is written to boards/
    await page.click('nav button[data-tab=library]');
    await page.selectOption('#gsrc', 'f:Bench');
    await page.click('#generate');
    await page.waitForFunction(() => window.__tbm.B.name === 'Bench');
    const id = await page.evaluate(() => window.__tbm.B.id);
    const file = path.join(lib, 'boards', id + '.json');
    for (let i = 0; i < 50 && !fs.existsSync(file); i++) await new Promise(r => setTimeout(r, 100));
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).name, 'Bench');
    assert.ok(fs.existsSync(path.join(stick, 'Tool Board Maker Data', 'app')), "Electron's own data is beside the exe too");
    assert.deepEqual(errors, []);
  } finally { await app.close(); }
});
