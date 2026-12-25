const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('outerLoop', { quit: () => ipcRenderer.send('quit'), fullscreen: () => ipcRenderer.send('fullscreen') });
