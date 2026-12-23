'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { load } = require('../helpers/load');
const { board, rectShape } = require('../helpers/fixtures');
const { solid } = require('../helpers/solid');

const { api } = load({ names: ['B', 'zipStore', 'stlBinary', 'fname'] });

test('stlBinary writes a header, the triangle count, normals and vertices', () => {
  const tris = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 5], [0, 10, 5], [10, 0, 5]];
  const buf = Buffer.from(api.stlBinary(tris));
  assert.equal(buf.length, 84 + 2 * 50);
  assert.equal(buf.toString('latin1', 0, 20), 'Tool board maker STL');
  assert.equal(buf.readUInt32LE(80), 2);
  // first triangle faces up (+z), second down (-z)
  assert.equal(buf.readFloatLE(84 + 8), 1);
  assert.equal(buf.readFloatLE(134 + 8), -1);
  assert.equal(buf.readFloatLE(84 + 12 + 12), 10);
});

test('zipStore makes a valid uncompressed zip', async () => {
  const files = [{ name: 'a.stl', data: new Uint8Array([1, 2, 3]) }, { name: 'b.stl', data: new TextEncoder().encode('hello') }];
  const zip = Buffer.from(await api.zipStore(files).arrayBuffer());
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(14), zlib.crc32(Buffer.from([1, 2, 3])));
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 2);
  const cdOff = zip.readUInt32LE(end + 16);
  assert.equal(zip.readUInt32LE(cdOff), 0x02014b50);
  // second entry's data
  const off2 = 30 + 5 + 3;
  assert.equal(zip.toString('latin1', off2 + 30, off2 + 35), 'b.stl');
  assert.equal(zip.toString('latin1', off2 + 35, off2 + 40), 'hello');
});

test('fname makes a safe file name from the board name', () => {
  api.B = board({ name: 'Cell 12: wrenches/sockets' });
  assert.equal(api.fname(), 'Cell-12-wrenchessockets');
  api.B = board({ name: 'Clés à molette' });
  assert.equal(api.fname(), 'Cles-a-molette');
  api.B = board({ name: 'x'.repeat(300) });
  assert.ok(api.fname().length <= 80);
  api.B = board({ name: '***' });
  assert.equal(api.fname(), 'board');
});

function exporter(b = {}, extra = {}) {
  const r = solid(load, ['S', 'B', 'saveFile', 'showTab']), saved = [], s = rectShape(40, 20);
  Object.assign(r.sandbox, extra);
  r.api.S.shapes.push(s);
  r.api.B = board({ w: 100, h: 60, items: [{ id: 'a', sid: s.id, x: 30, y: 20, rot: 0, clr: 1, depth: 10 }], ...b });
  r.api.saveFile = async (name, data) => { saved.push({ name, data }); return true; };
  return { ...r, saved };
}
const bounds = pts => ['0', '1'].flatMap(k => [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))]);
const nearAll = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.1);

test('SVG pockets sit exactly around the tools, at 1:1', () => {
  const { dom, saved, api } = exporter();
  api.B.items.push({ id: 'gone', sid: 'deleted', x: 5, y: 5, rot: 0, clr: 1, depth: 5 });
  dom.el('#exsvg').onclick();
  const svg = saved[0].data;
  assert.match(svg, /width="100mm" height="60mm" viewBox="0 0 100 60"/);
  const g = id => [...svg.split(`id="${id}"`)[1].split('</g>')[0].matchAll(/d="([^"]*)"/g)].map(m => bounds([...m[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(q => [+q[1], +q[2]])));
  assert.deepEqual(g('tools'), [[10, 50, 10, 30]], 'a tool missing from the library adds no empty path');
  assert.equal(g('pockets').length, 1);
  assert.ok(nearAll(g('pockets')[0], [9, 51, 9, 31]), String(g('pockets')[0]));
});

test('DXF has R12 polylines, y up, that strict readers accept', async () => {
  const { dom, sandbox } = exporter();
  let text = ''; sandbox.navigator.clipboard = { writeText: async t => { text = t; } };
  await dom.el('#cpdxf').onclick();
  assert.ok(!text.includes('LWPOLYLINE'));
  const L = text.split('\n'); assert.equal(L.length % 2, 0);
  const polys = []; for (let i = 0; i < L.length; i += 2) {
    if (L[i] === '0' && L[i + 1] === 'POLYLINE') polys.push({ layer: L[i + 3], pts: [] });
    if (L[i] === '0' && L[i + 1] === 'VERTEX') polys.at(-1).pts.push([+L[i + 5], +L[i + 7]]);
  }
  assert.deepEqual(polys.map(p => p.layer), ['BOARD', 'POCKETS']);
  assert.deepEqual(bounds(polys[0].pts), [0, 100, 0, 60]);
  assert.ok(nearAll(bounds(polys[1].pts), [9, 51, 29, 51]), String(bounds(polys[1].pts)));
  assert.equal(text.split('SEQEND').length - 1, 2);
});

test('the STL is still saved when the 3D preview cannot start, and missing tools are named', async () => {
  const { dom, saved, api } = exporter({}, { THREE: { WebGLRenderer: function () { throw new Error('Error creating WebGL context.'); } } });
  api.B.items.push({ id: 'gone', sid: 'deleted', x: 5, y: 5, rot: 0, clr: 1, depth: 5 });
  await dom.el('#exstl').onclick();
  assert.equal(saved.length, 1); assert.equal(saved[0].name, 'Test-board.stl');
  assert.match(dom.el('#view3d').textContent, /WebGL/);
  assert.match(dom.el('#exinfo').textContent, /1 tool is no longer in the library/);
});

test('a bed too small for the joints does not leave "Building…" behind', async () => {
  const { dom, saved, api } = exporter({ w: 500 });
  api.S.prefs.bed = { w: 25, h: 25 };
  await dom.el('#exstl').onclick();
  assert.equal(saved.length, 0); assert.equal(dom.el('#exinfo').textContent, '');
});
