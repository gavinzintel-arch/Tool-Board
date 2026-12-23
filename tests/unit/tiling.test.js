'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { board, plain } = require('../helpers/fixtures');
const { solid, checkSolid } = require('../helpers/solid');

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
  assert.equal(api.tileName(0, 26), 'AA1');
});

test('tabPoly makes a dovetail wider at the head than at the neck', () => {
  const api = setup();
  const pts = plain(api.tabPoly({ v: true, at: 100, c: 50 }, 12, 21.6, 13.2, 0, 0));
  assert.deepEqual(pts, [[100, 43.4], [112, 39.2], [112, 60.8], [100, 56.6]]);
  const h = plain(api.tabPoly({ v: false, at: 100, c: 50 }, 12, 21.6, 13.2, 0, 0));
  assert.deepEqual(h[0], [43.4, 100]);
});

test('a joint has the set clearance all the way along its slanted sides', () => {
  const api = setup(), t = { v: true, at: 100, c: 50 }, L = 12, g = 0.15;
  const tab = plain(api.tabPoly(t, L, 21.6, 13.2, -g, -g - 0.5)), socket = plain(api.tabPoly(t, L, 21.6, 13.2, g, -1));
  const toLine = (p, a, b) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const k of [0, 1]) assert.ok(Math.abs(toLine(tab[k], socket[0], socket[1]) - 2 * g) < 1e-6, `corner ${k}: ${toLine(tab[k], socket[0], socket[1])}`);
  assert.ok(Math.abs(socket[1][0] - tab[1][0] - 2 * g) < 1e-9, 'at the tip');
});

test('bed settings past the limits of the form are held to them', () => {
  const p = setup({}, { w: 325, h: 325, gap: 9, size: 200 }).bedPrefs();
  assert.equal(p.gap, 1.5); assert.equal(p.size, 40);
});

test('no piece is a sliver when pockets push the seams aside', () => {
  // only strips along two edges are free of pockets: an uncut board would need a piece 8 mm wide
  const { api } = solid(load, ['S', 'B', 'tilePlan']);
  api.S.shapes.push({ id: 's', pts: [[5, 40], [321, 40], [321, 302], [5, 302]] });
  api.B = board({ w: 326, h: 326, items: [{ id: 'a', sid: 's', x: 0, y: 0, rot: 0, clr: 0, depth: 5 }] });
  const p = api.tilePlan();
  for (const s of [p.xs, p.ys]) for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] >= 27, JSON.stringify(plain([p.xs, p.ys])));
});

test('every piece is one solid: sockets never cut a corner or a tongue off', () => {
  for (const [b, bed] of [[{ w: 110, h: 110 }, { w: 60, h: 60, size: 12 }], [{ w: 260, h: 190 }, { w: 150, h: 230, size: 40 }]]) {
    const { api } = solid(load, ['S', 'B', 'buildTiles']);
    api.S.prefs.bed = bed; api.B = board(b);
    const r = api.buildTiles();
    assert.ok(r.plan.tabs.length > 1);
    for (const t of r.tiles) { const c = checkSolid(t.m.tris); assert.deepEqual([c.pieces, c.open, c.shared, c.flat], [1, 0, 0, 0], `${JSON.stringify(b)} ${t.name}`); }
  }
});

test('dovetail heads on one seam keep some wall between them', () => {
  const { api } = solid(load, ['S', 'B', 'tilePlan']);
  api.S.prefs.bed = { w: 325, h: 325, size: 40 };
  api.S.shapes.push({ id: 's', pts: [[0, 0], [500, 0], [500, 9], [0, 9]] });
  // strips along both edges push the two heads (72 mm wide) of a 162 mm seam together
  api.B = board({ w: 500, h: 162, items: [0, 153].map(y => ({ id: 'a' + y, sid: 's', x: 0, y, rot: 0, clr: 0, depth: 5 })) });
  const p = api.tilePlan(), c = p.tabs.filter(t => t.v && t.i === 1).map(t => t.c);
  assert.ok(c.length > 0);
  for (let i = 1; i < c.length; i++) assert.ok(c[i] - c[i - 1] >= p.head + 3 - 1e-9, JSON.stringify(plain(c)));
});
