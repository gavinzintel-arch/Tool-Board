'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { board } = require('../helpers/fixtures');

const { api } = load({ names: ['B', 'groupPolys', 'clampD', 'OUT'] });
const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];

test('groupPolys puts each hole in the smallest outline around it', () => {
  const big = { pts: sq(0, 0, 100), outer: true }, small = { pts: sq(10, 10, 30), outer: true };
  const holeInSmall = { pts: sq(20, 20, 5).reverse(), outer: false }, holeInBig = { pts: sq(60, 60, 10).reverse(), outer: false };
  const g = api.groupPolys([big, small, holeInSmall, holeInBig]);
  assert.equal(g.length, 2);
  assert.equal(g.find(p => p.outer === small.pts).holes.length, 1);
  assert.equal(g.find(p => p.outer === big.pts).holes[0], holeInBig.pts);
});

test('clampD keeps pockets between 0.5 mm and 1 mm short of the board thickness', () => {
  api.B = board({ t: 20 });
  assert.equal(api.clampD({ depth: 12 }), 12);
  assert.equal(api.clampD({ depth: 50 }), 19);
  assert.equal(api.clampD({ depth: 0 }), 0.5);
  assert.equal(api.clampD({ kind: 'label', mode: 'cut', amt: 1 }), 1);
  assert.equal(api.clampD({ kind: 'label', mode: 'raise', amt: 1.5 }), -1.5);
  assert.equal(api.OUT, 255);
});

test('a board too thin for pockets caps them at 0, never above the top', () => {
  for (const t of [0, 0.5, 1]) { api.B = board({ t }); assert.equal(api.clampD({ depth: 10 }), 0); assert.equal(api.clampD({ kind: 'label', mode: 'recess', amt: 1 }), 0); }
});
