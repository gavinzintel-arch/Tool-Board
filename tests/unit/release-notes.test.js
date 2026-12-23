'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { notesByVersion, withNotes } = require('../../.github/scripts/release-notes');

const ROOT = path.join(__dirname, '..', '..');
const notes = notesByVersion(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'));

test('CHANGELOG.md has notes for the version being released', () => {
  const v = require(path.join(ROOT, 'desktop', 'package.json')).version;
  assert.ok(notes[v] && notes[v].startsWith('- '), `add a "## ${v}" section to CHANGELOG.md`);
});

test('release notes go on top and replace the ones added before', () => {
  const once = withNotes('Downloads text', '- one');
  assert.match(once, /^<!-- release-notes -->\n## What's new\n\n- one\n<!-- \/release-notes -->\n\nDownloads text\n$/);
  const twice = withNotes(once, '- two');
  assert.ok(twice.includes('- two') && !twice.includes('- one') && twice.endsWith('Downloads text\n'));
});

test('a changelog with Windows line endings gives the same notes', () => {
  assert.deepEqual(notesByVersion('## 1.0\r\n\r\n- a\r\n- b\r\n'), { '1.0': '- a\n- b' });
});
