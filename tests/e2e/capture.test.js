'use strict';
// The Capture tab under real use: odd photos, badly placed corners, and what happens to names, ticks,
// clearance and hand edits when something is changed after them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, open } = require('./harness');
const { makePhoto } = require('./photo');

let server, url, browser;
test.before(async () => { ({ server, url } = await serve()); browser = await launch(); });
test.after(async () => { await browser.close(); server.close(); });

const TOOLS = [{ x: 200, y: 150, w: 200, h: 40 }, { x: 380, y: 380, w: 100, h: 100 }, { x: 150, y: 400, w: 150, h: 30, rot: 30 }];
const QUAD = [[260, 110], [1360, 140], [1330, 1110], [230, 1080]];// makePhoto's panel corners
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const at = (page, x, y) => page.evaluate(([x, y]) => { const s = window.__tbm.C.shapes.find(s => Math.hypot(s.cx - x, s.cy - y) < 20); return s && { ...s, abs: null }; }, [x, y]);
const file = buffer => ({ name: 'p.png', mimeType: 'image/png', buffer });
async function start(tools = TOOLS, opts, desktop = false) {
  const o = await open(browser, url + '/app/index.html', { desktop });
  await o.page.setInputFiles('#file', file(await makePhoto(o.page, tools, opts)));
  await o.page.waitForFunction(n => window.__tbm.C.flat && window.__tbm.C.shapes.length === n, tools.length, { timeout: 30000 });
  return o;
}
const done = async o => { assert.deepEqual(o.errors, []); await o.context.close(); };
// a brush stroke through points in mm on the straightened view
async function stroke(page, tool, size, pts) {
  await page.click(`#edittools [data-tool=${tool}]`); await page.fill('#brush', String(size));
  await page.locator('#cv').scrollIntoViewIfNeeded();
  const box = await page.locator('#cv').boundingBox(), k = box.width / (await page.evaluate(() => window.__tbm.C.flat.W));
  await page.mouse.move(box.x + pts[0][0] * k, box.y + pts[0][1] * k); await page.mouse.down();
  for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + x * k, box.y + y * k, { steps: 10 });
  await page.mouse.up();
}
const item = (page, i) => page.locator('#found .fitem').nth(i);

test('a photo whose corners are not found clears the last photo\'s outlines, and says what to do', async () => {
  const o = await start(), { page } = o;
  const grey = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 800, 600); x.fillStyle = '#fff'; x.fillRect(300, 200, 60, 60); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('#file', file(Buffer.from(grey, 'base64')));
  await page.waitForFunction(() => window.__tbm.C.iw === 800);
  assert.equal(await page.isVisible('#foundwrap'), false, 'the old outlines are gone');
  assert.match(await page.textContent('.toast'), /corners by hand/);
  await done(o);
});

test('two photos chosen in quick succession: the last one chosen wins; a file that cannot be read keeps the open photo', async () => {
  const o = await start(), { page } = o;
  const small = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#eee'; x.fillRect(40, 40, 560, 400); return c.toDataURL('image/png').split(',')[1]; });
  // the first photo decodes slowly, so the second is ready before it
  await page.evaluate(() => { const f = window.createImageBitmap; let n = 0; window.createImageBitmap = async (...a) => { if (!n++) await new Promise(r => setTimeout(r, 1500)); return f(...a); }; });
  const slow = await makePhoto(page, TOOLS.slice(0, 1));
  await page.setInputFiles('#file', file(slow)); await page.setInputFiles('#file', file(Buffer.from(small, 'base64')));
  await page.waitForFunction(() => window.__tbm.C.iw === 640); await page.waitForTimeout(2500);
  assert.equal(await page.evaluate(() => window.__tbm.C.iw), 640);
  await page.setInputFiles('#file', { name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: Buffer.from('not a photo') });
  await page.waitForFunction(() => /HEIC/.test((document.querySelector('.toast') || {}).textContent));
  assert.equal(await page.evaluate(() => window.__tbm.C.iw), 640);
  assert.equal(await page.inputValue('#file'), '', 'the unreadable file is not shown as the open one');
  await done(o);
});

test('calibrating the scale or moving the corners keeps hand edits on the tool, and names, ticks and clearance', async () => {
  const o = await start(), { page } = o;
  await stroke(page, 'add', 6, [[380, 420], [380, 445]]);// a tab under the square, at the far side of the panel
  await page.waitForFunction(() => window.__tbm.C.shapes.some(s => s.h > 115 && s.w < 105));
  const i = await page.evaluate(() => window.__tbm.C.shapes.findIndex(s => s.w < 105));
  await item(page, i).locator('input[type=text]').fill('Square');
  await item(page, i).locator('[data-clr]').fill('2.5');
  await item(page, i).locator('input[type=checkbox]').first().uncheck();
  const before = await at(page, 380, 387);
  // the bar is really 208 mm: everything grows 4%, which moves the square by 16 mm
  const bar = await page.evaluate(() => window.__tbm.C.shapes.findIndex(s => s.w > 190));
  await item(page, bar).locator('[data-cal]').fill('212.1'); await item(page, bar).locator('[data-calbtn]').click();
  const f = await page.evaluate(() => window.__tbm.C.flat.W / 550);
  assert.ok(near(f, 1.04, 0.005), `scale ${f}`);
  let s = await at(page, 380 * f, 387 * f);
  assert.ok(s && near(s.w, before.w * f, 0.5) && near(s.h, before.h * f, 0.8), `${s && s.w} × ${s && s.h} vs ${before.w * f} × ${before.h * f}`);
  assert.deepEqual([s.name, s.clr, s.on], ['Square', 2.5, false]);
  // the top left corner handle pulled out 30 px: the whole view shifts, the edit goes with it
  await page.evaluate(() => { const T = window.__tbm; T.C.quad.pts[0] = [T.C.quad.pts[0][0] - 25, T.C.quad.pts[0][1] - 25]; T.warp(); });
  s = await page.evaluate(() => { const s = window.__tbm.C.shapes.find(s => s.name === 'Square'); return s && { w: s.w, h: s.h, clr: s.clr, on: s.on }; });
  assert.ok(s && near(s.h - s.w, before.h - before.w, 2) && s.clr === 2.5 && s.on === false, JSON.stringify(s));
  await done(o);
});

test('a big hand edit, or a slider that hides an outline for a moment, does not lose its name and settings', async () => {
  const o = await start(), { page } = o;
  let i = await page.evaluate(() => window.__tbm.C.shapes.findIndex(s => s.w > 190));
  await item(page, i).locator('input[type=text]').fill('Bar'); await item(page, i).locator('[data-clr]').fill('0.4');
  await stroke(page, 'add', 10, [[290, 150], [340, 150]]);// 45 mm longer: its middle moves by over 20 mm
  await page.waitForFunction(() => window.__tbm.C.shapes.some(s => s.w > 235));
  let s = await page.evaluate(() => { const s = window.__tbm.C.shapes.find(s => s.w > 235); return [s.name, s.clr]; });
  assert.deepEqual(s, ['Bar', 0.4]);
  // the tilted one, 150 × 30 mm = 4500 mm², hidden by the smallest-part limit and back again
  i = await page.evaluate(() => window.__tbm.C.shapes.findIndex(s => Math.hypot(s.cx - 150, s.cy - 400) < 5));
  await item(page, i).locator('input[type=text]').fill('Tilted');
  for (const [v, n] of [[5000, 2], [150, 3]]) await page.evaluate(([v, n]) => { const el = document.querySelector('#minarea'); el.max = 9000; el.value = v; window.__tbm.processFlat(); if (window.__tbm.C.shapes.length !== n) throw new Error('outlines: ' + window.__tbm.C.shapes.length); }, [v, n]);
  assert.equal((await at(page, 150, 400)).name, 'Tilted');
  // names nobody typed follow the outline's number, so two can't share one
  const names = await page.evaluate(() => window.__tbm.C.shapes.map(s => s.name));
  assert.equal(new Set(names).size, 3, names.join());
  await done(o);
});

test('adding to a tool near the border does not make it vanish as part of the frame', async () => {
  const o = await start([{ x: 200, y: 40, w: 200, h: 60 }, TOOLS[1]]), { page } = o;// 10 mm from the top edge
  await stroke(page, 'add', 6, [[200, 20], [200, 4]]);
  await page.waitForFunction(() => window.__tbm.C.strokes.length === 1);
  const s = await at(page, 200, 37);
  assert.ok(s && s.h > 66, 'still there, and taller: ' + JSON.stringify(s));
  await done(o);
});

test('a long ruler across the whole panel does not hide the tools on its far side', async () => {
  const o = await open(browser, url + '/app/index.html'), { page } = o;
  await page.setInputFiles('#file', file(await makePhoto(page, [{ x: 275, y: 300, w: 600, h: 30 }, { x: 200, y: 450, w: 200, h: 40 }, { x: 300, y: 150, w: 150, h: 40 }])));
  await page.waitForFunction(() => window.__tbm.C.flat, null, { timeout: 30000 });
  await page.evaluate(q => { const T = window.__tbm; T.C.quad = { pts: q, auto: true }; T.warp(); }, QUAD);
  assert.ok(await at(page, 200, 450), 'below the ruler'); assert.ok(await at(page, 300, 150), 'above it');
  assert.equal(await page.evaluate(() => window.__tbm.C.skipped), 1, 'the ruler itself hangs off the panel');
  await done(o);
});

test('corner handles in a line or on top of each other are refused, not traced at a made-up size', async () => {
  const o = await start(), { page } = o;
  for (const q of [[[260, 110], [260, 110], [1330, 1110], [230, 1080]], [[260, 110], [1360, 140], [800, 500], [230, 1080]], [[100, 100], [500, 500], [900, 900], [100, 1000]]]) {
    await page.click('#vPhoto');
    await page.evaluate(q => { window.__tbm.C.quad = { pts: q, auto: true }; }, q);
    await page.click('#vFlat');
    assert.match(await page.textContent('.toast'), /corner handles/i);
    assert.equal(await page.getAttribute('#vPhoto', 'aria-pressed'), 'true');
  }
  // handles that cross each other (put on in the wrong order) are sorted out
  await page.evaluate(q => { window.__tbm.C.quad = { pts: [q[2], q[0], q[3], q[1]], auto: true }; window.__tbm.warp(); }, QUAD);
  const s = await at(page, 200, 150);
  assert.ok(s && near(s.w, 200, 1) && near(s.h, 40, 1), JSON.stringify(s));
  await done(o);
});

test('saving: twice over saves once, and corners moved since the trace are applied first', async () => {
  const o = await start(TOOLS, {}, true), { page } = o;
  await page.evaluate(() => { const b = document.querySelector('#saveshapes'); b.click(); b.click(); });
  await page.waitForFunction(() => /3 shapes saved/.test((document.querySelector('.toast') || {}).textContent));
  await page.click('#saveshapes'); await page.waitForFunction(() => /already/i.test(document.querySelector('.toast').textContent));
  assert.equal(await page.evaluate(() => window.__tbm.S.shapes.length), 3);
  // renamed since: that one is a new shape
  await item(page, 0).locator('input[type=text]').fill('Renamed'); await page.click('#saveshapes');
  await page.waitForFunction(() => window.__tbm.S.shapes.length === 4);
  // the disk is full: the error stays on screen, nothing half-saved stays in the list, and Save works again after
  await item(page, 0).locator('input[type=text]').fill('Full');
  await page.evaluate(() => { const D = window.tbmDesktop, f = D.saveShape; D.saveShape = async () => { D.saveShape = f; throw new Error('disk full'); }; });
  await page.click('#saveshapes'); await page.waitForFunction(() => /disk full/.test(document.querySelector('.toast').textContent));
  assert.equal(await page.evaluate(() => window.__tbm.S.shapes.length), 4);
  await page.click('#saveshapes'); await page.waitForFunction(() => window.__tbm.S.shapes.length === 5);
  await page.waitForFunction(() => !document.querySelector('#saveshapes').disabled);
  // a corner dragged in the photo view, then straight to Save
  await page.click('#vPhoto'); await page.locator('#cv').scrollIntoViewIfNeeded();
  const box = await page.locator('#cv').boundingBox(), k = box.width / 1600, p = await page.evaluate(() => window.__tbm.C.quad.pts[1]);
  await page.mouse.move(box.x + p[0] * k, box.y + p[1] * k); await page.mouse.down(); await page.mouse.move(box.x + (p[0] + 60) * k, box.y + p[1] * k, { steps: 4 }); await page.mouse.up();
  const was = await page.evaluate(() => window.__tbm.C.shapes.map(s => s.w));
  await page.click('#saveshapes');
  assert.match(await page.textContent('.toast'), /corners/i);
  assert.equal(await page.evaluate(() => window.__tbm.S.shapes.length), 5, 'nothing saved at the old scale');
  assert.notDeepEqual(await page.evaluate(() => window.__tbm.C.shapes.map(s => s.w)), was);
  assert.equal(await page.getAttribute('#vFlat', 'aria-pressed'), 'true');
  await done(o);
});

test('with the plate, a background size that disagrees with it is pointed out', async () => {
  const plate = { x: 390, y: 20, rot: 0 }, o = await open(browser, url + '/app/index.html'), { page } = o;
  await page.setInputFiles('#file', file(await makePhoto(page, TOOLS, { plate })));
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.plate, null, { timeout: 30000 });
  assert.doesNotMatch(await page.textContent('#platestat'), /calipers/, 'they agree at 550 mm');
  await page.fill('#bgw', '530'); await page.dispatchEvent('#bgw', 'change');
  assert.match(await page.textContent('#platestat'), /55\d × 5[45]\d mm.*530 × 550.*calipers/);
  await done(o);
});
