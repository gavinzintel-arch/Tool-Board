'use strict';
// desktop/main.js with a stand-in for Electron: checks that each window.tbmDesktop call
// (preload.js) reaches a handler and that the handlers use the library folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

function startMain(env, dialog = {}) {
  const handlers = new Map(), exposed = {};
  const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-docs-'));
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-ud-'));
  const electron = {
    app: {
      getPath: k => (k === 'documents' ? docs : userData), setPath() {}, requestSingleInstanceLock: () => true,
      on() {}, quit() {}, whenReady: () => new Promise(() => {}),
    },
    ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
    ipcRenderer: { invoke: (ch, ...a) => handlers.get(ch)({}, ...a) },
    contextBridge: { exposeInMainWorld: (k, v) => { exposed[k] = v; } },
    dialog, shell: { openPath: async () => '' }, net: {}, BrowserWindow: class {},
    protocol: { registerSchemesAsPrivileged() {}, handle() {} },
  };
  const orig = Module._load;
  const before = Object.keys(env).map(k => [k, process.env[k]]);
  Object.assign(process.env, env);
  Module._load = function (req, ...rest) { return req === 'electron' ? electron : orig.call(this, req, ...rest); };
  try {
    for (const f of ['main', 'preload', 'library']) delete require.cache[require.resolve('../../desktop/' + f)];
    require('../../desktop/main');
    require('../../desktop/preload');
  } finally {
    Module._load = orig;
    for (const [k, v] of before) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
  return { handlers, api: exposed.tbmDesktop, docs, userData };
}

test('every preload call has a handler in main.js', () => {
  const { handlers, api } = startMain({});
  const src = fs.readFileSync(path.join(__dirname, '../../desktop/preload.js'), 'utf8');
  for (const [, ch] of src.matchAll(/invoke\('([^']+)'/g)) assert.ok(handlers.has(ch), ch);
  assert.equal(typeof api.load, 'function');
  assert.equal(api.photoURL('images/a b.jpg'), 'tbmlib://lib/images/a%20b.jpg');
});

test('the installed app keeps the library in Documents\\Tool Board Maker', async () => {
  const { api, docs } = startMain({});
  const d = await api.load();
  assert.equal(d.folder, path.join(docs, 'Tool Board Maker'));
  assert.equal(d.portable, false);
  await api.saveShape({ id: 's1', name: 'T', folder: 'F', pts: [] });
  await api.saveBoard({ id: 'b1', items: [] });
  await api.savePrefs({ clr: 1 });
  const again = await api.load();
  assert.deepEqual(again.shapes.map(s => s.id), ['s1']);
  assert.deepEqual(again.boards.map(b => b.id), ['b1']);
  assert.deepEqual(again.prefs, { clr: 1 });
});

test('the portable app keeps everything beside the exe', async () => {
  const stick = fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-stick-'));
  const { api } = startMain({ TBM_PORTABLE_DIR: stick });
  const d = await api.load();
  assert.equal(d.folder, path.join(stick, 'Tool Board Maker Data', 'Library'));
  assert.equal(d.portable, true);
});

test('overlapping saves are written one after the other', async () => {
  const { api } = startMain({});
  await api.load();
  await Promise.all([1, 2, 3].map(n => api.saveBoard({ id: 'b1', n, items: [] })));
  await Promise.all(['A', 'B'].map(folder => api.saveShape({ id: 's1', folder, pts: [] })));
  const d = await api.load();
  assert.equal(d.boards[0].n, 3);
  assert.deepEqual(d.shapes.map(s => s.folder), ['B']);
});

test('a missing library folder asks, and is not replaced by an empty one', async () => {
  const asked = [], stick = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tbm-usb-')), 'Library');
  let plugIn = false;
  const { api, docs, userData } = startMain({}, { showMessageBox: async (_w, o) => {
    asked.push(o.detail);
    if (!plugIn) return { response: 1 };
    fs.mkdirSync(path.join(stick, 'boards'), { recursive: true });
    fs.writeFileSync(path.join(stick, 'boards', 'b9.json'), '{"id":"b9","items":[]}');
    return { response: 0 };
  } });
  fs.writeFileSync(path.join(userData, 'config.json'), JSON.stringify({ folder: stick }));
  assert.equal((await api.load()).folder, path.join(docs, 'Tool Board Maker'));
  assert.ok(asked[0].includes(stick));
  assert.ok(!fs.existsSync(stick));
  plugIn = true;
  const d = await api.load();
  assert.equal(d.folder, stick);
  assert.deepEqual(d.boards.map(b => b.id), ['b9']);
});

test('files that could not be read are reported', async () => {
  const shown = [], { api, docs } = startMain({}, { showMessageBox: async (_w, o) => { shown.push(o.detail); return { response: 0 }; } });
  await api.load();
  assert.equal(shown.length, 0);
  fs.writeFileSync(path.join(docs, 'Tool Board Maker', 'shapes', 'x.json'), '');
  const warn = console.warn; console.warn = () => {};
  try { await api.load(); } finally { console.warn = warn; }
  assert.ok(shown[0].includes('x.json'));
});

test('only the app page may call the library', () => {
  const { handlers } = startMain({});
  const from = url => () => handlers.get('lib:savePrefs')({ senderFrame: { url } }, {});
  const page = require('url').pathToFileURL(path.join(__dirname, '../../desktop/web/index.html')).toString();
  assert.throws(from('https://example.com/'), /Not allowed/);
  assert.throws(from(page.replace('index', 'other')), /Not allowed/);
  assert.doesNotThrow(() => from(page + '#x')().catch(() => {}));
});
