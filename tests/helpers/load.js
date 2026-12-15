// Loads app modules from src/js into a sandbox with a stand-in DOM, so their functions can be
// tested in Node without a browser. The modules share one scope in the page (see src/modules.txt);
// here they are joined the same way, inside one block, and the names a test asks for are handed back.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', '..', 'src');
const ORDER = fs.readFileSync(path.join(SRC, 'modules.txt'), 'utf8')
  .split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'))
  .map(s => path.basename(s, '.js'));

// ---------- stand-in DOM ----------
// Just enough for the modules' top-level code (which wires up buttons) to run. Elements keep the
// properties that are set on them, so tests can set form values: dom.el('#thr').value = '0.5'.
function fakeCtx() {
  const ctx = {
    font: '10px sans-serif',
    // labels are measured with a fixed-width stand-in font: each character is 0.6 of the font size
    measureText(t) { const px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)[1]); return { width: String(t).length * px * 0.6 }; },
    getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
    createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
  };
  return new Proxy(ctx, { get: (t, k) => (k in t ? t[k] : () => {}) });
}
function fakeEl(tag = 'div') {
  const el = {
    tagName: tag.toUpperCase(), value: '', checked: false, hidden: false, textContent: '', innerHTML: '',
    style: {}, dataset: {}, children: [], selectedOptions: [], clientWidth: 600, clientHeight: 400,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute: () => null,
    append() {}, appendChild() {}, remove() {}, focus() {}, click() {}, scrollIntoView() {},
    querySelector: () => fakeEl(), querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }),
    getContext: () => fakeCtx(),
    toDataURL: () => 'data:image/png;base64,',
    toBlob: cb => cb(null),
  };
  return el;
}
function fakeDom() {
  const byId = new Map();
  const el = sel => { if (!byId.has(sel)) byId.set(sel, fakeEl()); return byId.get(sel); };
  const document = {
    querySelector: el, querySelectorAll: () => [], createElement: tag => fakeEl(tag),
    body: fakeEl('body'), documentElement: fakeEl('html'), addEventListener() {},
  };
  return { document, el };
}
function fakeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k), clear: () => m.clear(), get length() { return m.size; }, _map: m,
  };
}

/**
 * load({modules, names, window}) -> { api, dom, sandbox }
 *   modules: module names to include (default: all of them, in build order). They are always
 *            joined in build order, whatever order they are given in.
 *   names:   identifiers to return; read live, so `api.B` gives the current board.
 *   window:  extra globals, such as tbmDesktop or claude.
 * main.js (which starts the app) is left out unless asked for.
 */
function load({ modules, names = [], window: extra = {} } = {}) {
  const want = new Set(modules || ORDER.filter(m => m !== 'main'));
  const code = ORDER.filter(m => want.has(m))
    .map(m => fs.readFileSync(path.join(SRC, 'js', m + '.js'), 'utf8')).join('\n');
  const getters = names.map(n => `get ${JSON.stringify(n)}(){return ${n}},set ${JSON.stringify(n)}(v){${n}=v}`).join(',');
  const dom = fakeDom();
  const sandbox = {
    document: dom.document, localStorage: fakeStorage(), console,
    setTimeout, clearTimeout, setInterval, clearInterval, Promise,
    ResizeObserver: class { observe() {} disconnect() {} },
    ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
    TextEncoder, TextDecoder, Blob, URL: { createObjectURL: () => 'blob:', revokeObjectURL() {} },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    navigator: {}, devicePixelRatio: 1, location: { protocol: 'https:' },
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame: cb => setTimeout(cb, 0),
    earcut: () => [],
    ...extra,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // setters on const names throw at the time of setting, which is what a test would expect
  vm.runInContext(`{\n${code}\nthis.__api={${getters}};\n}`, sandbox, { filename: 'modules.js' });
  return { api: sandbox.__api, dom, sandbox };
}

module.exports = { load, ORDER, SRC };
