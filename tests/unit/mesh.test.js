'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');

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
