'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { load } = require('../helpers/load');
const { board } = require('../helpers/fixtures');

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
  api.B = board({ name: '***' });
  assert.equal(api.fname(), 'board');
});
