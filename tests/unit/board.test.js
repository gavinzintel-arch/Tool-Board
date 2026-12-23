'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, board, close, overlap } = require('../helpers/fixtures');

function setup() {
  const r = load({ names: ['S', 'B', 'sel', 'kindOf', 'labelW', 'itemPts', 'itemBox', 'groupBox', 'moveItem', 'rotateItem', 'placeFree', 'addItem', 'shapeOf', 'boardChanged'] });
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

test('a tool whose shape was deleted does not throw the other tools off the board', () => {
  const { api, dom } = setup();
  const s = rectShape(60, 20);
  api.S.shapes.push(s);
  api.B.items.push(tool(s, { id: 'gone', sid: 'gone' }), tool(s));
  dom.el('#arrange').onclick();
  for (const it of api.B.items) assert.ok(it.x >= 0 && it.x <= 300 && it.y >= 0 && it.y <= 200, `${it.x}, ${it.y}`);
  api.B.items.pop();
  dom.el('#fitboard').onclick();
  assert.ok(api.B.w > 0 && api.B.h > 0);
});

test('flipping a tool mirrors its finger holes with it, at any angle', () => {
  const r = load({ names: ['S', 'B', 'flipItem'] }), s = rectShape(60, 20);
  r.api.S.shapes.push(s); r.api.B = board();
  const t = tool(s, { rot: 90 }), h = { id: 'h', kind: 'slot', d: 10, len: 20, x: 110, y: 70, rot: 100, att: t.id }, l = { id: 'l', kind: 'label', text: 'x', size: 8, x: 100, y: 90, rot: 0, att: t.id };
  r.api.B.items.push(t, h, l);
  r.api.flipItem(t);
  assert.ok(close(h.x, 110) && close(h.y, 30) && close(h.rot, 80), JSON.stringify(h));
  assert.deepEqual([l.x, l.y, l.rot], [100, 90, 0]);
  r.api.flipItem(t);
  assert.ok(close(h.x, 110) && close(h.y, 70) && close(h.rot, 100));
});

test('duplicating a tool brings its holes and labels, and works when the board is full', () => {
  const { api, dom } = setup(), s = rectShape(280, 180);
  api.S.shapes.push(s);
  const t = tool(s, { x: 150, y: 100 });
  api.B.items.push(t, { id: 'h', kind: 'circle', d: 10, len: 10, x: 150, y: 20, rot: 0, clr: 0, depth: 9, att: t.id });
  api.sel = 0;
  dom.el('#dup').onclick();
  const [, , c, h] = api.B.items;
  assert.equal(h.att, c.id);
  assert.notEqual(h.id, 'h');
  assert.deepEqual([c.x, c.y, h.y], [160, 110, 30]);
});

test('blank or impossible sizes put the old value back or are kept within limits', () => {
  const { api, dom } = setup();
  const type = (id, v) => { dom.el(id).value = v; dom.el(id).onchange(); return dom.el(id).value; };
  assert.equal(type('#bw', ''), 300); assert.equal(api.B.w, 300);
  assert.equal(type('#bh', '-5'), 20); assert.equal(type('#bt', '0'), 2);
  api.B.items.push({ id: 'h', kind: 'circle', d: 25, len: 25, x: 50, y: 50, rot: 0, clr: 0, depth: 1 });
  api.sel = 0;
  assert.equal(type('#sd', ''), 25); assert.equal(type('#sd', '2'), 5);
});

test('undo and redo: each board has its own steps, and quick slider changes make one', () => {
  const r = load({ names: ['S', 'B', 'sel', 'addItem', 'boardChanged', 'renderBoardUI'] }), { api, dom } = r, s = rectShape(40, 20);
  api.S.shapes.push(s);
  const one = board({ id: 'one' }), two = board({ id: 'two' });
  api.S.boards.push(one, two);
  api.B = one; api.renderBoardUI();
  assert.equal(dom.el('#undo').disabled, true);
  api.addItem(s);
  for (const v of [5, 6, 7]) { dom.el('#sdepr').value = v; dom.el('#sdepr').oninput(); }
  api.boardChanged(); // nothing changed: not a step
  dom.el('#undo').onclick();
  assert.equal(one.items[0].depth, 12);
  api.B = two; api.renderBoardUI();
  assert.equal(dom.el('#undo').disabled, true);
  api.B = one; api.renderBoardUI();
  dom.el('#undo').onclick();
  assert.equal(one.items.length, 0);
  dom.el('#undo').onclick(); // nothing left
  dom.el('#redo').onclick(); dom.el('#redo').onclick();
  assert.equal(one.items[0].depth, 7);
  assert.equal(dom.el('#redo').disabled, true);
  dom.el('#undo').onclick();
  one.w = 400; api.boardChanged();
  assert.equal(dom.el('#redo').disabled, true, 'a new change drops the undone ones');
});
