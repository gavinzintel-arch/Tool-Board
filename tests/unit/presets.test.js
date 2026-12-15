'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { plain } = require('../helpers/fixtures');

function setup(prefs = {}) {
  const r = load({ names: ['S', 'BASE_PRESETS', 'presets', 'calFactor', 'applyPreset', 'renderPresets'] });
  Object.assign(r.api.S.prefs, prefs);
  return r;
}

test('the light panel is the first built-in preset at 550 × 550 mm', () => {
  const { api } = setup();
  const p = plain(api.presets());
  assert.deepEqual(p[0], { id: 'panel', name: 'Light panel', w: 550, h: 550 });
  assert.ok(p.some(x => x.id === 'a4' && x.w === 210 && x.h === 297));
});

test('saved sizes override built-in presets and user presets are added at the end', () => {
  const { api } = setup({ presets: { panel: { w: 500, h: 400 } }, userPresets: [{ id: 'u1', name: 'Mine', w: 100, h: 50, user: true }] });
  const p = plain(api.presets());
  assert.equal(p[0].w, 500);
  assert.equal(p[0].h, 400);
  assert.equal(p[p.length - 1].id, 'u1');
});

test('applyPreset fills in the background size and remembers the choice', () => {
  const { api, dom } = setup();
  dom.el('#preset').value = 'a4';
  api.applyPreset(false);
  assert.equal(dom.el('#bgw').value, 210);
  assert.equal(dom.el('#bgh').value, 297);
  assert.equal(api.S.prefs.preset, 'a4');
  assert.equal(dom.el('#panelhint').hidden, true);
});

test('calFactor is 1 unless that preset was calibrated', () => {
  const { api, dom } = setup({ cal: { a4: 1.02 } });
  dom.el('#preset').value = 'panel';
  assert.equal(api.calFactor(), 1);
  dom.el('#preset').value = 'a4';
  assert.equal(api.calFactor(), 1.02);
});
