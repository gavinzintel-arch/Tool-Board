// Exposes the library-folder API to the page as window.tbmDesktop (see the storage section of src.html).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tbmDesktop', {
  load: () => ipcRenderer.invoke('lib:load'),
  saveShape: s => ipcRenderer.invoke('lib:saveShape', s),
  deleteShape: id => ipcRenderer.invoke('lib:deleteShape', id),
  saveBoard: b => ipcRenderer.invoke('lib:saveBoard', b),
  deleteBoard: id => ipcRenderer.invoke('lib:deleteBoard', id),
  makeFolder: name => ipcRenderer.invoke('lib:makeFolder', name),
  removeFolder: name => ipcRenderer.invoke('lib:removeFolder', name),
  savePrefs: p => ipcRenderer.invoke('lib:savePrefs', p),
  savePhoto: (id, name, dataUrl) => ipcRenderer.invoke('lib:savePhoto', id, name, dataUrl),
  photoURL: rel => 'tbmlib://lib/' + String(rel).split('/').map(encodeURIComponent).join('/'),
  openFolder: () => ipcRenderer.invoke('lib:openFolder'),
  chooseFolder: () => ipcRenderer.invoke('lib:chooseFolder'),
  saveFile: (name, data) => ipcRenderer.invoke('file:save', name, data),
});
