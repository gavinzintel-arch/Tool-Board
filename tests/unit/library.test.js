'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, plain } = require('../helpers/fixtures');

const { api, dom } = load({ names: ['S', 'pathD', 'thumb', 'shownList', 'renderLib', 'libFolder'] });

test('pathD writes a closed SVG path with two decimals', () => {
  assert.equal(api.pathD([[0, 0], [10.123, 0], [10, 5.5]]), 'M0.00 0.00L10.12 0.00L10.00 5.50Z');
});

test('thumb draws the outline with room for the clearance', () => {
  const svg = api.thumb(rectShape(40, 20));
  assert.match(svg, /^<svg viewBox="-24.2 -14.2 48.4 28.4"/);
  assert.equal((svg.match(/<path /g) || []).length, 2);
});

test('shownList filters by folder and search text and sorts by name', () => {
  api.S.shapes.push(rectShape(1, 1, { name: 'Pliers', folder: 'A' }), rectShape(1, 1, { name: 'Hammer', folder: 'B' }), rectShape(1, 1, { name: 'Big pliers', folder: 'A' }));
  dom.el('#libsearch').value = '';
  api.libFolder = '*';
  assert.deepEqual(plain(api.shownList().map(s => s.name)), ['Big pliers', 'Hammer', 'Pliers']);
  api.libFolder = 'A';
  assert.deepEqual(plain(api.shownList().map(s => s.name)), ['Big pliers', 'Pliers']);
  api.libFolder = '*';
  dom.el('#libsearch').value = 'PLI';
  assert.deepEqual(plain(api.shownList().map(s => s.name)), ['Big pliers', 'Pliers']);
});

test('renderLib shows a card per tool and the count on the tab', () => {
  dom.el('#libsearch').value = '';
  api.libFolder = '*';
  api.renderLib();
  assert.equal(dom.el('#libcount').textContent, '(3)');
  assert.equal((dom.el('#lib').innerHTML.match(/class="lcard/g) || []).length, 3);
});

test('restore: adds usable shapes and boards, keeps what is here, and says what it did', async () => {
  const { api: a, sandbox } = load({ names: ['S', 'initStore', 'restoreBackup'] });
  await a.initStore();
  const here = rectShape(20, 10, { name: 'Mine' }), extra = rectShape(30, 10, { id: '<b>"x', folder: 'New' });
  a.S.shapes.push(here);
  const n = a.S.boards.length;
  const msg = await a.restoreBackup(JSON.stringify({ version: 1, shapes: [{ ...here, name: 'Other' }, null, extra, { ...extra, name: 'twin' }, { id: 'n', pts: [[null, 1], [2, 3], [4, 5]] }],
    boards: [{ id: 'bb', name: 'Bench', w: 100, h: 80, t: 20, margin: 8, items: [{ id: 'i', sid: extra.id, x: 50, y: 40, rot: 0, clr: 1, depth: 9 }] }] }));
  assert.equal(msg, '1 shape, 1 board restored · 2 already here · 2 could not be read');
  assert.equal(here.name, 'Mine');
  assert.match(a.S.shapes[1].id, /^[\w-]+$/);
  assert.equal(a.S.boards[n].items[0].sid, a.S.shapes[1].id, 'the board still finds its tool');
  assert.ok(JSON.parse(sandbox.localStorage.getItem('tbm.boards')).some(b => b.id === 'bb'));
  await assert.rejects(a.restoreBackup('{}'));
});
