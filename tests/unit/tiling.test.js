'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { board, plain } = require('../helpers/fixtures');

// In Node the coverage mask is empty (no real canvas), so seams can go anywhere; the browser
// tests check seams against real pockets.
function setup(b, bed) {
  const r = load({ names: ['S', 'B', 'bedPrefs', 'tilePlan', 'tileName', 'tabPoly', 'tileShape'] });
  r.api.B = board(b);
  if (bed) r.api.S.prefs.bed = bed;
  return r.api;
}

test('bedPrefs has defaults for a 325 mm bed with dovetails', () => {
  assert.deepEqual(plain(setup().bedPrefs()), { w: 325, h: 325, dove: true, gap: 0.3, size: 12 });
});

test('a board that fits the bed is one tile', () => {
  const p = setup({ w: 300, h: 200 }).tilePlan();
  assert.equal(p.n, 1);
  assert.deepEqual(plain(p.xs), [0, 300]);
  assert.equal(p.fits, true);
});

test('a large board is split into tiles that each fit the bed, joined by dovetails', () => {
  const api = setup({ w: 700, h: 400 });
  const p = api.tilePlan();
  assert.equal(p.fits, true);
  assert.equal(p.xs.length - 1, 3);
  assert.equal(p.ys.length - 1, 2);
  for (let j = 0; j < p.ys.length - 1; j++) for (let i = 0; i < p.xs.length - 1; i++) {
    const t = api.tileShape(p, i, j);
    assert.ok(t.x1 - t.x0 <= 325 && t.y1 - t.y0 <= 325, `${t.name}: ${t.x1 - t.x0} × ${t.y1 - t.y0}`);
  }
  assert.ok(p.tabs.length >= 5, `${p.tabs.length} tabs`);
  assert.ok(p.tabs.some(t => t.v) && p.tabs.some(t => !t.v));
});

test('without dovetails there are no tabs; a tiny bed is reported', () => {
  assert.equal(setup({ w: 700, h: 200 }, { dove: false }).tilePlan().tabs.length, 0);
  assert.equal(setup({ w: 700, h: 200 }, { w: 20, h: 20 }).tilePlan().fits, false);
});

test('tiles are named by row letter and column number', () => {
  const api = setup();
  assert.equal(api.tileName(0, 0), 'A1');
  assert.equal(api.tileName(2, 1), 'B3');
});

test('tabPoly makes a dovetail wider at the head than at the neck', () => {
  const api = setup();
  const pts = plain(api.tabPoly({ v: true, at: 100, c: 50 }, 12, 21.6, 13.2, 0, 0));
  assert.deepEqual(pts, [[100, 43.4], [112, 39.2], [112, 60.8], [100, 56.6]]);
  const h = plain(api.tabPoly({ v: false, at: 100, c: 50 }, 12, 21.6, 13.2, 0, 0));
  assert.deepEqual(h[0], [43.4, 100]);
});
