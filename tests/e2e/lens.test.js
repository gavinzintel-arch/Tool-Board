'use strict';
// Lens calibration in the built page: the quick one-photo mode, the guided twelve-photo mode, the camera
// library, and the camera picker on the Capture tab. Photos are rendered in Node through a known lens
// (tests/helpers/lensphoto.js) and handed to the page as PNG files.
const test = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, open } = require('./harness');
const lp = require('../helpers/lensphoto');
const { load } = require('../helpers/load');

const { api } = load({ names: ['LENS_SHOTS', 'LENS_PLATE_SPOTS'] });
const W = 960, H = 720, CAM = { f: 780, cx: 490, cy: 350, k1: -0.18, k2: 0.06, p1: 0, p2: 0 };

let server, url, browser;
test.before(async () => { ({ server, url } = await serve()); browser = await launch(); });
test.after(async () => { await browser.close(); server.close(); });

// grey pixels -> PNG, encoded by the page's canvas
async function png(page, g) {
  const b64 = await page.evaluate(({ g, w, h }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), d = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = g[i]; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1];
  }, { g: Array.from(g), w: W, h: H });
  return Buffer.from(b64, 'base64');
}
// plates flat on one panel, centred on the given spots of the frame
function panelPoses(spots) {
  const R = lp.rotation(4, -3, 0), n = [R[2], R[5], R[8]], c0 = lp.poseAt(CAM, W / 2, H / 2, CAM.f * 140 / (0.24 * W), R).t;
  const p0 = [0, 1, 2].map(i => c0[i] + R[i * 3] * 70 + R[i * 3 + 1] * 50), np = n[0] * p0[0] + n[1] * p0[1] + n[2] * p0[2];
  return spots.map(sp => {
    const [x, y] = lp.undistort(CAM, (sp.x * W - CAM.cx) / CAM.f, (sp.y * H - CAM.cy) / CAM.f), s = np / (n[0] * x + n[1] * y + n[2]);
    return { R, t: [0, 1, 2].map(i => [x, y, 1][i] * s - (R[i * 3] * 70 + R[i * 3 + 1] * 50)) };
  });
}
const platesPhoto = lp.renderMany(CAM, panelPoses(api.LENS_PLATE_SPOTS), W, H);

test('quick mode: one photo of five plates makes a camera, which then corrects photos on the Capture tab (desktop app)', async () => {
  const { page, errors, context } = await open(browser, url + '/app/index.html', { desktop: true });
  await page.click('nav button[data-tab=cameras]');
  assert.equal(await page.isVisible('#lquick'), true, 'quick mode first');
  assert.equal(await page.isDisabled('#lcal'), true);
  await page.setInputFiles('#qfile', { name: 'plates.png', mimeType: 'image/png', buffer: await png(page, platesPhoto) });
  await page.waitForSelector('#qres.pass', { timeout: 30000 });
  assert.match(await page.textContent('#qres'), /5 plates found/);
  await page.fill('#lname', 'Bench stand');
  await page.click('#lcal');
  await page.waitForFunction(() => /error/.test(document.querySelector('#lres').textContent));
  assert.match(await page.textContent('#lres'), /^(Excellent|Good)/);
  await page.click('#lsave');
  await page.waitForFunction(() => (window.__deskLib.prefs.cameras || []).length === 1, null, { timeout: 5000 });
  const saved = await page.evaluate(() => ({ cams: window.__deskLib.prefs.cameras, cur: window.__deskLib.prefs.camera }));
  assert.equal(saved.cams[0].name, 'Bench stand');
  assert.equal(saved.cams[0].mode, 'plates');
  assert.equal(saved.cur, saved.cams[0].id, 'the new camera is picked for new photos');
  assert.ok(Math.abs(saved.cams[0].k1 - CAM.k1) < 0.06, `k1 ${saved.cams[0].k1}`);
  assert.equal(await page.inputValue('#camlist input[type=text]'), 'Bench stand');

  // rename it in the library
  await page.fill('#camlist input[type=text]', 'Stand camera');
  await page.dispatchEvent('#camlist input[type=text]', 'change');
  await page.waitForFunction(() => window.__deskLib.prefs.cameras[0].name === 'Stand camera', null, { timeout: 5000 });

  // a photo from that camera is corrected before the plate is measured
  await page.click('nav button[data-tab=capture]');
  assert.equal(await page.inputValue('#camsel'), saved.cur);
  await page.setInputFiles('#file', { name: 'p.png', mimeType: 'image/png', buffer: await png(page, lp.render(CAM, panelPoses([{ x: 0.2, y: 0.22 }])[0], W, H)) });
  await page.waitForFunction(() => window.__tbm.C.plate, null, { timeout: 30000 });
  assert.match(await page.textContent('#lensstat'), /Lens corrected for Stand camera/);
  const corrected = await page.evaluate(() => window.__tbm.C.plate.err);
  // the same photo without correction fits the plate's straight grid worse
  await page.selectOption('#camsel', '');
  await page.waitForFunction(() => !window.__tbm.C.lens && window.__tbm.C.plate, null, { timeout: 30000 });
  const raw = await page.evaluate(() => window.__tbm.C.plate.err);
  assert.ok(corrected < raw / 2, `plate fit ${corrected} mm corrected vs ${raw} mm without`);

  // deleting takes two taps
  await page.click('nav button[data-tab=cameras]');
  await page.click('#camlist [data-a=del]');
  await page.click('#camlist [data-a=del]');
  await page.waitForFunction(() => window.__deskLib.prefs.cameras.length === 0, null, { timeout: 5000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('guided mode: twelve photos added at once are matched to their shots and calibrated (browser version)', async () => {
  const { page, errors, context } = await open(browser, url + '/index.html');
  await page.click('nav button[data-tab=cameras]');
  await page.click('#mguided');
  assert.equal(await page.isVisible('#lguided'), true);
  assert.equal(await page.locator('#lshots .lshot').count(), 12);
  const poses = lp.shotPoses(CAM, W, H, api.LENS_SHOTS);
  // in a jumbled order, to show each lands on its own shot
  const order = [5, 0, 11, 3, 8, 1, 10, 2, 7, 4, 9, 6], files = [];
  for (const k of order) files.push({ name: `shot-${k}.png`, mimeType: 'image/png', buffer: await png(page, lp.render(CAM, poses[k], W, H)) });
  await page.setInputFiles('#lbulk', files);
  await page.waitForFunction(() => document.querySelectorAll('#lshots .lshot.pass').length === 12, null, { timeout: 90000 });
  assert.equal(await page.isDisabled('#lcal'), false);
  await page.click('#lcal');
  await page.waitForFunction(() => /error/.test(document.querySelector('#lres').textContent));
  assert.match(await page.textContent('#lres'), /^(Excellent|Good)/);
  await page.click('#lsave');
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('tbm.prefs') || '{}').cameras || []).length === 1, null, { timeout: 5000 });
  const cam = await page.evaluate(() => JSON.parse(localStorage.getItem('tbm.prefs')).cameras[0]);
  assert.equal(cam.mode, 'photos');
  assert.ok(Math.abs(cam.f - CAM.f) < 15, `f ${cam.f}`);

  // one photo checked on its own: the centre photo offered as the top-left shot is told to move
  await page.click('#lreset');
  await page.click('#lshots .lshot[data-k="1"]');
  await page.setInputFiles('#lfile', { name: 'c.png', mimeType: 'image/png', buffer: await png(page, lp.render(CAM, poses[0], W, H)) });
  await page.waitForSelector('#lstepres.warn', { timeout: 30000 });
  assert.match(await page.textContent('#lstepres'), /further left/);
  assert.deepEqual(errors, []);
  await context.close();
});
