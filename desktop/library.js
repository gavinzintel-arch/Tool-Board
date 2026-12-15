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
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function folderDir(name) {
  let d = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '').trim().replace(/[. ]+$/, '').slice(0, 60).trim();
  if (RESERVED.test(d)) d += '_';
  return d;
}
// Resolve a path inside the library folder, refusing anything that points outside it.
function inside(folder, rel) {
  const root = path.resolve(folder);
  const full = path.resolve(root, String(rel));
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path outside the library folder');
  return full;
}

// ---------- reading ----------
async function shapeDirs(dir) {
  const root = path.join(dir, 'shapes');
  let ents = [];
  try { ents = await fs.readdir(root, { withFileTypes: true }); } catch { return []; }
  return ents.filter(e => e.isDirectory()).map(e => e.name);
}
async function writeAtomic(file, data) {
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}
async function ensure(dir) {
  for (const d of SUBDIRS) await fs.mkdir(path.join(dir, d), { recursive: true });
}
async function readJsonDir(dir) {
  let names = [];
  try { names = await fs.readdir(dir); } catch { return []; }
  const out = [];
  for (const n of names) {
    if (!n.endsWith('.json')) continue;
    try { out.push(JSON.parse(await fs.readFile(path.join(dir, n), 'utf8'))); }
    catch (e) { console.warn('Skipping unreadable file', n, e.message); }
  }
  return out;
}
async function readShapes(dir) {
  // where the file sits decides its folder, so moving files between folders in Explorer works
  const shapes = (await readJsonDir(path.join(dir, 'shapes'))).map(s => ({ ...s, folder: '' }));
  const folders = []; // empty folders; the rest show up through their shapes
  for (const f of await shapeDirs(dir)) {
    const inF = await readJsonDir(path.join(dir, 'shapes', f));
    for (const s of inF) shapes.push({ ...s, folder: folderDir(s.folder) === f ? s.folder : f });
    if (!inF.length) folders.push(f);
  }
  return { shapes, folders };
}
// Everything the page needs at start (window.tbmDesktop.load()).
async function load(dir, portable = false) {
  await ensure(dir);
  const { shapes, folders } = await readShapes(dir);
  shapes.sort((a, b) => (a.created || 0) - (b.created || 0));
  const boards = (await readJsonDir(path.join(dir, 'boards'))).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let prefs = {};
  try { prefs = JSON.parse(await fs.readFile(path.join(dir, 'prefs.json'), 'utf8')); } catch {}
  return { folder: dir, shapes, folders, boards, prefs, portable: !!portable };
}
async function isEmptyLibrary(dir) {
  for (const d of ['shapes', 'boards']) {
    try { if ((await fs.readdir(path.join(dir, d), { recursive: true })).some(n => n.endsWith('.json'))) return false; } catch {}
  }
  return true;
}
// Every place a shape file with this id could be: shapes\ and each folder in it.
async function shapeFiles(folder, id) {
  const name = fileId(id) + '.json';
  return [path.join(folder, 'shapes', name), ...(await shapeDirs(folder)).map(f => path.join(folder, 'shapes', f, name))];
}

// ---------- writing ----------
async function saveShape(folder, s) {
  const sub = folderDir(s.folder);
  const dir = path.join(folder, 'shapes', sub);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, fileId(s.id) + '.json');
  await writeAtomic(target, JSON.stringify(s, null, 1));
  // the shape may have moved to another folder: remove the old copy
  for (const f of await shapeFiles(folder, s.id)) if (path.resolve(f) !== path.resolve(target)) await fs.rm(f, { force: true });
}
async function deleteShape(folder, id) {
  for (const f of await shapeFiles(folder, id)) {
    try {
      const s = JSON.parse(await fs.readFile(f, 'utf8'));
      if (s.photo) await fs.rm(inside(folder, s.photo), { force: true });
    } catch {}
    await fs.rm(f, { force: true });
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
  await fs.rm(path.join(folder, 'boards', fileId(id) + '.json'), { force: true });
}
async function savePrefs(folder, p) {
  await writeAtomic(path.join(folder, 'prefs.json'), JSON.stringify(p, null, 1));
}
// Saves a photo from a data: URL; returns its path relative to the library folder.
async function savePhoto(folder, id, name, dataUrl) {
  const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(dataUrl));
  if (!m) throw new Error('Not an image');
  const rel = `images/${safeName(name)}_${fileId(id)}.${m[1] === 'png' ? 'png' : 'jpg'}`;
  await fs.writeFile(inside(folder, rel), Buffer.from(m[2], 'base64'));
  return rel;
}
// Switching to another folder: an empty folder gets a copy of the current library;
// a folder that already has one is opened as is.
async function adoptFolder(from, next) {
  await ensure(next);
  if (await isEmptyLibrary(next)) {
    for (const d of ['shapes', 'boards', 'images']) {
      await fs.cp(path.join(from, d), path.join(next, d), { recursive: true, force: false, errorOnExist: false });
    }
    try { await fs.copyFile(path.join(from, 'prefs.json'), path.join(next, 'prefs.json')); } catch {}
  }
}

module.exports = {
  SUBDIRS, fileId, safeName, folderDir, inside,
  ensure, load, isEmptyLibrary,
  saveShape, deleteShape, makeFolder, removeFolder, saveBoard, deleteBoard, savePrefs, savePhoto, adoptFolder,
};
