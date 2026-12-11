'use strict';
// Sayfaların (ui/) ana süreçle konuştuğu tek yer: window.karalama
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('karalama', {
  ready: () => ipcRenderer.send('ready'),
  // Notlar: { v: 1, notes: [...] }
  load: () => ipcRenderer.invoke('store-get'),
  save: value => ipcRenderer.invoke('store-set', value),
  onStore: cb => ipcRenderer.on('store', (_e, value) => cb(value)),   // öbür pencere kaydetti
  onFlush: cb => ipcRenderer.on('flush', () => cb()),                  // uyku / kapanma / gizlenme: hemen yaz
  // Kart
  resize: height => ipcRenderer.send('resize', height),
  dragStart: (x, y) => ipcRenderer.send('drag-start', { x, y }),     // x, y: imlecin pencere içindeki yeri
  dragEnd: () => ipcRenderer.send('drag-end'),
  // Not penceresi: { new: true } ya da { note: id }
  openPanel: msg => ipcRenderer.send('open-panel', msg || {}),
  closePanel: () => ipcRenderer.send('close-panel'),
  onPanel: cb => ipcRenderer.on('panel-open', (_e, msg) => cb(msg || {})),
  // Genel kısayol
  shortcut: () => ipcRenderer.invoke('shortcut-get'),
  setShortcut: acc => ipcRenderer.invoke('shortcut-set', acc),
  pauseShortcut: on => ipcRenderer.send('shortcut-pause', !!on),
  onShortcut: cb => ipcRenderer.on('shortcut', (_e, info) => cb(info)),
});
