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

// ---------- odd files and failures ----------
const quiet = async fn => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };
// Makes fs/promises treat file names as Windows does: case is kept but ignored.
async function ignoringCase(fn) {
  const fsp = require('fs/promises'), orig = {};
  const real = p => {
    const parts = path.resolve(String(p)).split(path.sep);
    let at = parts.shift() + path.sep;
    for (const n of parts) {
      let names = [];
      try { names = fs.readdirSync(at); } catch {}
      at = path.join(at, names.find(x => x.toLowerCase() === n.toLowerCase()) || n);
    }
    return at;
  };
  for (const k of ['mkdir', 'open', 'writeFile', 'readdir', 'readFile', 'rm', 'rmdir', 'stat']) { orig[k] = fsp[k]; fsp[k] = (p, ...a) => orig[k].call(fsp, real(p), ...a); }
  orig.rename = fsp.rename;
  fsp.rename = (a, b) => orig.rename.call(fsp, real(a), path.join(real(path.dirname(b)), path.basename(b)));
  try { return await fn(); } finally { Object.assign(fsp, orig); }
}

test('Windows: changing only the case of a folder name keeps its tools', () => ignoringCase(async () => {
  const dir = tmp();
  await lib.ensure(dir);
  for (const id of ['a', 'b']) await lib.saveShape(dir, rectShape(1, 1, { id, folder: 'bench' }));
  for (const id of ['a', 'b']) await lib.saveShape(dir, rectShape(1, 1, { id, folder: 'Bench' }));
  await lib.removeFolder(dir, 'bench');
  assert.deepEqual(fs.readdirSync(path.join(dir, 'shapes')), ['Bench']);
  assert.deepEqual((await lib.load(dir)).shapes.map(s => s.id + s.folder).sort(), ['aBench', 'bBench']);
}));

test('Windows: a folder that is in use keeps its old spelling and its tools', () => ignoringCase(async () => {
  const dir = tmp(), fsp = require('fs/promises'), rename = fsp.rename;
  await lib.ensure(dir);
  await lib.saveShape(dir, rectShape(1, 1, { id: 'a', folder: 'bench' }));
  fsp.rename = (a, b) => (a.endsWith('.tmp') ? rename(a, b) : Promise.reject(Object.assign(new Error('in use'), { code: 'EPERM' })));
  try { await lib.saveShape(dir, rectShape(1, 1, { id: 'a', name: 'new', folder: 'Bench' })); } finally { fsp.rename = rename; }
  assert.deepEqual((await lib.load(dir)).shapes.map(s => s.name + s.folder), ['newbench']);
}));

test('folder names that Windows would change or refuse', () => {
  assert.equal(lib.folderDir('con.old'), 'con_.old');
  assert.equal(lib.folderDir('Console'), 'Console');
  assert.equal(lib.folderDir('a'.repeat(59) + '.b'), 'a'.repeat(59));
  assert.equal(lib.folderDir('???'), '_');
  assert.equal(lib.folderDir('  '), '');
});

test('files that are not shapes or boards are skipped and listed', () => quiet(async () => {
  const dir = tmp();
  await lib.ensure(dir);
  await lib.saveShape(dir, rectShape(1, 1, { id: 'ok' }));
  await lib.saveBoard(dir, board());
  fs.writeFileSync(path.join(dir, 'shapes', 'backup.json'), '{"shapes":[]}');
  fs.writeFileSync(path.join(dir, 'shapes', 'cut.json'), '{"id":"cut","pts":[[1,');
  fs.writeFileSync(path.join(dir, 'boards', 'null.json'), 'null');
  const d = await lib.load(dir);
  assert.deepEqual(d.shapes.map(s => s.id), ['ok']);
  assert.deepEqual(d.boards.map(b => b.id), ['b1']);
  assert.deepEqual(d.problems.map(p => path.basename(p.file)).sort(), ['backup.json', 'cut.json', 'null.json']);
  assert.ok(exists(path.join(dir, 'shapes', 'cut.json')), 'left where it was');
}));

test('a damaged prefs.json is kept beside the new one', () => quiet(async () => {
  const dir = tmp();
  await lib.ensure(dir);
  fs.writeFileSync(path.join(dir, 'prefs.json'), '{"cameras":[{"id":"c1"');
  const d = await lib.load(dir);
  assert.deepEqual(d.prefs, {});
  assert.equal(d.problems.length, 1);
  await lib.savePrefs(dir, { clr: 1 });
  assert.match(fs.readFileSync(path.join(dir, 'prefs.unreadable.json'), 'utf8'), /cameras/);
}));

test('two files with one id load as one tool, the newest, and are deleted together', async () => {
  const dir = tmp(), f = n => path.join(dir, 'shapes', n);
  await lib.ensure(dir);
  await lib.saveShape(dir, rectShape(1, 1, { id: 'a', name: 'new' }));
  fs.writeFileSync(f('a-LAPTOP.json'), JSON.stringify(rectShape(1, 1, { id: 'a', name: 'old' })));
  fs.utimesSync(f('a-LAPTOP.json'), 1000, 1000);
  assert.deepEqual((await lib.load(dir)).shapes.map(s => s.name), ['new']);
  fs.utimesSync(f('a.json'), 500, 500);
  assert.deepEqual((await lib.load(dir)).shapes.map(s => s.name), ['old']);
  await lib.deleteShape(dir, 'a');
  assert.deepEqual((await lib.load(dir)).shapes, []);
});

test('deleting a shape only deletes a photo in images/', async () => {
  const dir = tmp();
  await lib.ensure(dir);
  await lib.saveBoard(dir, board());
  await lib.saveShape(dir, rectShape(1, 1, { id: 'a', photo: 'boards/b1.json' }));
  await lib.deleteShape(dir, 'a');
  assert.equal((await lib.load(dir)).boards.length, 1);
  assert.throws(() => lib.photoFile(dir, 'prefs.json'));
});

test('a file held open for a moment is saved on a later try; a failed save leaves no temporary file', async () => {
  const dir = tmp(), fsp = require('fs/promises'), rename = fsp.rename;
  await lib.ensure(dir);
  const busy = () => Promise.reject(Object.assign(new Error('busy'), { code: 'EPERM' }));
  let n = 0;
  try {
    fsp.rename = (a, b) => (n++ < 2 ? busy() : rename(a, b));
    await lib.saveBoard(dir, board({ name: 'saved' }));
    fsp.rename = () => Promise.reject(Object.assign(new Error('full'), { code: 'ENOSPC' }));
    await assert.rejects(lib.saveBoard(dir, board({ name: 'lost' })), /full/);
  } finally { fsp.rename = rename; }
  assert.deepEqual(fs.readdirSync(path.join(dir, 'boards')), ['b1.json']);
  assert.equal((await lib.load(dir)).boards[0].name, 'saved');
});

test('changing folder: a copy that stopped part way is done again; a folder inside the library is refused', async () => {
  const a = tmp(), b = tmp(), fsp = require('fs/promises'), cp = fsp.cp;
  await lib.ensure(a);
  await lib.saveShape(a, rectShape(1, 1, { id: 'one' }));
  await lib.saveBoard(a, board());
  fsp.cp = (from, ...r) => (from.endsWith('boards') ? Promise.reject(new Error('disk full')) : cp(from, ...r));
  try { await assert.rejects(lib.adoptFolder(a, b), /disk full/); } finally { fsp.cp = cp; }
  await lib.adoptFolder(a, b);
  assert.equal((await lib.load(b)).boards.length, 1);
  assert.ok(!exists(path.join(b, '.copying')));
  await assert.rejects(lib.adoptFolder(a, path.join(a, 'exports')), /not inside/);
  assert.deepEqual(fs.readdirSync(path.join(a, 'exports')), []);
});
