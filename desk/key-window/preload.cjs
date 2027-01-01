// The key window's one way to the app's main process: save a key. Nothing comes back but words to show.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bakeryKey', { save: (key) => ipcRenderer.invoke('bakery-key-save', String(key)) });
