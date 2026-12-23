// The library folder: shapes, boards, settings and tool photos kept as plain files.
// Used by main.js for the desktop app. Plain Node (no Electron), so it can be tested on its own.
//
//   <folder>/shapes/<id>.json           a tool outline that is not in a folder
//   <folder>/shapes/<Folder>/<id>.json  a tool outline in a tool folder (group)
//   <folder>/boards/<id>.json           a board
//   <folder>/images/<name>_<id>.jpg     a tool photo
//   <folder>/exports/                   default place for saved STL, SVG and DXF files
//   <folder>/prefs.json                 settings
const path = require('path');
const fs = require('fs/promises');

const SUBDIRS = ['shapes', 'boards', 'images', 'exports'];

// ---------- names ----------
const fileId = id => String(id).replace(/[^A-Za-z0-9_-]/g, c => '~' + c.charCodeAt(0).toString(16));
const safeName = s => String(s || 'tool').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'tool';
// A tool folder (group) is a subfolder of shapes\. '' means no folder (shapes\ itself).
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i; // CON.old is reserved too
function folderDir(name) {
  let d = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '').trim().slice(0, 60).replace(/[. ]+$/, '');
  if (!d && String(name || '').trim()) return '_'; // a name with no usable characters is still a folder
  return d.replace(RESERVED, '$1_');
}
// Resolve a path inside the library folder, refusing anything that points outside it.
function inside(folder, rel) {
  const root = path.resolve(folder);
  const full = path.resolve(root, String(rel));
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path outside the library folder');
  return full;
}
// A shape's photo path, which must be a file in images/.
function photoFile(folder, rel) {
  const full = inside(folder, rel);
  if (path.dirname(full) !== path.resolve(folder, 'images')) throw new Error('Not a photo in the library');
  return full;
}

// ---------- reading ----------
async function shapeDirs(dir) {
  const root = path.join(dir, 'shapes');
  let ents = [];
  try { ents = await fs.readdir(root, { withFileTypes: true }); } catch { return []; }
  return ents.filter(e => e.isDirectory()).map(e => e.name);
}
// Writes beside the file and then swaps it in, so a crash or a pulled USB stick leaves the old file
// or the new one, never half of one. Calls for the same file must not overlap (main.js queues them).
async function writeAtomic(file, data) {
  const tmp = file + '.tmp';
  try {
    const fh = await fs.open(tmp, 'w');
    try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
    for (let wait = 50; ; wait *= 2) {
      try { await fs.rename(tmp, file); return; }
      // Windows: a virus scanner or OneDrive can hold the old file open for a moment
      catch (e) { if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || wait > 800) throw e; }
      await new Promise(r => setTimeout(r, wait));
    }
  } catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); throw e; }
}
async function ensure(dir) {
  for (const d of SUBDIRS) await fs.mkdir(path.join(dir, d), { recursive: true });
}
const parse = text => JSON.parse(text.replace(/^\uFEFF/, ''));
const isShape = s => !!s && s.id != null && Array.isArray(s.pts);
const isBoard = b => !!b && b.id != null && Array.isArray(b.items);
// The readable files in a folder as [{ file, data }]; the others are added to problems.
async function readJsonDir(dir, ok, problems) {
  const out = [];
  for (const n of await fs.readdir(dir)) {
    if (!n.endsWith('.json')) continue;
    const file = path.join(dir, n);
    try {
      const data = parse(await fs.readFile(file, 'utf8'));
      if (!ok(data)) throw new Error('not a saved shape or board');
      out.push({ file, data });
    } catch (e) { console.warn('Skipping unreadable file', n, e.message); problems.push({ file, error: e.message }); }
  }
  return out;
}
// One entry per id. Extra files appear when a move was cut short, or from OneDrive conflict copies
// and copies made in Explorer: the newest is used, and the others stay on disk until it is saved or deleted.
async function newestById(ents) {
  const by = new Map(), time = f => fs.stat(f).then(s => s.mtimeMs, () => 0);
  for (const e of ents) {
    const id = String(e.data.id), had = by.get(id);
    if (had) {
      const [a, b] = [await time(had.file), await time(e.file)];
      if (b < a || (b === a && path.basename(e.file) !== fileId(id) + '.json')) continue;
    }
    by.set(id, e);
  }
  return [...by.values()];
}
async function readShapes(dir, problems) {
  // where the file sits decides its folder, so moving files between folders in Explorer works
  const at = f => e => ({ file: e.file, data: { ...e.data, folder: f && folderDir(e.data.folder) === f ? e.data.folder : f } });
  const all = (await readJsonDir(path.join(dir, 'shapes'), isShape, problems)).map(at(''));
  const folders = []; // empty folders; the rest show up through their shapes
  for (const f of await shapeDirs(dir)) {
    const inF = await readJsonDir(path.join(dir, 'shapes', f), isShape, problems);
    all.push(...inF.map(at(f)));
    if (!inF.length) folders.push(f);
  }
  return { shapes: (await newestById(all)).map(e => e.data), folders };
}
async function readPrefs(dir, problems) {
  const file = path.join(dir, 'prefs.json');
  let text;
  try { text = await fs.readFile(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
  try {
    const p = parse(text);
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('not a settings file');
    return p;
  } catch (e) {
    // keep a copy: the next change of a setting writes a new prefs.json
    await fs.copyFile(file, path.join(dir, 'prefs.unreadable.json')).catch(() => {});
    problems.push({ file, error: e.message });
    return {};
  }
}
// Everything the page needs at start (window.tbmDesktop.load()). problems lists files that were skipped.
async function load(dir, portable = false) {
  await ensure(dir);
  const problems = [];
  const { shapes, folders } = await readShapes(dir, problems);
  shapes.sort((a, b) => (a.created || 0) - (b.created || 0));
  const boards = (await newestById(await readJsonDir(path.join(dir, 'boards'), isBoard, problems))).map(e => e.data)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const prefs = await readPrefs(dir, problems);
  return { folder: dir, shapes, folders, boards, prefs, portable: !!portable, ...(problems.length ? { problems } : {}) };
}
async function isEmptyLibrary(dir) {
  for (const d of ['shapes', 'boards']) {
    try { if ((await fs.readdir(path.join(dir, d), { recursive: true })).some(n => n.endsWith('.json'))) return false; }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return true;
}
// Every file that holds this id, whatever it is called.
async function filesWithId(dirs, id, ok) {
  const out = [];
  for (const d of dirs) out.push(...(await readJsonDir(d, ok, [])).filter(e => String(e.data.id) === String(id)));
  return out;
}

// ---------- writing ----------
async function saveShape(folder, s) {
  const root = path.join(folder, 'shapes'), name = fileId(s.id) + '.json';
  let sub = folderDir(s.folder);
  await fs.mkdir(path.join(root, sub), { recursive: true });
  let dirs = await shapeDirs(folder);
  if (sub && !dirs.includes(sub)) {
    // Windows ignores case, so Bench may be the existing folder bench: respell that one
    const real = dirs.find(d => d.toLowerCase() === sub.toLowerCase());
    if (real) {
      try { await fs.rename(path.join(root, real), path.join(root, sub)); dirs = dirs.map(d => d === real ? sub : d); }
      catch { sub = real; } // in use, e.g. open in Explorer
    }
  }
  await writeAtomic(path.join(root, sub, name), JSON.stringify(s, null, 1));
  // the shape may have moved to another folder: remove the old copy (never the file just written)
  if (!sub || dirs.includes(sub)) for (const d of ['', ...dirs]) if (d !== sub) await fs.rm(path.join(root, d, name), { force: true });
}
async function deleteShape(folder, id) {
  const root = path.join(folder, 'shapes');
  for (const { file, data } of await filesWithId([root, ...(await shapeDirs(folder)).map(d => path.join(root, d))], id, isShape)) {
    await fs.rm(file, { force: true });
    if (data.photo) try { await fs.rm(photoFile(folder, data.photo), { force: true }); } catch {}
  }
}
async function makeFolder(folder, name) {
  const sub = folderDir(name);
  if (sub) await fs.mkdir(path.join(folder, 'shapes', sub), { recursive: true });
}
async function removeFolder(folder, name) {
  const sub = folderDir(name);
  if (!sub) return;
  try { await fs.rmdir(path.join(folder, 'shapes', sub)); } catch {} // only if empty
}
async function saveBoard(folder, b) {
  await writeAtomic(path.join(folder, 'boards', fileId(b.id) + '.json'), JSON.stringify(b, null, 1));
}
async function deleteBoard(folder, id) {
  for (const { file } of await filesWithId([path.join(folder, 'boards')], id, isBoard)) await fs.rm(file, { force: true });
}
async function savePrefs(folder, p) {
  await writeAtomic(path.join(folder, 'prefs.json'), JSON.stringify(p, null, 1));
}
// Saves a photo from a data: URL; returns its path relative to the library folder.
async function savePhoto(folder, id, name, dataUrl) {
  const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(dataUrl));
  if (!m) throw new Error('Not an image');
  const rel = `images/${safeName(name)}_${fileId(id)}.${m[1] === 'png' ? 'png' : 'jpg'}`;
  await writeAtomic(photoFile(folder, rel), Buffer.from(m[2], 'base64'));
  return rel;
}
// Switching to another folder: an empty folder gets a copy of the current library;
// a folder that already has one is opened as is.
async function adoptFolder(from, next) {
  const rel = path.relative(from, next);
  if (rel && !path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..') throw new Error('Choose a folder that is not inside the current library folder.');
  await ensure(next);
  // the mark stays behind when copying stops part way (disk full, stick pulled), so the next try
  // copies again instead of opening half a library
  const mark = path.join(next, '.copying');
  const half = await fs.stat(mark).then(() => true, () => false);
  if (half || await isEmptyLibrary(next)) {
    await fs.writeFile(mark, '');
    for (const d of ['shapes', 'boards', 'images']) {
      await fs.cp(path.join(from, d), path.join(next, d), { recursive: true, force: half, errorOnExist: false });
    }
    try { await fs.copyFile(path.join(from, 'prefs.json'), path.join(next, 'prefs.json')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    await fs.rm(mark, { force: true });
  }
}

module.exports = {
  SUBDIRS, fileId, safeName, folderDir, inside, photoFile, writeAtomic,
  ensure, load, isEmptyLibrary,
  saveShape, deleteShape, makeFolder, removeFolder, saveBoard, deleteBoard, savePrefs, savePhoto, adoptFolder,
};
