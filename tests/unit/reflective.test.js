'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');

const { api: r } = load({ modules: ['core', 'geometry', 'reflective'], names: ['haloTrace'] });

// a w × h brightness image (panel = 1) with a dark bar, optionally inside a grey halo `halo` px wide
// and with a bright streak inside; and the bar's core mask as processFlat hands it over (1 px border)
function scene({ halo = 0, streak = false, ramp = 0 }) {
  const w = 120, h = 80, n = new Float32Array(w * h).fill(1), X0 = 30, X1 = 90, Y0 = 30, Y1 = 50;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.max(X0 - x, x - X1 + 1, Y0 - y, y - Y1 + 1); // > 0 outside the core
    if (d <= 0) n[y * w + x] = streak && y === 40 && x > 40 && x < 80 ? 0.75 : 0.1;
    else if (d <= halo) n[y * w + x] = 0.75;
    else if (d <= ramp) n[y * w + x] = 0.1 + 0.9 * d / (ramp + 1);
  }
  const cw = X1 - X0 + 2, ch = Y1 - Y0 + 2, core = new Uint8Array(cw * ch);
  for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) core[y * cw + x] = 1;
  return { n, w, h, core, cw, ch, ox: X0 - 1, oy: Y0 - 1 };
}
const run = (s, blocked = () => false) => r.haloTrace(s.n, s.w, s.h, s.core, s.cw, s.ch, s.ox, s.oy, 0.5, 4, blocked);

test('haloTrace grows a shiny tool to the outer edge of its halo and calls it shiny', () => {
  const s = scene({ halo: 8, streak: true }), out = run(s);
  assert.equal(out.px, (60 + 16) * (20 + 16));
  assert.ok(out.haloW >= 2 && out.haloW < 2.6, `halo ${out.haloW} mm`); // a little over 2 mm: the corners add area
  assert.ok(out.streaks > 0.02, `streaks ${out.streaks}`);
  assert.equal(out.looks, true);
});

test('haloTrace leaves a matte tool with a soft edge alone and does not call it shiny', () => {
  const out = run(scene({ ramp: 2 }));
  assert.ok(out.haloW < 0.6, `halo ${out.haloW} mm`);
  assert.equal(out.looks, false);
});

test('a soft edge in a small photo (1 mm per pixel) is blur, not a halo; a wide halo still counts', () => {
  const call = (s, soft) => r.haloTrace(s.n, s.w, s.h, s.core, s.cw, s.ch, s.ox, s.oy, 0.5, 4, () => false, soft);
  const blur = scene({ halo: 3 });// 0.75 mm
  assert.equal(call(blur, 0.3).looks, true);
  assert.equal(call(blur, 1).looks, false);
  assert.equal(call(scene({ halo: 8 }), 1).looks, true);
});

test('haloTrace grows at most 4 mm and never into blocked pixels', () => {
  const s = scene({ halo: 30 });
  const box = out => { let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let k = 0; k < out.mask.length; k++) if (out.mask[k]) { const x = k % out.bw + out.ox, y = ((k / out.bw) | 0) + out.oy; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; };
  assert.deepEqual(box(run(s)), [30 - 16, 89 + 16, 30 - 16, 49 + 16]);
  assert.equal(box(run(s, k => k % s.w < 30))[0], 30);
});
