'use strict';
// Puts each version's notes from CHANGELOG.md at the top of its GitHub release, under "What's new".
// Usage: node .github/scripts/release-notes.js [version]   (no version: every release that has notes)
// Needs GITHUB_TOKEN and GITHUB_REPOSITORY. Running it again replaces the notes it added before.
const fs = require('fs');
const path = require('path');

const START = '<!-- release-notes -->', END = '<!-- /release-notes -->';

function notesByVersion(text) {
  const out = {};
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^## (\S+)\s*$/.exec(line);
    if (m) { cur = m[1]; out[cur] = []; continue; }
    if (cur) out[cur].push(line);
  }
  for (const v in out) out[v] = out[v].join('\n').trim();
  return out;
}

function withNotes(body, notes) {
  const rest = (body || '').replace(new RegExp(`${START}[\\s\\S]*?${END}\\s*`), '').trim();
  return `${START}\n## What's new\n\n${notes}\n${END}\n\n${rest}\n`;
}

async function gh(method, url, data) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${url}`, {
    method, body: data && JSON.stringify(data),
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function main() {
  const notes = notesByVersion(fs.readFileSync(path.join(__dirname, '..', '..', 'CHANGELOG.md'), 'utf8'));
  const only = process.argv[2];
  if (only && !notes[only]) throw new Error(`CHANGELOG.md has no section for ${only}`);
  const releases = [];
  for (let page = 1; ; page++) {
    const batch = await gh('GET', `/releases?per_page=100&page=${page}`);
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  for (const r of releases) {
    const v = r.tag_name.replace(/^v/, '');
    if ((only && v !== only) || !notes[v]) continue;
    const body = withNotes(r.body, notes[v]);
    if (body === r.body) continue;
    await gh('PATCH', `/releases/${r.id}`, { body });
    console.log(`Notes added to ${r.tag_name}`);
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { notesByVersion, withNotes };
