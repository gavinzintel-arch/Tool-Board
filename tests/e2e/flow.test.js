'use strict';
// End-to-end checks of steps that cross from one part of the app to the next: photo to library to
// board, and the panel beside a tool on the board. Run `python3 build.py` first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, open } = require('./harness');
const { makePhoto } = require('./photo');

let server, url, browser;
test.before(async () => { ({ server, url } = await serve()); browser = await launch(); });
test.after(async () => { await browser.close(); server.close(); });

const TOOLS = [{ x: 200, y: 150, w: 200, h: 40 }, { x: 380, y: 380, w: 100, h: 100 }];
async function capture(page) {
  await page.setInputFiles('#file', { name: 'tools.png', mimeType: 'image/png', buffer: await makePhoto(page, TOOLS) });
  await page.waitForFunction(() => window.__tbm.C.flat && window.__tbm.C.shapes.length === 2, null, { timeout: 30000 });
}

test('phone: the photo scrolls into view, tools saved without a folder can be generated, and the board opens at the top', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await page.setViewportSize({ width: 412, height: 800 });
  await capture(page);
  const box = await page.locator('#stage').boundingBox();
  assert.ok(box.y < 800 && box.y + box.height > 0, `picture on screen, at ${box.y}`);
  await page.click('#saveshapes');
  await page.waitForFunction(() => window.__tbm.S.shapes.length === 2);
  await page.click('nav [data-tab=library]');
  assert.equal(await page.inputValue('#gsrc'), '*');
  assert.equal(await page.isEnabled('#generate'), true);
  // choosing the empty "Picked tools" by hand is respected
  await page.selectOption('#gsrc', 'p');
  assert.equal(await page.inputValue('#gsrc'), 'p');
  assert.equal(await page.isEnabled('#generate'), false);
  await page.selectOption('#gsrc', '*');
  await page.click('#generate');
  await page.waitForFunction(() => !document.querySelector('#tab-board').hidden);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('board: shortcuts work after a panel button, a second name label selects the first, and Auto-arrange keeps the station label on top', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html');
  await capture(page);
  await page.click('#saveshapes');
  await page.waitForFunction(() => window.__tbm.S.shapes.length === 2);
  await page.click('nav [data-tab=library]');
  await page.fill('#gstation', 'Cell 12');
  await page.click('#generate');
  await page.waitForFunction(() => !document.querySelector('#tab-board').hidden);
  await page.focus('#bcv');
  await page.keyboard.press('n');
  while (!(await page.isVisible('#toollabel'))) await page.keyboard.press('n');
  const items = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__tbm.B.items)));
  const name = await page.textContent('#selname');
  const at = async () => page.evaluate(n => { const T = window.__tbm, s = T.S.shapes.find(x => x.name === n); return T.B.items.find(i => i.sid === s.id).x; }, name);
  await page.click('[data-rot="1"]');
  const x = await at();
  await page.keyboard.press('ArrowRight');
  assert.equal(await at(), x + 1);
  const n = (await items()).length;
  await page.click('#toollabel');
  assert.equal((await items()).length, n, 'no second label');
  assert.equal(await page.textContent('#selname'), 'Label');
  await page.click('#arrange');
  const boxes = await page.evaluate(() => { const T = window.__tbm, st = T.B.items.find(i => i.station); return { st: st.y, size: st.size, others: T.B.items.filter(i => i !== st).map(i => i.y) }; });
  assert.ok(boxes.others.every(y => y > boxes.st + boxes.size * 0.6), JSON.stringify(boxes));
  assert.deepEqual(errors, []);
  await context.close();
});
