'use strict';
// desktop/main.js with a stand-in for Electron: checks that each window.tbmDesktop call
// (preload.js) reaches a handler and that the handlers use the library folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

function startMain(env) {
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
    dialog: {}, shell: { openPath: async () => '' }, net: {}, BrowserWindow: class {},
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
  return { handlers, api: exposed.tbmDesktop, docs };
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
