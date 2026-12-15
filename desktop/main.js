// Tool board maker – Windows desktop app (Electron).
// The app itself is the same page as the web version (copied into ./web from ../app).
// This process keeps the shape library, boards, settings and tool photos as plain files in a folder
// (see library.js for the files) and connects them to the page through preload.js.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL } = require('url');
const lib = require('./library');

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
let folder = null;
let win = null;

async function readConfig() {
  try { return JSON.parse(await fs.readFile(CONFIG(), 'utf8')); } catch { return {}; }
}
async function writeConfig(patch) {
  const c = { ...(await readConfig()), ...patch };
  await fs.mkdir(path.dirname(CONFIG()), { recursive: true });
  await fs.writeFile(CONFIG(), JSON.stringify(c, null, 2));
}

// ---------- IPC ----------
ipcMain.handle('lib:load', async () => {
  const cfg = await readConfig();
  folder = loadFolder(cfg.folder) || defaultFolder();
  try { return await lib.load(folder, PORTABLE_DIR); }
  catch (e) {
    // the saved folder is gone (e.g. an unplugged drive): fall back to the default
    folder = defaultFolder();
    return await lib.load(folder, PORTABLE_DIR);
  }
});

ipcMain.handle('lib:saveShape', (_e, s) => lib.saveShape(folder, s));
ipcMain.handle('lib:deleteShape', (_e, id) => lib.deleteShape(folder, id));
ipcMain.handle('lib:makeFolder', (_e, name) => lib.makeFolder(folder, name));
ipcMain.handle('lib:removeFolder', (_e, name) => lib.removeFolder(folder, name));
ipcMain.handle('lib:saveBoard', (_e, b) => lib.saveBoard(folder, b));
ipcMain.handle('lib:deleteBoard', (_e, id) => lib.deleteBoard(folder, id));
ipcMain.handle('lib:savePrefs', (_e, p) => lib.savePrefs(folder, p));
ipcMain.handle('lib:savePhoto', (_e, id, name, dataUrl) => lib.savePhoto(folder, id, name, dataUrl));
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
  await lib.adoptFolder(folder, next);
  folder = next;
  await writeConfig({ folder: storeFolder(folder) });
  return await lib.load(folder, PORTABLE_DIR);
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
        return net.fetch(pathToFileURL(lib.inside(folder, rel)).toString());
      } catch { return new Response('Not found', { status: 404 }); }
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
