// Tool board maker – Windows desktop app (Electron).
// The app itself is the same page as the web version (copied into ./web from ../app).
// This process keeps the shape library, boards, settings and tool photos as plain files in a folder
// (see library.js for the files) and connects them to the page through preload.js.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, session } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL, fileURLToPath } = require('url');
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
  await lib.writeAtomic(CONFIG(), JSON.stringify(c, null, 2));
}

// Library calls run one at a time, in order, so two saves of the same shape or board can't trip
// over each other, and the window can wait for the last one before it closes.
let queue = Promise.resolve(), closing = false;
function queued(fn) {
  const p = queue.then(fn);
  queue = p.catch(e => { if (closing) dialog.showErrorBox('Not saved', 'The last change could not be saved to the library folder: ' + e.message); });
  return p;
}

// ---------- IPC ----------
const PAGE = path.join(__dirname, 'web', 'index.html');
function isPage(url) {
  // compared as paths: Chromium and Node don't escape the same characters in a file: address
  try { return path.relative(PAGE, fileURLToPath(url)) === ''; } catch { return false; }
}
// Only the app's own page may use the library.
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (e.senderFrame && !isPage(e.senderFrame.url)) throw new Error('Not allowed');
    return fn(...args);
  });
}
// Says which files were skipped, so a damaged tool or board doesn't just go missing.
function report(d) {
  if (d.problems) dialog.showMessageBox(win, {
    type: 'warning', title: 'Tool board maker', message: 'Some files in the library could not be read and were skipped.',
    detail: d.problems.slice(0, 8).map(p => p.file).join('\n') + (d.problems.length > 8 ? `\nand ${d.problems.length - 8} more` : '')
      + '\n\nThey are still in the folder. Restore them from a backup, or delete them.'
      + (d.problems.some(p => path.basename(p.file) === 'prefs.json') ? '\nThe settings start fresh; the old file is kept as prefs.unreadable.json.' : ''),
  }).catch(() => {});
  return d;
}
async function loadLibrary() {
  const saved = loadFolder((await readConfig()).folder);
  while (saved && path.resolve(saved) !== path.resolve(defaultFolder())) {
    try {
      await fs.stat(saved); // don't make an empty library where the real one should be
      const d = await lib.load(saved, PORTABLE_DIR);
      folder = saved;
      return report(d);
    } catch (e) {
      // e.g. an unplugged drive
      const { response } = await dialog.showMessageBox(win, {
        type: 'warning', title: 'Tool board maker', message: 'The library folder could not be opened.',
        detail: `${saved}\n${e.message}\n\nIf it is on a USB stick or network drive, connect it and try again. The default folder is a separate library: tools saved there are not in the one above.`,
        buttons: ['Try again', 'Use the default folder this time'], defaultId: 0, cancelId: 1, noLink: true,
      });
      if (response !== 0) break;
    }
  }
  folder = defaultFolder();
  return report(await lib.load(folder, PORTABLE_DIR));
}
handle('lib:load', () => queued(loadLibrary));
handle('lib:saveShape', s => queued(() => lib.saveShape(folder, s)));
handle('lib:deleteShape', id => queued(() => lib.deleteShape(folder, id)));
handle('lib:makeFolder', name => queued(() => lib.makeFolder(folder, name)));
handle('lib:removeFolder', name => queued(() => lib.removeFolder(folder, name)));
handle('lib:saveBoard', b => queued(() => lib.saveBoard(folder, b)));
handle('lib:deleteBoard', id => queued(() => lib.deleteBoard(folder, id)));
handle('lib:savePrefs', p => queued(() => lib.savePrefs(folder, p)));
handle('lib:savePhoto', (id, name, dataUrl) => queued(() => lib.savePhoto(folder, id, name, dataUrl)));
handle('lib:openFolder', async () => { await shell.openPath(folder); });
handle('lib:chooseFolder', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose a folder for the tool library',
    defaultPath: folder,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const next = r.filePaths[0];
  if (path.resolve(next) === path.resolve(folder)) return null;
  return queued(async () => {
    await lib.adoptFolder(folder, next);
    const d = await lib.load(next, PORTABLE_DIR); // only switch once it opens
    await writeConfig({ folder: storeFolder(next) });
    folder = next;
    return report(d);
  });
});
handle('file:save', async (name, data) => {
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
      backgroundThrottling: false, // so the last save still happens after the window is hidden (see close)
    },
  });
  // Links to the web open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!isPage(url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
  // The page saves up to 1.2 s after a change. Hide at once, but let that save finish first.
  win.on('close', e => {
    e.preventDefault();
    if (closing) return;
    closing = true;
    win.hide();
    setTimeout(async () => {
      for (let q; q !== queue;) { q = queue; await q; }
      if (closing) win.destroy(); // false when the app was started again meanwhile
    }, 1500);
  });
  win.loadFile(PAGE);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { closing = false; win.show(); if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    // the page needs no camera, location or other permission
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, done) => done(false));
    // tbmlib://lib/images/x.jpg serves photos from the library folder
    protocol.handle('tbmlib', async req => {
      try {
        const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
        return await net.fetch(pathToFileURL(lib.photoFile(folder, rel)).toString());
      } catch { return new Response('Not found', { status: 404 }); }
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
