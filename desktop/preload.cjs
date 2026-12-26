const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('digitalWindow', {
  toggle: () => ipcRenderer.send('toggle-size'),
});
