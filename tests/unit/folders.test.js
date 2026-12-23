'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, plain } = require('../helpers/fixtures');

function setup(shapes, diskFolders) {
  const r = load({ names: ['S', 'folderNames', 'canonFolder', 'inFolder', 'genSources', 'genIds', 'genFolderName', 'renderGenSrc', 'picks'] });
  r.api.S.shapes.push(...shapes);
  if (diskFolders) r.api.S.diskFolders = diskFolders;
  return r;
}

test('folderNames lists each folder once, case-insensitively, in natural order', () => {
  const { api } = setup([rectShape(1, 1, { folder: 'Bay 10' }), rectShape(1, 1, { folder: 'bay 10' }), rectShape(1, 1, { folder: 'Bay 2' }), rectShape(1, 1)], ['Empty']);
  assert.deepEqual(plain(api.folderNames()), ['Bay 2', 'Bay 10', 'Empty']);
});

test('canonFolder tidies spaces and matches an existing folder spelling', () => {
  const { api } = setup([rectShape(1, 1, { folder: 'Wrenches' })]);
  assert.equal(api.canonFolder('  wrenches '), 'Wrenches');
  assert.equal(api.canonFolder('New   folder'), 'New folder');
  assert.equal(api.canonFolder(''), '');
  assert.equal(api.canonFolder('x'.repeat(80)).length, 60);
});

test('generate sources: picked tools, one per folder, then all tools', () => {
  const a = rectShape(1, 1, { folder: 'A' }), b = rectShape(1, 1, { folder: 'A' }), c = rectShape(1, 1);
  const { api } = setup([a, b, c]);
  api.picks.add(c.id);
  const src = plain(api.genSources());
  assert.deepEqual(src.map(s => s.v), ['p', 'f:A', '*']);
  assert.deepEqual(src[0].ids, [c.id]);
  assert.deepEqual(src[1].ids, [a.id, b.id]);
  assert.equal(src[1].folder, 'A');
  assert.equal(src[2].ids.length, 3);
});

test('choosing a folder as the source fills in the station name', () => {
  const a = rectShape(1, 1, { folder: 'Cell 12' });
  const { api, dom } = setup([a]);
  api.renderGenSrc('f:Cell 12');
  assert.equal(dom.el('#gsrc').value, 'f:Cell 12');
  assert.deepEqual(plain(api.genIds()), [a.id]);
  assert.equal(dom.el('#gstation').value, 'Cell 12');
  assert.equal(dom.el('#generate').disabled, false);
});

test('renaming a folder onto another asks first; changing only the case never saves straight onto the old folder', async () => {
  const saves = [], desk = { load: async () => ({ folder: 'x', shapes: [rectShape(1, 1, { folder: 'Bits' }), rectShape(1, 1, { folder: 'Saws' })], folders: [], boards: [], prefs: {} }),
    saveShape: async s => { saves.push(s.folder); }, removeFolder: async f => { saves.push('-' + f); }, saveBoard: async () => {}, savePrefs: async () => {} };
  const { api, dom } = load({ names: ['S', 'initStore', 'libFolder'], window: { tbmDesktop: desk } });
  await api.initStore();
  api.libFolder = 'Bits'; dom.el('#foldername').value = 'saws';
  await dom.el('#folderrename').onclick();
  assert.deepEqual(saves, [], 'first tap only warns');
  dom.el('#foldername').value = 'bits';
  await dom.el('#folderrename').onclick();
  assert.deepEqual(saves, ['Bits renaming', '-Bits', 'bits', '-Bits renaming']);
  api.libFolder = 'bits'; dom.el('#foldername').value = 'saws';
  await dom.el('#folderrename').onclick(); await dom.el('#folderrename').onclick();
  assert.deepEqual(plain(api.S.shapes.map(s => s.folder)), ['Saws', 'Saws']);
});
