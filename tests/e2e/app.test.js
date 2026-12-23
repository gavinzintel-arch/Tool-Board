'use strict';
// End-to-end tests of the built pages in Chromium: the browser version (index.html), the
// installable app (app/index.html) and the desktop app's page (app/index.html with a stand-in
// for window.tbmDesktop). Run `python3 build.py` first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, open } = require('./harness');
const { makePhoto } = require('./photo');

let server, url, browser;
test.before(async () => { ({ server, url } = await serve()); browser = await launch(); });
test.after(async () => { await browser.close(); server.close(); });

const TOOLS = [{ x: 200, y: 150, w: 200, h: 40 }, { x: 380, y: 380, w: 100, h: 100 }, { x: 150, y: 400, w: 150, h: 30, rot: 30 }];

// photo -> outlines -> library, as a user would do it
async function captureTools(page, folder = 'Bench') {
  await page.setInputFiles('#file', { name: 'tools.png', mimeType: 'image/png', buffer: await makePhoto(page, TOOLS) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.shapes.length === 3, null, { timeout: 30000 });
  await page.fill('#capfolder', folder);
  await page.click('#saveshapes');
  await page.waitForFunction(() => window.__tbm.S.shapes.length === 3);
}

// every edge of a closed (watertight) mesh is shared by exactly two triangles, in opposite directions
function openEdges(tris) {
  const key = p => p.map(v => Math.round(v * 1000)).join(',');
  const edges = new Map();
  for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = key(tris[i + k]), b = key(tris[i + (k + 1) % 3]);
    if (a === b) continue;
    edges.set(a + '|' + b, (edges.get(a + '|' + b) || 0) + 1);
  }
  let bad = 0;
  for (const [e, n] of edges) { const [a, b] = e.split('|'); if (n !== (edges.get(b + '|' + a) || 0)) bad++; }
  return bad;
}

for (const [name, path] of [['browser version', '/index.html'], ['installable app', '/app/index.html']]) {
  test(`${name}: opens on the Capture tab with browser storage and no errors`, async () => {
    const { page, errors, context } = await open(browser, url + path);
    assert.equal(await page.textContent('#store'), 'Storage: this browser');
    assert.equal(await page.isVisible('#tab-capture'), true);
    assert.equal(await page.inputValue('#bgw'), '550');
    assert.ok(await page.evaluate(() => !!window.THREE), 'three.js loaded');
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('capture: tools in a photo are traced at their true size', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await page.setInputFiles('#file', { name: 'tools.png', mimeType: 'image/png', buffer: await makePhoto(page, TOOLS) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.shapes.length === 3, null, { timeout: 30000 });
  const found = await page.evaluate(() => window.__tbm.C.shapes.map(s => ({ w: s.w, h: s.h, area: s.area, cx: s.cx, cy: s.cy })));
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  for (const t of TOOLS) {
    const s = found.find(f => near(f.cx, t.x, 3) && near(f.cy, t.y, 3));
    assert.ok(s, `tool at ${t.x},${t.y} found in ${JSON.stringify(found)}`);
    assert.ok(near(s.area, t.w * t.h, t.w * t.h * 0.02), `area ${s.area} vs ${t.w * t.h}`);
    if (!t.rot) assert.ok(near(s.w, t.w, 1.5) && near(s.h, t.h, 1.5), `${s.w} × ${s.h} vs ${t.w} × ${t.h}`);
  }
  assert.equal(await page.locator('#found .fitem').count(), 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test('capture: the panel frame inside the corners is not traced, and a tool off the edge is skipped until shown', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  // the last tool hangs off the panel's right edge
  const tools = TOOLS.concat([{ x: 540, y: 250, w: 60, h: 20 }]);
  await page.setInputFiles('#file', { name: 'frame.png', mimeType: 'image/png', buffer: await makePhoto(page, tools, { frame: 18 }) });
  await page.waitForFunction(() => window.__tbm.C.flat, null, { timeout: 30000 });
  // the corner handles on the panel's own corners, so the frame strips lie inside them
  await page.evaluate(() => { const T = window.__tbm; T.C.quad = { pts: [[260, 110], [1360, 140], [1330, 1110], [230, 1080]], auto: true }; T.warp(); });
  await page.waitForFunction(() => window.__tbm.C.shapes.length === 3);
  const found = await page.evaluate(() => window.__tbm.C.shapes.map(s => ({ w: s.w, h: s.h, edge: s.edge })));
  assert.ok(found.every(s => !s.edge && Math.min(s.w, s.h) > 25), JSON.stringify(found));
  assert.equal(await page.evaluate(() => window.__tbm.C.skipped), 1);
  await page.click('#showedge');
  await page.waitForFunction(() => window.__tbm.C.shapes.length === 4);
  const edge = await page.evaluate(() => window.__tbm.C.shapes.filter(s => s.edge).map(s => s.on));
  assert.deepEqual(edge, [false], 'the edge outline is shown unticked');
  await page.click('#showedge');
  await page.waitForFunction(() => window.__tbm.C.shapes.length === 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test('capture: Add and Erase brushes change an outline, and Undo takes a stroke back', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await page.setInputFiles('#file', { name: 'tools.png', mimeType: 'image/png', buffer: await makePhoto(page, TOOLS) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.shapes.length === 3, null, { timeout: 30000 });
  assert.equal(await page.isVisible('#edittools'), true);
  const bar = () => page.evaluate(() => { const s = window.__tbm.C.shapes.find(s => Math.abs(s.cx - 200) < 5 && Math.abs(s.cy - 150) < 5); return s && { w: s.w, h: s.h }; });
  const before = await bar();
  // paint in mm on the straightened view: the stage is drawn at stageScale px per mm
  const drag = async (pts) => {
    const box = await page.locator('#cv').boundingBox(), k = box.width / (await page.evaluate(() => window.__tbm.C.flat.W));
    await page.mouse.move(box.x + pts[0][0] * k, box.y + pts[0][1] * k); await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + x * k, box.y + y * k, { steps: 8 });
    await page.mouse.up();
  };
  // Add: a 6 mm brush down past the bar's bottom edge (y 170) makes it taller
  await page.click('#edittools [data-tool=add]');
  await page.fill('#brush', '6');
  await drag([[200, 160], [200, 180]]);
  await page.waitForFunction(h => { const s = window.__tbm.C.shapes.find(s => Math.abs(s.cx - 200) < 5); return s && s.h > h + 5; }, before.h);
  // Erase: the bar's right end (x 280 to 300) goes, so it gets shorter
  await page.click('#edittools [data-tool=erase]');
  await page.fill('#brush', '15');
  await drag([[290, 120], [290, 180]]);
  await page.waitForFunction(w => window.__tbm.C.shapes.some(s => Math.abs(s.cy - 150) < 8 && s.w < w - 10), before.w);
  await page.click('#editundo');
  await page.waitForFunction(w => window.__tbm.C.shapes.some(s => Math.abs(s.cy - 150) < 8 && Math.abs(s.w - w) < 1.5), before.w);
  await page.click('#editclear');
  await page.waitForFunction(h => window.__tbm.C.shapes.some(s => Math.abs(s.cy - 150) < 3 && Math.abs(s.h - h) < 1), before.h);
  assert.equal(await page.isDisabled('#editundo'), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('capture: a shiny tool is spotted and traced at its outer edge, with its own clearance', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  // a polished bar 200 × 30 mm whose sides show as a 2 mm grey halo, beside a matte one
  const tools = [{ x: 200, y: 150, w: 200, h: 30, shiny: 2 }, { x: 250, y: 380, w: 150, h: 40 }];
  await page.setInputFiles('#file', { name: 'shiny.png', mimeType: 'image/png', buffer: await makePhoto(page, tools) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.shapes.length === 2, null, { timeout: 30000 });
  const get = () => page.evaluate(() => window.__tbm.C.shapes.map(s => ({ w: s.w, h: s.h, cy: s.cy, looks: s.looks, refl: s.refl })));
  let [shiny, matte] = (await get()).sort((a, b) => a.cy - b.cy);
  assert.equal(shiny.looks, true, 'shiny tool spotted');
  assert.equal(shiny.refl, true, 'and traced as shiny');
  assert.ok(Math.abs(shiny.w - 200) <= 1.5 && Math.abs(shiny.h - 30) <= 1, `shiny outline ${shiny.w} × ${shiny.h} vs 200 × 30`);
  assert.equal(matte.looks, false, 'matte tool not marked shiny');
  assert.ok(Math.abs(matte.w - 150) <= 1.5 && Math.abs(matte.h - 40) <= 1, `matte outline ${matte.w} × ${matte.h}`);
  assert.equal(await page.locator('#found .tag').count(), 1);
  // unticking Shiny tool traces the dark core only, which is the 4 mm smaller size that came out too tight
  const item = page.locator('#found .fitem', { has: page.locator('.tag') });
  await item.locator('[data-refl]').uncheck();
  await page.waitForFunction(() => window.__tbm.C.shapes.some(s => s.reflSet === false && !s.refl));
  shiny = (await get()).sort((a, b) => a.cy - b.cy)[0];
  assert.ok(Math.abs(shiny.h - 26) <= 1, `core only: ${shiny.h} vs 26`);
  await item.locator('[data-refl]').check();
  await page.waitForFunction(() => window.__tbm.C.shapes.some(s => s.reflSet === true && s.refl));
  // its own clearance, while the other outline keeps the default
  await page.locator('#found .fitem', { has: page.locator('.tag') }).locator('[data-clr]').fill('2.5');
  await page.click('#saveshapes');
  await page.waitForFunction(() => window.__tbm.S.shapes.length === 2);
  const saved = await page.evaluate(() => window.__tbm.S.shapes.map(s => ({ h: s.h, clr: s.clr, refl: s.refl })).sort((a, b) => a.h - b.h));
  assert.deepEqual(saved.map(s => [s.clr, s.refl]), [[2.5, true], [+(await page.inputValue('#clr')), false]]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('capture: the calibration plate sets the scale, even when the panel edge glows', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const sizes = async () => page.evaluate(() => window.__tbm.C.shapes.map(s => ({ w: s.w, h: s.h, cx: s.cx })).sort((a, b) => a.cx - b.cx));
  // the glow makes the lit area look 2% bigger than 550 mm, so the corners alone measure tools 2% short
  const tools = [{ x: 330, y: 150, w: 200, h: 40 }, { x: 400, y: 380, w: 100, h: 100 }];
  await page.setInputFiles('#file', { name: 'plate.png', mimeType: 'image/png', buffer: await makePhoto(page, tools, { plate: { x: 150, y: 400, rot: -88 }, glow: 5.5 }) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.flat.plate && window.__tbm.C.shapes.length === 2, null, { timeout: 30000 });
  assert.match(await page.textContent('#platestat'), /Plate found: 35 holes/);
  let s = await sizes();
  assert.ok(near(s[0].w, 200, 0.6) && near(s[0].h, 40, 0.6), `with the plate: ${JSON.stringify(s)}`);
  assert.ok(near(s[1].w, 100, 0.6) && near(s[1].h, 100, 0.6), `with the plate: ${JSON.stringify(s)}`);
  // without it, the glow shows
  await page.uncheck('#useplate');
  await page.waitForFunction(() => !window.__tbm.C.flat.plate);
  // (and the plate itself is traced as one more outline)
  const long = (await sizes()).find(t => near(t.h, 40, 3));
  assert.ok(long && long.w < 198, `without the plate the glow makes tools look short: ${JSON.stringify(long)}`);
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('tbm.prefs')) || {}).usePlate === false); // the setting is saved
  await page.check('#useplate');
  await page.waitForFunction(() => window.__tbm.C.flat.plate);
  // the plate's STL downloads from the Capture tab
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#plstl')]);
  assert.equal(dl.suggestedFilename(), 'calibration-plate-140x100mm-v1.stl');
  assert.deepEqual(errors, []);
  await context.close();
});

test('library, auto-generate and STL: a watertight board from captured tools', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await captureTools(page);
  // saved in browser storage, in the folder
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tbm.shapes')));
  assert.equal(stored.length, 3);
  assert.ok(stored.every(s => s.folder === 'Bench'));
  await page.click('nav button[data-tab=library]');
  assert.equal(await page.locator('#lib .lcard').count(), 3);
  await page.selectOption('#gsrc', 'f:Bench');
  assert.equal(await page.inputValue('#gstation'), 'Bench');
  await page.click('#generate');
  await page.waitForFunction(() => window.__tbm.B.name === 'Bench');
  assert.equal(await page.isVisible('#tab-board'), true);
  const r = await page.evaluate(() => {
    const B = window.__tbm.B, t = window.__tbm.buildTiles();
    return { w: B.w, h: B.h, items: B.items.length, fits: t.plan.fits, tiles: t.tiles.map(x => x.m.tris) };
  });
  assert.ok(r.fits);
  assert.ok(r.items >= 3 + 3 + 1, 'tools, labels and the station label');
  for (const tris of r.tiles) {
    assert.ok(tris.length > 100);
    assert.equal(openEdges(tris), 0, 'mesh is watertight');
    const zs = tris.map(p => p[2]);
    assert.equal(Math.min(...zs), 0);
    assert.equal(Math.max(...zs), 20);
  }
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exstl')]);
  assert.equal(dl.suggestedFilename(), r.tiles.length === 1 ? 'Bench.stl' : 'Bench-pieces.zip');
  const [svg] = await Promise.all([page.waitForEvent('download'), page.click('#exsvg')]);
  assert.equal(svg.suggestedFilename(), 'Bench.svg');
  assert.deepEqual(errors, []);
  await context.close();
});

test('tiling: a board bigger than the bed is split into watertight tiles and saved as a zip', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await captureTools(page);
  await page.click('nav button[data-tab=board]');
  await page.evaluate(() => {
    const T = window.__tbm, B = T.B;
    // the widest tool on the left, the others on the right, with a clear gap around the middle
    const sh = T.S.shapes.slice().sort((a, b) => b.w - a.w), at = (s, x) => ({ id: 'i' + s.id, sid: s.id, x: x + s.w / 2, y: 125, rot: 0, flip: false, clr: s.clr, depth: s.depth });
    B.items = [at(sh[0], 20), at(sh[1], 330), at(sh[2], 330 + sh[1].w + 20)];
    B.w = Math.ceil(330 + sh[1].w + 20 + sh[2].w + 20); B.h = 250;
  });
  const r = await page.evaluate(() => {
    const t = window.__tbm.buildTiles();
    return { fits: t.plan.fits, n: t.tiles.length, names: t.tiles.map(x => x.name), tabs: t.plan.tabs.length, cuts: t.plan.cuts, tiles: t.tiles.map(x => x.m.tris) };
  });
  assert.equal(r.fits, true);
  assert.deepEqual(r.names, ['A1', 'A2']);
  assert.ok(r.tabs >= 1, 'dovetails on the seam');
  assert.equal(r.cuts, 0, 'the seam avoids the pockets');
  for (const tris of r.tiles) assert.equal(openEdges(tris), 0, 'each tile is watertight');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exstl')]);
  assert.equal(dl.suggestedFilename(), 'Board-1-pieces.zip');
  assert.deepEqual(errors, []);
  await context.close();
});

test('desktop app: uses the library folder, saves tool photos and saves files through the app', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html', { desktop: true });
  assert.equal(await page.textContent('#store'), 'Storage: folder on this PC');
  assert.equal(await page.evaluate(() => document.querySelector('#diskbar').hidden), false);
  await captureTools(page);
  const lib = await page.evaluate(() => window.__deskLib);
  assert.equal(Object.keys(lib.shapes).length, 3);
  assert.equal(Object.keys(lib.photos).length, 3, 'a photo per tool');
  assert.ok(Object.values(lib.shapes).every(s => s.photo && s.folder === 'Bench'));
  assert.equal(await page.evaluate(() => localStorage.getItem('tbm.shapes')), null, 'nothing in browser storage');
  await page.click('nav button[data-tab=library]');
  await page.selectOption('#gsrc', 'f:Bench');
  await page.click('#generate');
  await page.waitForFunction(() => Object.values(window.__deskLib.boards).some(b => b.name === 'Bench'));
  await page.click('#cpdxf');
  await page.waitForFunction(() => window.__deskSaved);
  assert.equal(await page.evaluate(() => window.__deskSaved.name), 'Bench.dxf');
  assert.equal(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0, 'no offline cache in the desktop app');
  assert.deepEqual(errors, []);
  await context.close();
});

test('installable app: works offline after the first visit', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  assert.equal(await page.getAttribute('link[rel=manifest]', 'href'), 'manifest.webmanifest');
  // the service worker installs and caches the app shell
  await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('service worker not ready after 20 s')), 20000))]));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__tbm && document.querySelector('#store').textContent.startsWith('Storage:'));
  assert.ok(await page.evaluate(() => !!window.THREE), 'three.js served from the cache');
  assert.deepEqual(errors, []);
  await context.close();
});

test('board view: the selected tool is edited beside it, turned by its handle, and Classic puts the settings back', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await captureTools(page);
  await page.click('nav button[data-tab=board]');
  await page.click('#addlist button');
  // new layout by default: the settings float in the board stage, beside the tool
  assert.equal(await page.evaluate(() => document.querySelector('#selcard').parentNode.id), 'bstage');
  assert.equal(await page.isVisible('#selcard'), true);
  const box = await page.locator('#bcv').boundingBox();
  const at = await page.evaluate(() => { const T = window.__tbm, v = T.view(), it = T.B.items[0]; return { v, x: v.off[0] + it.x * v.scale, y: v.off[1] + it.y * v.scale }; });
  const card = await page.locator('#selcard').boundingBox();
  assert.ok(card.x > box.x + at.x || card.x + card.width < box.x + at.x, 'panel sits to one side of the tool');
  // depth from the panel
  await page.fill('#sdep', '9');
  await page.dispatchEvent('#sdep', 'change');
  assert.equal(await page.evaluate(() => window.__tbm.B.items[0].depth), 9);
  // drag the handle a quarter turn round the tool's centre
  const h = at.v.handle, hx = box.x + at.v.off[0] + h.x * at.v.scale, hy = box.y + at.v.off[1] + h.y * at.v.scale;
  const r0 = await page.evaluate(() => window.__tbm.B.items[0].rot);
  const cx = box.x + at.x, cy = box.y + at.y, rr = Math.hypot(hx - cx, hy - cy), a0 = Math.atan2(hy - cy, hx - cx);
  await page.mouse.move(hx, hy); await page.mouse.down();
  for (let k = 1; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; await page.mouse.move(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
  await page.mouse.up();
  const turned = await page.evaluate(() => window.__tbm.B.items[0].rot);
  assert.ok(Math.abs(((turned - r0 - 90) % 360 + 540) % 360 - 180) <= 2, `turned ${turned - r0}°`);
  assert.equal(+await page.inputValue('#srot'), Math.round(((turned + 180) % 360 + 360) % 360 - 180));
  // Esc deselects
  await page.focus('#bcv'); await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#selcard'), false);
  // Classic layout: settings back at the bottom of the left column, and remembered
  await page.click('#lyclassic');
  assert.equal(await page.evaluate(() => document.querySelector('#selcard').parentNode.id), 'bside');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('tbm.prefs') || '{}').boardLayout === 'classic');
  await page.reload();
  await page.click('nav button[data-tab=board]');
  assert.equal(await page.evaluate(() => document.querySelector('#tab-board').classList.contains('bview')), false);
  assert.deepEqual(errors, []);
  await context.close();
});

// ---------- editing a board by hand ----------
const RECT = (id, name, w, h) => ({ id, name, folder: '', pts: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], w, h, area: w * h, clr: 1, depth: 12, created: 1 });
const ITEM = (id, sid, x, y) => ({ id, sid, x, y, rot: 0, flip: false, clr: 1, depth: 12 });
async function openBoard(boards) {
  const o = await open(browser, url + '/app/index.html');
  await o.page.setViewportSize({ width: 1366, height: 768 });
  await o.page.evaluate(([s, b]) => { localStorage.setItem('tbm.shapes', JSON.stringify(s)); localStorage.setItem('tbm.boards', JSON.stringify(b)); }, [[RECT('sA', 'Alpha', 60, 20), RECT('sB', 'Beta', 60, 20)], boards]);
  await o.page.reload();
  await o.page.click('nav button[data-tab=board]');
  const at = i => o.page.evaluate(i => { const r = document.querySelector('#bcv').getBoundingClientRect(), v = window.__tbm.view(), it = window.__tbm.B.items[i]; return [r.x + v.off[0] + it.x * v.scale, r.y + v.off[1] + it.y * v.scale]; }, i);
  const items = f => o.page.evaluate(f => window.__tbm.B.items.map(it => f.map(k => it[k])), f);
  return { ...o, at, items };
}
const BOARD = (id, items) => ({ id, name: id, w: 300, h: 200, t: 20, margin: 8, items });

test('board: a value still being typed goes to the tool it was typed for, and a wobbly click moves nothing', async () => {
  const { page, errors, context, at, items } = await openBoard([BOARD('b1', [ITEM('i1', 'sA', 60.4, 40.4), ITEM('i2', 'sB', 60, 170)])]);
  await page.mouse.click(...await at(0));
  await page.fill('#sdep', '5');
  await page.mouse.click(...await at(1));
  assert.deepEqual(await items(['depth']), [[5], [12]]);
  await page.fill('#sdep', '6');
  const box = await page.locator('#bcv').boundingBox();
  await page.mouse.click(box.x + 3, box.y + 3); // empty space: deselects
  assert.deepEqual(await items(['depth']), [[5], [6]]);
  assert.equal(await page.isVisible('#selcard'), false);
  // the page must not scroll under the pointer when the board takes the focus
  await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
  const [x, y] = await at(0);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 1, y + 1); await page.mouse.up();
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.deepEqual(await items(['x', 'y']), [[60.4, 40.4], [60, 170]]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('board: Delete during a drag, the right button, a second finger and dragging off the board are harmless', async () => {
  const { page, errors, context, at, items } = await openBoard([BOARD('b1', [ITEM('i1', 'sA', 60, 40), ITEM('i2', 'sB', 60, 170)])]);
  let [x, y] = await at(0);
  await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.mouse.move(x + 60, y); await page.mouse.up({ button: 'right' });
  assert.deepEqual((await items(['x']))[0], [60]);
  const a = await at(0), b = await at(1);
  await page.evaluate(([a, b]) => {
    const c = document.querySelector('#bcv'); c.setPointerCapture = () => {};
    const f = (t, id, [x, y]) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, isPrimary: id === 1, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
    f('pointerdown', 1, a); f('pointerdown', 2, b); f('pointermove', 2, [b[0] + 80, b[1]]); f('pointerup', 2, b); f('pointermove', 1, [a[0] + 3, a[1]]); f('pointerup', 1, a);
    delete c.setPointerCapture;
  }, [a, b]);
  assert.deepEqual(await items(['x', 'y']), [[60, 40], [60, 170]]);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(2, 2, { steps: 3 }); await page.mouse.up();
  assert.deepEqual((await items(['x', 'y']))[0], [0, 0], 'its centre stays on the board');
  await page.click('#undo');
  assert.deepEqual((await items(['x', 'y']))[0], [60, 40]);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y); await page.keyboard.press('Delete'); await page.mouse.move(x + 40, y); await page.mouse.up();
  assert.equal((await items(['id'])).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('board: Ctrl+Z and Ctrl+Y, browser shortcuts left alone, items picked with the keyboard, Esc in the panel', async () => {
  const { page, errors, context, at, items } = await openBoard([BOARD('b1', [ITEM('i1', 'sA', 60, 40), ITEM('i2', 'sB', 60, 170)])]);
  await page.focus('#bcv');
  await page.keyboard.press('n'); await page.keyboard.press('n');
  assert.equal(await page.textContent('#selname'), 'Beta');
  await page.keyboard.press('Shift+N');
  assert.equal(await page.textContent('#selname'), 'Alpha');
  const handled = await page.evaluate(() => !document.querySelector('#bcv').dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
  assert.equal(handled, false); assert.deepEqual((await items(['rot']))[0], [0]);
  await page.keyboard.press('Delete');
  assert.equal((await items(['id'])).length, 1);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await items(['id']), [['i1'], ['i2']]);
  await page.keyboard.press('Control+y');
  assert.deepEqual(await items(['id']), [['i2']]);
  await page.click('#undo');
  // in a text field Ctrl+Z belongs to the field
  await page.fill('#bname', 'Renamed'); await page.keyboard.press('Control+z');
  assert.equal((await items(['id'])).length, 2);
  await page.mouse.click(...await at(0));
  await page.fill('#sdep', '7'); await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#selcard'), false);
  assert.deepEqual((await items(['depth']))[0], [7]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('board: a deleted shape is marked and can be removed, warnings follow the open board, and closing keeps the last edit', async () => {
  const { page, errors, context, at, items } = await openBoard([BOARD('b1', [ITEM('i1', 'gone', 60, 40)]), BOARD('b2', [ITEM('i3', 'sA', 60, 40), ITEM('i4', 'sB', 62, 42)])]);
  assert.match(await page.textContent('#bwarn'), /deleted from the library/);
  await page.selectOption('#boardsel', 'b2');
  assert.match(await page.textContent('#bwarn'), /overlap/);
  await page.selectOption('#boardsel', 'b1');
  assert.doesNotMatch(await page.textContent('#bwarn'), /overlap/);
  await page.mouse.click(...await at(0));
  assert.equal(await page.textContent('#selname'), 'Missing shape');
  await page.click('#del');
  await page.reload(); // well inside the 1.2 s the save normally waits
  await page.click('nav button[data-tab=board]');
  assert.deepEqual(await items(['id']), []);
  // deleting a shape says which boards use it
  await page.click('nav button[data-tab=library]');
  await page.click('.lcard [data-a=del]');
  assert.equal(await page.textContent('.lcard [data-a=del]'), 'On 1 board. Tap again to delete');
  assert.deepEqual(errors, []);
  await context.close();
});

test('library: HTML in a stored record is not run', async () => {
  const { page, errors, context } = await openBoard([]);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('tbm.shapes')); s[0].w = s[0].clr = s[0].depth = '"><img src=x onerror="window.__hit=1">'; localStorage.setItem('tbm.shapes', JSON.stringify(s)); });
  await page.reload();
  await page.click('nav button[data-tab=library]');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__hit), undefined);
  assert.equal(await page.locator('.lcard').count(), 2);
  assert.deepEqual(errors, []);
  await context.close();
});

test('library: Fix size on a tool that is on a board refreshes the seams shown there', async () => {
  const { page, errors, context } = await openBoard([{ ...BOARD('b1', [ITEM('i1', 'sA', 250, 100)]), w: 600 }]);
  assert.doesNotMatch(await page.textContent('#tileinfo'), /passes through/);
  await page.evaluate(() => { const s = window.__tbm.S.shapes[0]; s.pts = s.pts.map(([x, y]) => [x * 4, y]); s.w *= 4; }); // 240 mm long: 130 to 370
  await page.click('nav button[data-tab=library]');
  const card = page.locator('.lcard[data-id=sA]');
  await card.locator('[data-real]').fill('480');
  await card.locator('[data-a=fix]').click();
  assert.match(await page.textContent('.toast'), /also on 1 board/);
  await page.click('nav button[data-tab=board]');
  assert.match(await page.textContent('#tileinfo'), /passes through/);
  assert.deepEqual(errors, []);
  await context.close();
});
