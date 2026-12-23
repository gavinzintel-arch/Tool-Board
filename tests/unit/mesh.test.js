'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, board } = require('../helpers/fixtures');
const { solid, checkSolid } = require('../helpers/solid');

const { api } = load({ names: ['zoneChains', 'zoneRings', 'area', 'OUT'] });

// a zone map: 255 = outside the board, 0 = board top, 1.. = pocket depth levels
function zones(w, h, f) { const z = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) z[y * w + x] = f(x, y); return z; }

test('a board with one pocket gives the board outline and the pocket outline', () => {
  const w = 40, h = 30;
  const z = zones(w, h, (x, y) => (x < 2 || y < 2 || x >= 38 || y >= 28 ? api.OUT : x >= 10 && x < 20 && y >= 10 && y < 20 ? 1 : 0));
  const chains = api.zoneChains(z, w, h);
  assert.ok(chains.every(c => c.closed), 'no junctions, so every chain is closed');
  // the board: everything that is not outside
  const board = api.zoneRings(chains, k => k !== api.OUT);
  assert.equal(board.length, 1);
  assert.ok(Math.abs(Math.abs(api.area(board[0])) - 36 * 26) < 36 * 26 * 0.02, String(api.area(board[0])));
  // the pocket floor
  const pocket = api.zoneRings(chains, 1);
  assert.equal(pocket.length, 1);
  assert.ok(Math.abs(Math.abs(api.area(pocket[0])) - 100) < 10, String(api.area(pocket[0])));
});

test('pockets that touch make chains that meet at junctions and still close into rings', () => {
  const w = 40, h = 30;
  const z = zones(w, h, (x, y) => (x < 2 || y < 2 || x >= 38 || y >= 28 ? api.OUT : y >= 10 && y < 20 ? (x >= 10 && x < 20 ? 1 : x >= 20 && x < 30 ? 2 : 0) : 0));
  const chains = api.zoneChains(z, w, h);
  assert.ok(chains.some(c => !c.closed), 'there are junctions');
  for (const Z of [1, 2]) {
    const r = api.zoneRings(chains, Z);
    assert.equal(r.length, 1, `zone ${Z}`);
    assert.ok(Math.abs(Math.abs(api.area(r[0])) - 100) < 10, `zone ${Z}: ${api.area(r[0])}`);
  }
  // pocket 1 and 2 together form one 20 × 10 opening in the top
  const both = api.zoneRings(chains, k => k === 1 || k === 2);
  assert.equal(both.length, 1);
  assert.ok(Math.abs(Math.abs(api.area(both[0])) - 200) < 15, String(api.area(both[0])));
});

test('with the antialiased coverage, a slanted pocket edge comes out straight instead of stepped', () => {
  // board covers everything; level 1 is the half-plane below a line at 10° (fully covered pixels inside)
  const w = 60, h = 40, a = 10 * Math.PI / 180, y0 = 18.3, edge = x => y0 + Math.tan(a) * x;
  const tileCov = new Uint8Array(w * h), lev = new Uint8Array(w * h), z = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inB = x >= 2 && y >= 2 && x < w - 2 && y < h - 2; tileCov[y * w + x] = inB ? 255 : 0;
    let k = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (y + (j + 0.5) / 8 > edge(x + (i + 0.5) / 8)) k++;
    lev[y * w + x] = Math.round(k / 64 * 255);
    z[y * w + x] = !inB ? api.OUT : lev[y * w + x] > 127 ? 1 : 0;
  }
  // points every 0.1 px along each chain, so a straight run kept as one long segment is checked too
  const dense = pts => pts.slice(1).flatMap((q, i) => { const p = pts[i]; return Array.from({ length: 10 }, (_, k) => [p[0] + (q[0] - p[0]) * k / 10, p[1] + (q[1] - p[1]) * k / 10]); });
  const dist = (chains) => chains.flatMap(c => (c.own === 1 || c.oth === 1) ? dense(c.pts).filter(p => p[0] > 6 && p[0] < w - 6 && p[1] > 4 && p[1] < h - 4).map(p => Math.abs((p[1] - edge(p[0])) * Math.cos(a))) : []);
  const stepped = dist(api.zoneChains(z, w, h)), smooth = dist(api.zoneChains(z, w, h, [tileCov, lev]));
  assert.ok(smooth.length > 0);
  assert.ok(Math.max(...smooth) < 0.06, `off the line by up to ${Math.max(...smooth)} px`);
  assert.ok(Math.max(...stepped) > Math.max(...smooth) * 2, `without coverage: ${Math.max(...stepped)}`);
});

function model(b, shapes = []) {
  const { api } = solid(load, ['S', 'B', 'buildModel']);
  api.S.shapes.push(...shapes); api.B = board({ w: 60, h: 40, ...b });
  return checkSolid(api.buildModel().tris);
}
const clean = (r, msg) => { assert.deepEqual({ open: r.open, shared: r.shared, flat: r.flat }, { open: 0, shared: 0, flat: 0 }, msg); assert.ok(Math.abs(r.up - r.down) < 0.01, `${msg}: top ${r.up}, bottom ${r.down}`); };
const tool = (s, x, y, depth, extra = {}) => ({ id: 'i' + x + '-' + y, sid: s.id, x, y, rot: 0, flip: false, clr: 0, depth, ...extra });

test('pockets touching or crossing the board edge still give a closed solid', () => {
  const s = rectShape(20, 10);
  const r = model({ items: [tool(s, 30, 5, 10), tool(s, 55, 20, 12, { clr: 1 }), tool(s, 5, 20, 6), tool(s, 5, 38, 6), tool(s, 200, 200, 6)] }, [s]);
  clean(r, 'pockets at the edge');
  // 20 × 10 × 10 on the top edge; on the right 16 × 12 with 1 mm rounded corners; on the left 15 × 10; corner 15 × 7
  const cut = 2000 + (16 * 12 - 2 * (1 - Math.PI / 4)) * 12 + 150 * 6 + 15 * 7 * 6;
  assert.ok(Math.abs(r.volume - (60 * 40 * 20 - cut)) < cut * 0.01, `${60 * 40 * 20 - r.volume} cut, expected ${cut}`);
});

test('boundaries that run a pixel apart or cross at a sliver do not tangle', () => {
  const a = rectShape(30, 12), thin = rectShape(34, 0.6);
  for (const rot of [0, 1, 3, 45]) for (const d of [0, 0.1, 0.25]) clean(model({ items: [tool(a, 25, 20, 10), tool(a, 40, 20 + d, 5, { rot }), tool(thin, 30, 14 + d, 15, { rot }), tool(thin, 30, 26.2, 8, { rot })] }, [a, thin]), `turned ${rot}°, ${d} mm`);
});

test('pockets that meet only at a corner do not share a wall edge', () => {
  const s = rectShape(12, 12);
  clean(model({ items: [tool(s, 20, 12, 10), tool(s, 32, 24, 10), tool(s, 44, 12, 4)] }, [s]), 'corner to corner');
});

test('boards of 1 mm or less have no room for pockets, and stay flat', () => {
  const s = rectShape(20, 10);
  for (const t of [0.5, 1]) { const r = model({ t, items: [tool(s, 20, 20, 10), tool(s, 30, 24, 10, { rot: 30 })] }, [s]); clean(r, `${t} mm`); assert.ok(Math.abs(r.volume - 2400 * t) < 1, `${t} mm: ${r.volume}`); }
});
