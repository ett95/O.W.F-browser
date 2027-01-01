const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('owf', Object.fromEntries(['list', 'del', 'copy', 'fill'].map(n => [n, a => ipcRenderer.invoke(n, a)])));
