'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { plain } = require('../helpers/fixtures');

function setup(prefs = {}) {
  const r = load({ names: ['S', 'BASE_PRESETS', 'presets', 'calFactor', 'applyPreset', 'renderPresets', 'setCal'] });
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

test('a scale correction applies only at the background size it was made at, and follows that size into a new preset', () => {
  const { api, dom } = setup(), el = dom.el, size = (w, h) => { el('#bgw').value = w; el('#bgh').value = h; };
  // calibrated on a custom 200 × 300 background, turned either way; another custom size isn't corrected with it
  el('#preset').value = 'custom'; size(200, 300);
  api.setCal('custom', 1.03, [200, 300]);
  assert.equal(api.calFactor(), 1.03);
  size(300, 200); assert.equal(api.calFactor(), 1.03);
  size(400, 400); assert.equal(api.calFactor(), 1);
  size(200, 300); el('#savepreset').onclick();
  const id = api.S.prefs.userPresets[0].id;
  el('#preset').value = id; size(200, 300);
  assert.equal(api.calFactor(), 1.03, 'saving as a preset keeps the correction');
});

test('saving a newly measured size over a calibrated preset drops the old correction, also one from an older version', () => {
  const { api, dom } = setup({ cal: { panel: 1.02 } }), el = dom.el;// 550 mm corrected to 561
  el('#preset').value = 'panel'; api.applyPreset(false);
  assert.equal(api.calFactor(), 1.02);
  el('#bgw').value = 561; el('#bgh').value = 561;
  assert.equal(api.calFactor(), 1);
  el('#savepreset').onclick();
  el('#preset').value = 'panel'; api.applyPreset(false);
  assert.equal(el('#bgw').value, 561);
  assert.equal(api.calFactor(), 1, 'not 561 × 1.02');
});

test('shadows are ignored on named paper sizes only: a custom size can be another light panel', () => {
  const { api, dom } = load({ names: ['applyPreset', 'S'] });
  api.S.prefs.userPresets = [{ id: 'u1', name: 'My panel', w: 400, h: 400, user: true }];
  for (const [id, on] of [['panel', false], ['a4', true], ['letter', true], ['custom', false], ['u1', false]]) {
    dom.el('#preset').value = id;
    api.applyPreset(false);
    assert.equal(dom.el('#shadow').checked, on, id);
  }
});
