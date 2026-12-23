'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, turnedRect, board, close, overlap, plain } = require('../helpers/fixtures');

const NAMES = ['S', 'B', 'toolOrient', 'polyCentroid', 'spanAt', 'skyline', 'packBoard', 'fingerHole', 'nameLabel', 'itemBox', 'groupBox', 'kindOf', 'renderGenSrc'];

test('toolOrient turns a tool so its long side is horizontal', () => {
  const { api } = load({ names: NAMES });
  assert.equal(api.toolOrient(rectShape(100, 20)), 0);
  const r = api.toolOrient(rectShape(20, 100));
  assert.ok(r === 90 || r === 270, String(r));
  // a 100 × 20 bar drawn at 30°: turning it by -30° (330°) lines it up
  assert.ok(close(api.toolOrient(turnedRect(100, 20, 30)), 330, 0.11), String(api.toolOrient(turnedRect(100, 20, 30))));
});

test('polyCentroid and spanAt', () => {
  const { api } = load({ names: NAMES });
  assert.deepEqual(plain(api.polyCentroid([[0, 0], [10, 0], [10, 4], [0, 4]])), [5, 2]);
  assert.deepEqual(plain(api.spanAt([[0, 0], [10, 0], [10, 4], [0, 4]], 3)), [0, 4]);
  assert.equal(api.spanAt([[0, 0], [10, 0], [10, 4], [0, 4]], 20), null);
});

test('skyline packs boxes into the width without overlaps', () => {
  const { api } = load({ names: NAMES });
  const gs = [[50, 20], [30, 40], [70, 10], [20, 20], [40, 30], [60, 15]].map(([w, h]) => ({ w, h }));
  const r = api.skyline(gs, (a, b) => b.h - a.h, 100, 5);
  assert.ok(r, 'should fit');
  const boxes = gs.map((g, i) => ({ x0: r.pos[i][0], y0: r.pos[i][1], x1: r.pos[i][0] + g.w, y1: r.pos[i][1] + g.h }));
  for (const b of boxes) assert.ok(b.x0 >= 0 && b.x1 <= 100 + 1e-9 && b.y1 <= r.h + 1e-9);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    // the gap is kept between boxes
    assert.ok(a.x1 + 5 <= b.x0 + 1e-9 || b.x1 + 5 <= a.x0 + 1e-9 || a.y1 + 5 <= b.y0 + 1e-9 || b.y1 + 5 <= a.y0 + 1e-9, `${i} and ${j}`);
  }
  assert.equal(api.skyline([{ w: 150, h: 10 }], (a, b) => 0, 100, 5), null);
});

test('a finger hole sits on the top edge at the balance point and is attached', () => {
  const { api } = load({ names: NAMES });
  api.B = board();
  const s = rectShape(100, 20);
  api.S.shapes.push(s);
  const t = { id: 't1', sid: s.id, x: 150, y: 100, rot: 0, flip: false, clr: 1, depth: 12 };
  api.B.items.push(t);
  const h = api.fingerHole(t, 'circle', 25);
  assert.equal(h.att, 't1');
  assert.ok(close(h.x, 150) && close(h.y, 90), `${h.x}, ${h.y}`);
  const slot = api.fingerHole(t, 'slot', 20);
  assert.ok(slot.len >= 32 && slot.len <= 60, String(slot.len));
});

test('the Generate board button packs a folder into a sized board', async () => {
  const { api, dom } = load({ names: NAMES });
  const shapes = [rectShape(180, 30, { name: 'Wrench 10' }), rectShape(150, 25, { name: 'Wrench 2' }), rectShape(40, 120, { name: 'Pliers' }),
    rectShape(60, 60, { name: 'Tape' }), turnedRect(200, 20, 45, { name: 'Screwdriver' })].map(s => ({ ...s, folder: 'Cell 12' }));
  api.S.shapes.push(...shapes);
  api.renderGenSrc('f:Cell 12');
  Object.assign(dom.el('#glab'), { checked: true });
  Object.assign(dom.el('#gston'), { checked: true });
  for (const [id, v] of Object.entries({ '#glsize': '7', '#glmode': 'cut', '#ghole': 'circle', '#ghd': '25', '#ggap': '8', '#gt': '20', '#gm': '8' })) dom.el(id).value = v;
  dom.el('#generate').onclick();
  const B = api.B;
  assert.equal(B.name, 'Cell 12');
  assert.equal(B.items.filter(i => api.kindOf(i) === 'tool').length, 5);
  assert.equal(B.items.filter(i => i.kind === 'circle').length, 5);
  assert.equal(B.items.filter(i => i.kind === 'label' && !i.station).length, 5);
  assert.equal(B.items.filter(i => i.station).length, 1);
  assert.ok(api.S.boards.includes(B));
  // every tool group stays inside the margins and apart from the others
  const groups = B.items.filter(i => !i.att && !i.station).map(api.groupBox);
  for (const g of groups) assert.ok(g.x0 >= 8 - 1e-6 && g.y0 >= 8 - 1e-6 && g.x1 <= B.w - 8 + 1e-6 && g.y1 <= B.h - 8 + 1e-6, JSON.stringify(g));
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) assert.ok(!overlap(groups[i], groups[j]), `${i} and ${j}`);
  // the labels are sorted by name, in natural order
  assert.deepEqual(plain(B.items.filter(i => i.kind === 'label' && !i.station).map(i => i.text)), ['Pliers', 'Screwdriver', 'Tape', 'Wrench 2', 'Wrench 10']);
});

test('packBoard keeps the station label at the top and packs tools under it', () => {
  const { api } = load({ names: NAMES });
  api.B = board();
  const s = rectShape(100, 40);
  api.S.shapes.push(s);
  api.B.items.push({ id: 'a', sid: s.id, x: 0, y: 0, rot: 0, flip: false, clr: 1, depth: 10 }, { id: 'b', sid: s.id, x: 0, y: 0, rot: 0, flip: false, clr: 1, depth: 10 },
    { id: 'st', kind: 'label', station: true, text: 'Station', size: 12, mode: 'cut', amt: 1, x: 0, y: 0, rot: 0, clr: 0, depth: 0 });
  assert.equal(api.packBoard(8), true);
  const st = api.B.items[2], top = Math.min(api.itemBox(api.B.items[0]).y0, api.itemBox(api.B.items[1]).y0);
  assert.ok(api.itemBox(st).y1 <= top, 'station label above the tools');
  assert.ok(close(st.x, api.B.w / 2));
  for (const it of api.B.items.slice(0, 2)) { const b = api.itemBox(it); assert.ok(b.x0 >= 8 - 1e-6 && b.x1 <= api.B.w - 8 + 1e-6 && b.y1 <= api.B.h - 8 + 1e-6); }
});

test('packBoard leaves a tool that was deleted from the library where it is', () => {
  const { api } = load({ names: NAMES });
  const s = rectShape(100, 40), tool = (id, sid) => ({ id, sid, x: 70, y: 60, rot: 0, flip: false, clr: 1, depth: 10 });
  api.S.shapes.push(s);
  api.B = board({ items: [tool('a', s.id), tool('gone', 'deleted')] });
  assert.equal(api.packBoard(8), true);
  assert.deepEqual([api.B.w, api.B.h], [118, 58]);
  assert.deepEqual([api.B.items[1].x, api.B.items[1].y], [70, 60]);
  api.B = board({ items: [tool('gone', 'deleted')] });
  assert.equal(api.packBoard(8), false);
  assert.equal(api.B.w, 300);
});
