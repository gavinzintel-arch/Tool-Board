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
