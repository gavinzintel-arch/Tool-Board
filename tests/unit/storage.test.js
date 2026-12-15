'use strict';
// The three storage adapters: browser storage (local), Claude account storage (db) and the
// desktop app's library folder (disk, through window.tbmDesktop).
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const { rectShape, board, plain } = require('../helpers/fixtures');

const NAMES = ['S', 'LS', 'initStore', 'saveShape', 'deleteShape', 'saveBoard', 'deleteBoard', 'savePrefs', 'useDisk', 'picks'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const stored = (sb, k) => JSON.parse(sb.localStorage.getItem('tbm.' + k));

// a stand-in for desktop/preload.js that records every call
function fakeDesk(lib = {}) {
  const calls = [];
  const rec = name => async (...a) => { calls.push([name, ...JSON.parse(JSON.stringify(a))]); };
  return {
    calls,
    load: async () => ({ folder: 'C:\\Lib', shapes: [], folders: [], boards: [], prefs: {}, portable: false, ...lib }),
    saveShape: rec('saveShape'), deleteShape: rec('deleteShape'), saveBoard: rec('saveBoard'), deleteBoard: rec('deleteBoard'),
    savePrefs: rec('savePrefs'), makeFolder: rec('makeFolder'), removeFolder: rec('removeFolder'),
    savePhoto: async () => 'images/x.jpg', photoURL: r => 'tbmlib://lib/' + r,
  };
}

test('local: starts empty and says it is using this browser', async () => {
  const { api, dom } = load({ names: NAMES });
  await api.initStore();
  assert.equal(api.S.mode, 'local');
  assert.deepEqual(plain(api.S.shapes), []);
  assert.equal(dom.el('#store').textContent, 'Storage: this browser');
});

test('local: shapes, boards and prefs are kept in localStorage under tbm.*', async () => {
  const { api, sandbox } = load({ names: NAMES });
  await api.initStore();
  const s = rectShape(20, 10);
  api.S.shapes.push(s);
  assert.equal(await api.saveShape(s), true);
  assert.deepEqual(stored(sandbox, 'shapes'), [s]);
  const b = board();
  api.S.boards.push(b);
  await api.saveBoard(b);
  assert.ok(stored(sandbox, 'boards').some(x => x.id === 'b1'));
  api.S.prefs.clr = 2;
  api.savePrefs();
  await wait(700);
  assert.equal(stored(sandbox, 'prefs').clr, 2);
  await api.deleteShape(s.id);
  await api.deleteBoard('b1');
  assert.deepEqual(stored(sandbox, 'shapes'), []);
  assert.ok(!stored(sandbox, 'boards').some(x => x.id === 'b1'));
});

test('local: a saved library is loaded again on the next start', async () => {
  const first = load({ names: NAMES });
  const s = rectShape(20, 10);
  first.sandbox.localStorage.setItem('tbm.shapes', JSON.stringify([s]));
  const { api } = load({ names: NAMES, window: { localStorage: first.sandbox.localStorage } });
  await api.initStore();
  assert.deepEqual(plain(api.S.shapes), [s]);
});

test('disk: the desktop app library folder is used when window.tbmDesktop is there', async () => {
  const s = rectShape(30, 10, { folder: 'Wrenches' });
  const desk = fakeDesk({ shapes: [s], folders: ['Empty'], prefs: { clr: 1.5 } });
  const { api, dom } = load({ names: NAMES, window: { tbmDesktop: desk } });
  await api.initStore();
  assert.equal(api.S.mode, 'disk');
  assert.equal(api.S.folder, 'C:\\Lib');
  assert.deepEqual(plain(api.S.shapes), [s]);
  assert.deepEqual(plain(api.S.diskFolders), ['Empty']);
  assert.equal(api.S.prefs.clr, 1.5);
  assert.equal(dom.el('#diskbar').hidden, false);
  assert.equal(dom.el('#store').textContent, 'Storage: folder on this PC');
});

test('disk: saves and deletes go to the library folder, not localStorage', async () => {
  const desk = fakeDesk();
  const { api, sandbox } = load({ names: NAMES, window: { tbmDesktop: desk } });
  await api.initStore();
  const s = rectShape(20, 10);
  api.S.shapes.push(s);
  await api.saveShape(s);
  await api.saveBoard(board());
  api.S.prefs.x = 1; api.savePrefs(); await wait(700);
  await api.deleteShape(s.id);
  await api.deleteBoard('b1');
  assert.deepEqual(desk.calls.map(c => c[0]), ['saveShape', 'saveBoard', 'savePrefs', 'deleteShape', 'deleteBoard']);
  assert.equal(desk.calls[0][1].id, s.id);
  assert.equal(sandbox.localStorage.getItem('tbm.shapes'), null);
});

test('disk: on first run, a library saved in browser storage is copied into the folder', async () => {
  const desk = fakeDesk();
  const s = rectShape(20, 10);
  const prev = load({ names: [] }).sandbox.localStorage;
  prev.setItem('tbm.shapes', JSON.stringify([s]));
  prev.setItem('tbm.boards', JSON.stringify([board()]));
  const { api } = load({ names: NAMES, window: { tbmDesktop: desk, localStorage: prev } });
  await api.initStore();
  assert.deepEqual(plain(api.S.shapes), [s]);
  assert.deepEqual(desk.calls.map(c => c[0]), ['saveShape', 'saveBoard', 'savePrefs']);
});

test('disk: if the folder cannot be opened, the app falls back to browser storage', async () => {
  const desk = fakeDesk();
  desk.load = async () => { throw new Error('drive gone'); };
  const { api, dom } = load({ names: NAMES, window: { tbmDesktop: desk, console: { ...console, error() {} } } });
  await api.initStore();
  assert.equal(api.S.mode, 'local');
  assert.equal(dom.el('#store').textContent, 'Storage: library folder unavailable');
});

// a stand-in for the Claude artifact storage API: db.doc(path) / .collection(name)
function fakeClaude(seed = {}) {
  const docs = new Map(Object.entries(seed));
  const doc = p => ({
    get: async () => ({ exists: docs.has(p), data: () => docs.get(p) }),
    set: async v => { docs.set(p, JSON.parse(JSON.stringify(v))); },
    delete: async () => { docs.delete(p); },
    collection: name => ({
      doc: id => doc(p + '/' + name + '/' + id),
      get: async () => ({ docs: [...docs].filter(([k]) => k.startsWith(p + '/' + name + '/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }),
    }),
  });
  return { docs, claude: { use: async what => (what === 'db' ? { doc } : { id: async () => 'u1' }) } };
}

test('db: with a Claude account, the library is loaded from and saved to the account', async () => {
  const s = rectShape(20, 10);
  const { docs, claude } = fakeClaude({ ['data/users/u1/lib/shapes/' + s.id]: s, 'data/users/u1/prefs': { clr: 3 } });
  const { api, dom } = load({ names: NAMES, window: { claude } });
  await api.initStore();
  assert.equal(api.S.mode, 'db');
  assert.deepEqual(plain(api.S.shapes.map(x => x.id)), [s.id]);
  assert.equal(api.S.prefs.clr, 3);
  assert.equal(dom.el('#store').textContent, 'Storage: your Claude account');
  const t = rectShape(5, 5);
  await api.saveShape(t);
  assert.ok(docs.has('data/users/u1/lib/shapes/' + t.id));
  await api.deleteShape(s.id);
  assert.ok(!docs.has('data/users/u1/lib/shapes/' + s.id));
});
