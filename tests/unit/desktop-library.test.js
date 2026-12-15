'use strict';
// The desktop app's library folder (desktop/library.js), on a real temporary folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('../../desktop/library');
const { rectShape, board } = require('../helpers/fixtures');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-lib-'));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const exists = f => fs.existsSync(f);

test('load makes the folder layout and starts empty', async () => {
  const dir = tmp();
  const d = await lib.load(dir);
  assert.deepEqual(d, { folder: dir, shapes: [], folders: [], boards: [], prefs: {}, portable: false });
  for (const s of lib.SUBDIRS) assert.ok(exists(path.join(dir, s)), s);
  assert.equal((await lib.load(dir, 'X:\\stick')).portable, true);
});

test('shapes are saved in their tool folder and move with it', async () => {
  const dir = tmp();
  const s = rectShape(20, 10, { id: 's/1', folder: 'Wrenches' });
  await lib.saveShape(dir, s);
  const inF = path.join(dir, 'shapes', 'Wrenches', 's~2f1.json');
  assert.deepEqual(json(inF), s);
  await lib.saveShape(dir, { ...s, folder: '' });
  assert.ok(!exists(inF), 'old copy removed');
  assert.ok(exists(path.join(dir, 'shapes', 's~2f1.json')));
  const d = await lib.load(dir);
  assert.equal(d.shapes.length, 1);
  assert.deepEqual(d.folders, ['Wrenches'], 'the empty folder is still listed');
});

test('the folder a file sits in wins over the folder written in it', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  fs.mkdirSync(path.join(dir, 'shapes', 'Moved'));
  fs.writeFileSync(path.join(dir, 'shapes', 'Moved', 'a.json'), JSON.stringify(rectShape(1, 1, { id: 'a', folder: 'Old' })));
  fs.writeFileSync(path.join(dir, 'shapes', 'Moved', 'bad.json'), '{not json');
  const warn = console.warn; console.warn = () => {};
  try {
    const d = await lib.load(dir);
    assert.equal(d.shapes.length, 1);
    assert.equal(d.shapes[0].folder, 'Moved');
  } finally { console.warn = warn; }
});

test('shapes load oldest first, boards by id', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  await lib.saveShape(dir, rectShape(1, 1, { id: 'x', created: 30 }));
  await lib.saveShape(dir, rectShape(1, 1, { id: 'y', created: 10 }));
  await lib.saveBoard(dir, board({ id: 'b2' }));
  await lib.saveBoard(dir, board({ id: 'b1' }));
  const d = await lib.load(dir);
  assert.deepEqual(d.shapes.map(s => s.id), ['y', 'x']);
  assert.deepEqual(d.boards.map(b => b.id), ['b1', 'b2']);
});

test('boards, prefs and deletes', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  await lib.saveBoard(dir, board());
  await lib.savePrefs(dir, { clr: 2 });
  assert.deepEqual((await lib.load(dir)).prefs, { clr: 2 });
  await lib.deleteBoard(dir, 'b1');
  assert.deepEqual((await lib.load(dir)).boards, []);
  assert.ok(!fs.readdirSync(path.join(dir, 'boards')).some(n => n.endsWith('.tmp')), 'no temporary files left');
});

test('photos are saved under images/ and deleted with their shape', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  const rel = await lib.savePhoto(dir, 's1', 'Big wrench!', 'data:image/jpeg;base64,' + Buffer.from('jpeg').toString('base64'));
  assert.equal(rel, 'images/Big-wrench_s1.jpg');
  assert.equal(fs.readFileSync(path.join(dir, rel), 'utf8'), 'jpeg');
  await lib.saveShape(dir, rectShape(1, 1, { id: 's1', photo: rel, folder: 'A' }));
  await lib.deleteShape(dir, 's1');
  assert.ok(!exists(path.join(dir, rel)));
  assert.deepEqual((await lib.load(dir)).shapes, []);
  await assert.rejects(lib.savePhoto(dir, 's2', 'x', 'data:text/html;base64,AAAA'), /Not an image/);
});

test('paths outside the library folder are refused', () => {
  const dir = tmp();
  assert.equal(lib.inside(dir, 'images/a.jpg'), path.join(dir, 'images', 'a.jpg'));
  assert.throws(() => lib.inside(dir, '../secret.txt'), /outside/);
  assert.throws(() => lib.inside(dir, path.resolve(dir, '..', 'x')), /outside/);
});

test('folder names are made safe for Windows', () => {
  assert.equal(lib.folderDir('a/b:c*?'), 'abc');
  assert.equal(lib.folderDir('Trailing. '), 'Trailing');
  assert.equal(lib.folderDir('CON'), 'CON_');
  assert.equal(lib.folderDir(''), '');
  assert.equal(lib.fileId('a.b'), 'a~2eb');
});

test('make and remove empty tool folders', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  await lib.makeFolder(dir, 'Sockets');
  assert.deepEqual((await lib.load(dir)).folders, ['Sockets']);
  await lib.saveShape(dir, rectShape(1, 1, { id: 'k', folder: 'Sockets' }));
  await lib.removeFolder(dir, 'Sockets');
  assert.ok(exists(path.join(dir, 'shapes', 'Sockets')), 'a folder with tools in it stays');
  await lib.deleteShape(dir, 'k');
  await lib.removeFolder(dir, 'Sockets');
  assert.ok(!exists(path.join(dir, 'shapes', 'Sockets')));
});

test('switching to an empty folder copies the library; a folder with a library is kept', async () => {
  const a = tmp(), b = tmp(), c = tmp();
  await lib.saveShape(a, rectShape(1, 1, { id: 'one' }));
  await lib.ensure(a);
  await lib.savePrefs(a, { clr: 1 });
  await lib.adoptFolder(a, b);
  assert.deepEqual((await lib.load(b)).shapes.map(s => s.id), ['one']);
  assert.deepEqual((await lib.load(b)).prefs, { clr: 1 });
  await lib.saveShape(c, rectShape(1, 1, { id: 'two' }));
  await lib.adoptFolder(a, c);
  assert.deepEqual((await lib.load(c)).shapes.map(s => s.id), ['two']);
});
