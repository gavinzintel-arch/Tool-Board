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
async function load(dir) {
  await ensure(dir);
  const shapes = (await readJsonDir(path.join(dir, 'shapes'))).sort((a, b) => (a.created || 0) - (b.created || 0));
  const boards = (await readJsonDir(path.join(dir, 'boards'))).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let prefs = {};
  try { prefs = JSON.parse(await fs.readFile(path.join(dir, 'prefs.json'), 'utf8')); } catch {}
  return { folder: dir, shapes, boards, prefs, portable: !!PORTABLE_DIR };
}
async function isEmptyLibrary(dir) {
  for (const d of ['shapes', 'boards']) {
    try { if ((await fs.readdir(path.join(dir, d))).some(n => n.endsWith('.json'))) return false; } catch {}
  }
  return true;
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
  await writeAtomic(path.join(folder, 'shapes', fileId(s.id) + '.json'), JSON.stringify(s, null, 1));
});
ipcMain.handle('lib:deleteShape', async (_e, id) => {
  const f = path.join(folder, 'shapes', fileId(id) + '.json');
  try {
    const s = JSON.parse(await fs.readFile(f, 'utf8'));
    if (s.photo) await fs.rm(inside(s.photo), { force: true });
  } catch {}
  await fs.rm(f, { force: true });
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
