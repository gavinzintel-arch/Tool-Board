'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { close } = require('../helpers/fixtures');

const { api: g } = load({
  modules: ['core', 'geometry'],
  names: ['otsu', 'otsu3', 'feret', 'solve', 'homography', 'hullOf', 'area', 'inPoly', 'boxMean', 'traceRings', 'rdp', 'simplifyRing'],
});

test('otsu splits a two-peaked histogram between the peaks', () => {
  const h = new Uint32Array(256); h[40] = 1000; h[200] = 1000;
  const t = g.otsu(h, 2000);
  assert.ok(t >= 40 && t < 200, `threshold ${t}`);
});

test('otsu3 returns two thresholds between three peaks', () => {
  const h = new Uint32Array(256); h[20] = 500; h[120] = 500; h[230] = 500;
  const [a, b] = g.otsu3(h);
  assert.ok(a >= 20 && a < 120 && b >= 120 && b < 230, `${a}, ${b}`);
});

test('hullOf drops interior points and keeps the corners', () => {
  const h = g.hullOf([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [2, 8], [10, 5]]);
  assert.equal(h.length, 4);
  for (const c of [[0, 0], [10, 0], [10, 10], [0, 10]]) assert.ok(h.some(p => p[0] === c[0] && p[1] === c[1]));
});

test('area is signed by winding and inPoly tests containment', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(Math.abs(g.area(sq)), 100);
  assert.equal(g.area(sq), -g.area(sq.slice().reverse()));
  assert.ok(g.inPoly(5, 5, sq));
  assert.ok(!g.inPoly(15, 5, sq));
});

test('feret is the longest distance across a shape', () => {
  assert.ok(close(g.feret([[0, 0], [30, 0], [30, 40], [0, 40]]), 50, 1e-9));
});

test('solve solves a linear system', () => {
  const x = g.solve([[2, 1], [1, 3]], [5, 10]);
  assert.ok(close(x[0], 1) && close(x[1], 3), JSON.stringify(x));
});

test('homography maps the four source corners onto the destination corners', () => {
  const src = [[0, 0], [100, 0], [100, 50], [0, 50]], dst = [[12, 7], [130, 20], [118, 95], [5, 70]];
  const H = g.homography(src, dst);
  const ap = ([x, y]) => { const w = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
  src.forEach((p, i) => { const q = ap(p); assert.ok(close(q[0], dst[i][0], 1e-6) && close(q[1], dst[i][1], 1e-6), `${q} vs ${dst[i]}`); });
});

test('boxMean averages over a square window', () => {
  const w = 5, h = 5, src = new Float32Array(w * h).fill(2);
  const m = g.boxMean(src, w, h, 1);
  for (const v of m) assert.ok(close(v, 2, 1e-6));
});

test('traceRings finds an outer ring and a hole with opposite signs', () => {
  // 8 × 8 mask: a 6 × 6 square with a 2 × 2 hole
  const w = 8, h = 8, m = new Uint8Array(w * h);
  for (let y = 1; y < 7; y++) for (let x = 1; x < 7; x++) m[y * w + x] = 1;
  for (let y = 3; y < 5; y++) for (let x = 3; x < 5; x++) m[y * w + x] = 0;
  const rings = g.traceRings(m, w, h);
  assert.equal(rings.length, 2);
  const areas = rings.map(g.area).sort((a, b) => a - b);
  assert.equal(areas[0], -4);
  assert.equal(areas[1], 36);
});

test('rdp keeps the ends and corners of a polyline', () => {
  const pts = [[0, 0], [1, 0.01], [2, 0], [3, 0.01], [4, 0], [4, 4]];
  const r = g.rdp(pts, 0.1);
  assert.deepEqual(r[0], [0, 0]);
  assert.deepEqual(r[r.length - 1], [4, 4]);
  assert.ok(r.some(p => p[0] === 4 && p[1] === 0));
  assert.ok(r.length <= 3);
});

test('simplifyRing reduces a traced square (corners slightly rounded) to a few points with the same area', () => {
  const w = 62, h = 62, m = new Uint8Array(w * h);
  for (let y = 1; y < 61; y++) for (let x = 1; x < 61; x++) m[y * w + x] = 1;
  const [ring] = g.traceRings(m, w, h);
  const s = g.simplifyRing(ring, 0.6);
  assert.ok(s.length < ring.length / 4, `${s.length} of ${ring.length}`);
  assert.ok(Math.abs(Math.abs(g.area(s)) - 3600) < 3600 * 0.02, `area ${g.area(s)}`);
});
