'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, board, close, overlap } = require('../helpers/fixtures');

function setup() {
  const r = load({ names: ['S', 'B', 'sel', 'kindOf', 'labelW', 'itemPts', 'itemBox', 'groupBox', 'moveItem', 'rotateItem', 'placeFree', 'addItem', 'shapeOf'] });
  r.api.B = board();
  return r;
}
const tool = (s, extra = {}) => ({ id: 'i' + s.id, sid: s.id, x: 100, y: 50, rot: 0, flip: false, clr: 1, depth: 12, ...extra });

test('kindOf tells tools, holes and labels apart', () => {
  const { api } = setup();
  assert.equal(api.kindOf({ sid: 's1' }), 'tool');
  assert.equal(api.kindOf({ kind: 'circle' }), 'hole');
  assert.equal(api.kindOf({ kind: 'slot' }), 'hole');
  assert.equal(api.kindOf({ kind: 'label' }), 'label');
});

test('a tool outline is placed, rotated and mirrored on the board', () => {
  const { api } = setup();
  const s = rectShape(40, 10, { pts: [[-20, -5], [20, -5], [20, 5], [-20, 5]] });
  api.S.shapes.push(s);
  const it = tool(s);
  // boxes include the 1 mm clearance
  assert.deepEqual({ ...api.itemBox(it) }, { x0: 79, y0: 44, x1: 121, y1: 56 });
  it.rot = 90;
  const b = api.itemBox(it);
  assert.ok(close(b.x0, 94) && close(b.x1, 106) && close(b.y0, 29) && close(b.y1, 71), JSON.stringify(b));
  const tri = rectShape(10, 10, { pts: [[0, 0], [10, 0], [0, 10]] });
  api.S.shapes.push(tri);
  const f = tool(tri, { flip: true });
  assert.equal(api.itemPts(f)[1][0], 90);
});

test('holes and labels have the expected size', () => {
  const { api } = setup();
  const hole = api.itemBox({ kind: 'circle', d: 20, x: 50, y: 50, rot: 0 });
  assert.ok(close(hole.x1 - hole.x0, 20, 1e-9) && close(hole.y1 - hole.y0, 20, 1e-9));
  const slot = api.itemBox({ kind: 'slot', d: 20, len: 50, x: 50, y: 50, rot: 0 });
  assert.ok(close(slot.x1 - slot.x0, 50, 1e-9));
  const lab = { kind: 'label', text: 'Hammer', size: 10, x: 50, y: 50, rot: 0 };
  // the test font is 0.6 × size per character
  assert.ok(close(api.labelW(lab), 36, 1e-9));
  const lb = api.itemBox(lab);
  assert.ok(close(lb.x1 - lb.x0, 37, 1e-9) && close(lb.y1 - lb.y0, 12, 1e-9));
});

test('moving or rotating a tool brings its attached holes and labels along', () => {
  const { api } = setup();
  const s = rectShape(40, 10);
  api.S.shapes.push(s);
  const t = tool(s), h = { id: 'h', kind: 'circle', d: 10, x: 100, y: 45, rot: 0, att: t.id };
  api.B.items.push(t, h);
  api.moveItem(t, 10, 5);
  assert.deepEqual([h.x, h.y], [110, 50]);
  api.rotateItem(t, 180);
  assert.equal(t.rot, 180);
  assert.ok(close(h.x, 110) && close(h.y, 60), `${h.x}, ${h.y}`);
  const g = api.groupBox(t);
  assert.ok(close(g.y1, 65), JSON.stringify(g));
});

test('addItem puts a new tool where it does not overlap the others', () => {
  const { api } = setup();
  const s = rectShape(60, 30);
  api.S.shapes.push(s);
  api.addItem(s); api.addItem(s); api.addItem(s);
  const boxes = api.B.items.map(api.itemBox);
  assert.equal(boxes.length, 3);
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(!overlap(boxes[i], boxes[j]), `${i} and ${j} overlap`);
  for (const b of boxes) assert.ok(b.x0 >= 8 && b.y0 >= 8 && b.x1 <= 292 && b.y1 <= 192, JSON.stringify(b));
});
