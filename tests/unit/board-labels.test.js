'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, board, close } = require('../helpers/fixtures');

function setup() {
  const r = load({ names: ['S', 'B', 'isToolLabel', 'hideToolLabels', 'showToolLabels', 'addStation', 'itemBox', 'labelW'] });
  const s = rectShape(100, 20, { name: 'Hammer' });
  r.api.S.shapes.push(s);
  r.api.B = board({ auto: { lsize: 7, lmode: 'cut' } });
  const t = { id: 't1', sid: s.id, x: 150, y: 100, rot: 30, flip: false, clr: 1, depth: 12 };
  r.api.B.items.push(t);
  return { ...r, t };
}

test('tool labels can be switched off and back on in the same place', () => {
  const { api, t } = setup();
  api.showToolLabels();
  const lab = api.B.items.find(api.isToolLabel);
  assert.ok(lab, 'a label is added');
  assert.equal(lab.text, 'Hammer');
  assert.equal(lab.att, t.id);
  lab.x += 3; // nudged by hand
  const before = { x: lab.x, y: lab.y, rot: lab.rot };
  api.hideToolLabels();
  assert.ok(!api.B.items.some(api.isToolLabel));
  assert.equal(api.B.stash.length, 1);
  api.showToolLabels();
  const back = api.B.items.find(api.isToolLabel);
  assert.ok(close(back.x, before.x, 1e-9) && close(back.y, before.y, 1e-9) && close(back.rot, before.rot, 1e-9));
  assert.equal(api.B.items.filter(api.isToolLabel).length, 1);
});

test('a station label makes room at the top and widens the board if needed', () => {
  const { api } = setup();
  api.B.items[0].y = 12; api.B.items[0].rot = 0;
  const h0 = api.B.h;
  api.addStation('A very long workcell station name');
  const st = api.B.items.find(o => o.station);
  assert.ok(st);
  assert.ok(api.B.h > h0, 'board grew taller');
  assert.ok(api.B.w >= api.labelW(st) + 4 + 2 * api.B.margin - 1e-9, 'board is as wide as the label');
  assert.ok(api.itemBox(st).y1 <= api.itemBox(api.B.items[0]).y0 + 1e-9);
});
