'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const earcut = require('../../vendor/earcut/earcut.min.js');
const { load } = require('../helpers/load');

const { api: c } = load({
  window: { earcut },
  names: ['PLATE', 'plateHoles', 'plateTris', 'fitHomography', 'hApply', 'm3inv', 'm3mul', 'findPlate', 'stlBinary'],
});

// a grey photo of a light panel with the plate on it. toPhoto maps panel mm -> photo px;
// plate(x, y) maps panel mm -> plate mm. glow (mm) makes every hole and edge look that much bigger in light.
function photo({ w = 1400, h = 1000, toPhoto, toPlate, glow = 0, extra = [] }) {
  const Hi = c.m3inv(toPhoto), g = new Uint8Array(w * h), holes = c.plateHoles(), P = c.PLATE;
  const dark = (X, Y) => {
    const [x, y] = toPlate(X, Y);
    for (const e of extra) if (Math.hypot(X - e.x, Y - e.y) < e.r) return Math.hypot(X - e.x, Y - e.y) > e.r - 8 - glow; // ring-shaped tool, like a wrench end
    if (x < glow || y < glow || x > P.w - glow || y > P.h - glow) return false;
    for (const o of holes) if (Math.hypot(x - o.x, y - o.y) < o.d / 2 + glow) return false;
    return true;
  };
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    let s = 0;
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const [X, Y] = c.hApply(Hi, u + a, v + b); s += dark(X, Y) ? 20 : 235; }
    g[v * w + u] = s / 4;
  }
  return { g, w, h };
}
// panel mm -> photo px with some perspective: about 0.42 mm per pixel
const persp = c.fitHomography([[0, 0], [550, 0], [550, 550], [0, 550]], [[50, 40], [1350, 70], [1380, 980], [30, 950]]);
const placed = (ox, oy, deg, mirror) => {
  const a = deg * Math.PI / 180, co = Math.cos(a), s = Math.sin(a);
  return (X, Y) => { const x = X - ox, y = Y - oy; let px = x * co + y * s, py = -x * s + y * co; if (mirror) py = c.PLATE.h - py; return [px, py]; };
};

test('the plate mesh is watertight, faces outwards and has the right volume', () => {
  const t = c.plateTris(), P = c.PLATE, key = p => p.map(v => v.toFixed(4)).join(','), E = new Map();
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const e = key(t[i + k]) + '>' + key(t[i + (k + 1) % 3]); E.set(e, (E.get(e) || 0) + 1); }
  for (const [e, n] of E) { const [a, b] = e.split('>'); assert.equal(n, 1, e); assert.equal(E.get(b + '>' + a), 1, 'edge without a twin: ' + e); }
  let V = 0;
  for (let i = 0; i < t.length; i += 3) { const [a, b, d] = [t[i], t[i + 1], t[i + 2]]; V += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; }
  const holes = c.plateHoles().reduce((s, o) => s + Math.PI * (o.d / 2) ** 2, 0), corners = (4 - Math.PI) * P.r ** 2;
  const want = (P.w * P.h - holes - corners) * P.t;
  assert.ok(Math.abs(V - want) < want * 0.005, `${V} vs ${want}`);
  const buf = c.stlBinary(t);
  assert.equal(buf.byteLength, 84 + 50 * t.length / 3);
});

test('the hole pattern fits easily on the print bed and has one bigger hole for orientation', () => {
  const P = c.PLATE, h = c.plateHoles();
  assert.ok(P.w <= 200 && P.h <= 200);
  assert.equal(h.length, P.cols * P.rows);
  assert.equal(h.filter(o => o.d > P.hole).length, 1);
  assert.ok(P.cols !== P.rows, 'a rectangle grid, so its long side tells the axes apart');
});

test('fitHomography recovers a known projection from many points', () => {
  const H = c.fitHomography([[0, 0], [1, 0], [1, 1], [0, 1]], [[10, 20], [110, 25], [120, 130], [5, 118]]);
  const src = [], dst = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { src.push([i / 6, j / 4]); dst.push(c.hApply(H, i / 6, j / 4)); }
  const G = c.fitHomography(src, dst);
  for (let k = 0; k < 9; k++) assert.ok(Math.abs(G[k] - H[k]) < 1e-6 * Math.max(1, Math.abs(H[k])), `${G} vs ${H}`);
});

// how far (mm) the plate's mapping puts panel points from where they really are, after matching the
// plate frame to the panel frame by rotation and shift only (no scaling): this is the measuring error
function check(found, toPlate) {
  assert.ok(found, 'plate found');
  // two panel points far apart: their distance through the found mapping must match the truth
  const Hi = c.m3inv(found.H), pp = (X, Y) => c.hApply(Hi, ...c.hApply(persp, X, Y));
  const a = pp(30, 30), b = pp(520, 520), d = Math.hypot(a[0] - b[0], a[1] - b[1]), truth = Math.hypot(490, 490);
  return { d, truth, rel: d / truth - 1 };
}

test('finds the plate in a photo and measures across the whole panel to within 0.1%', () => {
  const toPlate = placed(20, 20, 2, false);
  const p = photo({ toPhoto: persp, toPlate });
  const found = c.findPlate(p.g, p.w, p.h);
  assert.equal(found.n, 35);
  assert.ok(found.err < 0.1, `fit error ${found.err} mm`);
  const r = check(found, toPlate);
  assert.ok(Math.abs(r.rel) < 0.001, `measured ${r.d} mm for ${r.truth} mm`);
});

test('glow around the holes does not change the scale', () => {
  const toPlate = placed(400, 30, 91, false);
  const p = photo({ toPhoto: persp, toPlate, glow: 0.8 });
  const found = c.findPlate(p.g, p.w, p.h);
  assert.equal(found.n, 35);
  const r = check(found, toPlate);
  assert.ok(Math.abs(r.rel) < 0.001, `measured ${r.d} mm for ${r.truth} mm`);
});

test('a plate lying upside down is found without mirroring the photo, and round holes in tools are ignored', () => {
  const toPlate = placed(380, 420, -178, true);
  const p = photo({ toPhoto: persp, toPlate, extra: [{ x: 200, y: 250, r: 14 }, { x: 260, y: 250, r: 11 }] });
  const found = c.findPlate(p.g, p.w, p.h);
  assert.ok(found && found.n === 35);
  // the photo -> plate mapping keeps handedness: a clockwise triangle on the panel stays clockwise
  const Hi = c.m3inv(found.H), pp = (X, Y) => c.hApply(Hi, ...c.hApply(persp, X, Y));
  const [a, b, d] = [pp(100, 100), pp(300, 100), pp(100, 300)];
  assert.ok((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0, 'not mirrored');
  const r = check(found, toPlate);
  assert.ok(Math.abs(r.rel) < 0.001, `measured ${r.d} mm for ${r.truth} mm`);
});

test('a photo without the plate finds nothing', () => {
  const p = photo({ toPhoto: persp, toPlate: () => [-1000, -1000], extra: [{ x: 200, y: 250, r: 14 }] });
  assert.equal(c.findPlate(p.g, p.w, p.h), null);
});

test('the STL in calibration-plate/ is the one the app exports', () => {
  const fs = require('fs'), path = require('path');
  const file = path.join(__dirname, '..', '..', 'calibration-plate', 'calibration-plate-140x100mm-v1.stl');
  assert.ok(Buffer.from(c.stlBinary(c.plateTris())).equals(fs.readFileSync(file)), 'regenerate it if the plate changed, and raise PLATE.ver');
});
