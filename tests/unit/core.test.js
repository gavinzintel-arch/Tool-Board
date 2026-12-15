'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');

const { api, dom } = load({ modules: ['core'], names: ['$', 'esc', 'uid', 'r2', 'toast'] });

test('esc escapes HTML special characters', () => {
  assert.equal(api.esc(`<a href="x">Tom's & co</a>`), '&lt;a href=&quot;x&quot;&gt;Tom&#39;s &amp; co&lt;/a&gt;');
  assert.equal(api.esc(42), '42');
});

test('uid makes distinct short ids', () => {
  const ids = new Set(Array.from({ length: 500 }, api.uid));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[0-9a-z]{10,}$/);
});

test('r2 rounds to two decimals', () => {
  assert.equal(api.r2(1.005 * 1000 / 1000), 1);
  assert.equal(api.r2(215.9), 215.9);
  assert.equal(api.r2(2.3456), 2.35);
});

test('$ looks elements up in the document', () => {
  assert.equal(api.$('#thr'), dom.el('#thr'));
});
