// Tool board maker – Windows desktop app (Electron).
// The app itself is the same page as the web version (copied into ./web from ../app).
// This process keeps the shape library, boards, settings and tool photos as plain files in a folder.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  { scheme: 'tbmlib', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Portable mode: the portable .exe (electron-builder sets PORTABLE_EXECUTABLE_DIR) keeps everything
// next to itself, so it can run from a USB stick without writing to the PC. Setting
// TBM_PORTABLE_DIR does the same for testing or for the unpacked app.
const PORTABLE_DIR = process.env.PORTABLE_EXECUTABLE_DIR || process.env.TBM_PORTABLE_DIR || null;
if (PORTABLE_DIR) {
  // Electron's own data (window state, caches, browser storage) goes beside the exe too.
  app.setPath('userData', path.join(PORTABLE_DIR, 'Tool Board Maker Data', 'app'));
}
const defaultFolder = () => PORTABLE_DIR
  ? path.join(PORTABLE_DIR, 'Tool Board Maker Data', 'Library')
  : path.join(app.getPath('documents'), 'Tool Board Maker');
const CONFIG = () => PORTABLE_DIR
  ? path.join(PORTABLE_DIR, 'Tool Board Maker Data', 'config.json')
  : path.join(app.getPath('userData'), 'config.json');
// In portable mode a folder beside the exe is saved as a relative path, so it still works
// when the USB stick gets a different drive letter.
function storeFolder(f) {
  if (!PORTABLE_DIR) return f;
  const rel = path.relative(PORTABLE_DIR, f);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? { rel } : f;
}
function loadFolder(v) {
  if (v && typeof v === 'object' && v.rel != null) return PORTABLE_DIR ? path.join(PORTABLE_DIR, v.rel) : null;
  return typeof v === 'string' ? v : null;
}
const SUBDIRS = ['shapes', 'boards', 'images', 'exports'];
let folder = null;
let win = null;

// ---------- helpers ----------
const fileId = id => String(id).replace(/[^A-Za-z0-9_-]/g, c => '~' + c.charCodeAt(0).toString(16));
const safeName = s => String(s || 'tool').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'tool';
// A tool folder (group) is a subfolder of shapes\. '' means no folder (shapes\ itself).
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function folderDir(name) {
  let d = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '').trim().replace(/[. ]+$/, '').slice(0, 60).trim();
  if (RESERVED.test(d)) d += '_';
  return d;
}
async function shapeDirs(dir) {
  const root = path.join(dir, 'shapes');
  let ents = [];
  try { ents = await fs.readdir(root, { withFileTypes: true }); } catch { return []; }
  return ents.filter(e => e.isDirectory()).map(e => e.name);
}

async function readConfig() {
  try { return JSON.parse(await fs.readFile(CONFIG(), 'utf8')); } catch { return {}; }
}
async function writeConfig(patch) {
  const c = { ...(await readConfig()), ...patch };
  await fs.mkdir(path.dirname(CONFIG()), { recursive: true });
  await fs.writeFile(CONFIG(), JSON.stringify(c, null, 2));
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
async function load(dir) {
  await ensure(dir);
  const { shapes, folders } = await readShapes(dir);
  shapes.sort((a, b) => (a.created || 0) - (b.created || 0));
  const boards = (await readJsonDir(path.join(dir, 'boards'))).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let prefs = {};
  try { prefs = JSON.parse(await fs.readFile(path.join(dir, 'prefs.json'), 'utf8')); } catch {}
  return { folder: dir, shapes, folders, boards, prefs, portable: !!PORTABLE_DIR };
}
async function isEmptyLibrary(dir) {
  for (const d of ['shapes', 'boards']) {
    try { if ((await fs.readdir(path.join(dir, d), { recursive: true })).some(n => n.endsWith('.json'))) return false; } catch {}
  }
  return true;
}
// Every place a shape file with this id could be: shapes\ and each folder in it.
async function shapeFiles(id) {
  const name = fileId(id) + '.json';
  return [path.join(folder, 'shapes', name), ...(await shapeDirs(folder)).map(f => path.join(folder, 'shapes', f, name))];
}
// Resolve a path inside the library folder, refusing anything that points outside it.
function inside(rel) {
  const root = path.resolve(folder);
  const full = path.resolve(root, String(rel));
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path outside the library folder');
  return full;
}

// ---------- IPC ----------
ipcMain.handle('lib:load', async () => {
  const cfg = await readConfig();
  folder = loadFolder(cfg.folder) || defaultFolder();
  try { return await load(folder); }
  catch (e) {
    // the saved folder is gone (e.g. an unplugged drive): fall back to the default
    folder = defaultFolder();
    return await load(folder);
  }
});

ipcMain.handle('lib:saveShape', async (_e, s) => {
  const sub = folderDir(s.folder);
  const dir = path.join(folder, 'shapes', sub);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, fileId(s.id) + '.json');
  await writeAtomic(target, JSON.stringify(s, null, 1));
  // the shape may have moved to another folder: remove the old copy
  for (const f of await shapeFiles(s.id)) if (path.resolve(f) !== path.resolve(target)) await fs.rm(f, { force: true });
});
ipcMain.handle('lib:deleteShape', async (_e, id) => {
  for (const f of await shapeFiles(id)) {
    try {
      const s = JSON.parse(await fs.readFile(f, 'utf8'));
      if (s.photo) await fs.rm(inside(s.photo), { force: true });
    } catch {}
    await fs.rm(f, { force: true });
  }
});
ipcMain.handle('lib:makeFolder', async (_e, name) => {
  const sub = folderDir(name);
  if (sub) await fs.mkdir(path.join(folder, 'shapes', sub), { recursive: true });
});
ipcMain.handle('lib:removeFolder', async (_e, name) => {
  const sub = folderDir(name);
  if (!sub) return;
  try { await fs.rmdir(path.join(folder, 'shapes', sub)); } catch {} // only if empty
});
ipcMain.handle('lib:saveBoard', async (_e, b) => {
  await writeAtomic(path.join(folder, 'boards', fileId(b.id) + '.json'), JSON.stringify(b, null, 1));
});
ipcMain.handle('lib:deleteBoard', async (_e, id) => {
  await fs.rm(path.join(folder, 'boards', fileId(id) + '.json'), { force: true });
});
ipcMain.handle('lib:savePrefs', async (_e, p) => {
  await writeAtomic(path.join(folder, 'prefs.json'), JSON.stringify(p, null, 1));
});
ipcMain.handle('lib:savePhoto', async (_e, id, name, dataUrl) => {
  const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(dataUrl));
  if (!m) throw new Error('Not an image');
  const rel = `images/${safeName(name)}_${fileId(id)}.${m[1] === 'png' ? 'png' : 'jpg'}`;
  await fs.writeFile(inside(rel), Buffer.from(m[2], 'base64'));
  return rel;
});
ipcMain.handle('lib:openFolder', async () => { await shell.openPath(folder); });
ipcMain.handle('lib:chooseFolder', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose a folder for the tool library',
    defaultPath: folder,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const next = r.filePaths[0];
  if (path.resolve(next) === path.resolve(folder)) return null;
  await ensure(next);
  // An empty folder gets a copy of the current library; a folder that already has one is opened as is.
  if (await isEmptyLibrary(next)) {
    for (const d of ['shapes', 'boards', 'images']) {
      await fs.cp(path.join(folder, d), path.join(next, d), { recursive: true, force: false, errorOnExist: false });
    }
    try { await fs.copyFile(path.join(folder, 'prefs.json'), path.join(next, 'prefs.json')); } catch {}
  }
  folder = next;
  await writeConfig({ folder: storeFolder(folder) });
  return await load(folder);
});
ipcMain.handle('file:save', async (_e, name, data) => {
  const cfg = await readConfig();
  const dir = loadFolder(cfg.exportDir) || path.join(folder, 'exports');
  const ext = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(dir, name),
    filters: ext ? [{ name: ext.toUpperCase() + ' file', extensions: [ext] }, { name: 'All files', extensions: ['*'] }] : [],
  });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, typeof data === 'string' ? data : Buffer.from(data));
  await writeConfig({ exportDir: storeFolder(path.dirname(r.filePath)) });
  return r.filePath;
});

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0b0b0b',
    title: 'Tool board maker',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // Links to the web open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
  win.loadFile(path.join(__dirname, 'web', 'index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    // tbmlib://lib/images/x.jpg serves photos from the library folder
    protocol.handle('tbmlib', req => {
      try {
        const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
        return net.fetch(pathToFileURL(inside(rel)).toString());
      } catch { return new Response('Not found', { status: 404 }); }
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
