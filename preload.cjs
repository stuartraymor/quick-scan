// SPDX-License-Identifier: AGPL-3.0-only
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('quickScanStartup', { ready: () => ipcRenderer.send('startup:ready'), error: () => ipcRenderer.send('startup:error') });
contextBridge.exposeInMainWorld('quickScanDisplayUnits', {
  read: () => ipcRenderer.sendSync('prefs:readDisplayUnits'),
  write: units => ipcRenderer.sendSync('prefs:writeDisplayUnits', units),
});
contextBridge.exposeInMainWorld('quickScanAgent', {
  setup: () => ipcRenderer.invoke('agent:setup'),
  status: () => ipcRenderer.invoke('agent:status'),
  configureCloud: (id,key,profile) => ipcRenderer.invoke('agent:configureCloud',id,key,profile),
  retryCloud: () => ipcRenderer.invoke('agent:retryCloud'),
  forgetCloud: () => ipcRenderer.invoke('agent:forgetCloud'),
  openAccount: where => ipcRenderer.invoke('agent:openAccount',where),
  remembered: () => ipcRenderer.invoke('agent:remembered'),
  remember: state => ipcRenderer.invoke('agent:remember', state),
});
contextBridge.exposeInMainWorld('quickScanUpdater', {
  check: () => ipcRenderer.invoke('updater:check'),
  download: () => ipcRenderer.invoke('updater:download'),
  install: () => ipcRenderer.invoke('updater:install'),
  onProgress: cb => { const h = (_e, p) => cb(p); ipcRenderer.on('updater:progress', h); return () => ipcRenderer.removeListener('updater:progress', h); },
});
contextBridge.exposeInMainWorld('quickScanFiles', {
  exampleLibrary: () => ipcRenderer.invoke('files:exampleLibrary'),
  clearExamples: () => ipcRenderer.invoke('files:clearExamples'),
  chooseExamples: () => ipcRenderer.invoke('files:chooseExamples'),
  examples: () => ipcRenderer.invoke('files:examples'),
  recent: () => ipcRenderer.invoke('files:recent'),
  remember: (file, asCad = false) => { try { const p = webUtils.getPathForFile(file); return p ? ipcRenderer.invoke('files:remember', p, asCad) : Promise.resolve([]); } catch { return Promise.resolve([]); } },
  open: p => ipcRenderer.invoke('files:open', p),
  onAssociatedProject: cb => {
    const receive = (_event, path) => cb(path);
    ipcRenderer.on('files:associatedProject', receive);
    return () => ipcRenderer.removeListener('files:associatedProject', receive);
  },
  saveProject: (name, bytes, saveAs, token, file) => {
    const openedPath = file ? webUtils.getPathForFile(file) : '';
    return ipcRenderer.invoke('files:saveProject', { name, bytes, saveAs, token, openedPath });
  },
  clear: () => ipcRenderer.invoke('files:clear'),
  onChanged: cb => { const h = () => cb(); ipcRenderer.on('files:changed', h); return () => ipcRenderer.removeListener('files:changed', h); },
});
