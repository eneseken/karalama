'use strict';
// Karalama: el yazısıyla notlar (Electron, Windows).
//  * Masaüstü kartı: son notlar, pencerelerin arkasında masaüstünde durur (bkz. desktop.js).
//  * Not penceresi: Spotlight gibi ortada açılır; kısayol (varsayılan Ctrl+Alt+N) her yerden açar.
//  * Notlar %APPDATA%\Karalama\notlar.json dosyasında; her kayıt diske boşaltılır, bir önceki hali .bak.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, powerMonitor, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const desktop = require('./desktop');

const CARD = { width: 320, height: 200, min: 110, max: 560 };
const PANEL = { width: 880, height: 560 };
const DEFAULT_SHORTCUT = 'Ctrl+Alt+N';
const ICON = path.join(__dirname, 'icon.ico');
const UI = path.join(__dirname, 'ui');

function argValue(argv, name) {
  const p = '--' + name + '=';
  const a = (argv || []).find(x => typeof x === 'string' && x.startsWith(p));
  return a ? a.slice(p.length) : null;
}
// Test: kartı (--panel ile not penceresini) ekran dışında çizip PNG'ye yazar ve çıkar.
// Örnek notlar <png>.store.json dosyasından okunur; hiçbir şey kaydedilmez.
const SNAPSHOT = argValue(process.argv, 'snapshot');
const SNAP_PANEL = !!SNAPSHOT && process.argv.includes('--panel');

app.setName('Karalama');
if (SNAPSHOT) app.setPath('userData', path.join(app.getPath('temp'), 'karalama-snapshot'));
const DATA = app.getPath('userData');
const STATE_FILE = path.join(DATA, 'durum.json');
const NOTES_FILE = path.join(DATA, 'notlar.json');

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (e) { return null; }
}

// Elektrik kesilse / bilgisayar uykuya girse de kaybolmasın: geçici dosyaya yaz, diske
// boşalt (fsync), bir önceki hali .bak olarak sakla, sonra tek hamlede yerine koy.
function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (fs.existsSync(file)) { try { fs.copyFileSync(file, file + '.bak'); } catch (e) { /* yedeksiz devam */ } }
  fs.renameSync(tmp, file);
}

// ---- Durum: kart açık mı, yeri, üstte mi, kısayol ----
const saved = readJson(STATE_FILE) || {};
const state = {
  card: saved.card !== false,
  bounds: saved.bounds && Number.isFinite(saved.bounds.x) && Number.isFinite(saved.bounds.y) ? saved.bounds : null,
  onTop: saved.onTop === true,
  shortcut: typeof saved.shortcut === 'string' ? saved.shortcut : DEFAULT_SHORTCUT,
};
function saveState() {
  if (SNAPSHOT) return;
  try { writeAtomic(STATE_FILE, JSON.stringify(state, null, 2)); } catch (e) { /* yoksay */ }
}

let card = null, panel = null, tray = null;
const alive = w => !!w && !w.isDestroyed();
const isCard = wc => alive(card) && card.webContents === wc;
const isPanel = wc => alive(panel) && panel.webContents === wc;
const ours = wc => isCard(wc) || isPanel(wc);
const PREFS = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false };

// ---- Masaüstü kartı ----
function onScreen(x, y, width) {
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return x < a.x + a.width - 40 && x + width > a.x + 40 && y >= a.y - 10 && y < a.y + a.height - 40;
  });
}
function cardBounds() {
  if (SNAPSHOT) return { x: -4000, y: -4000 };
  const b = state.bounds;
  if (b && onScreen(b.x, b.y, CARD.width)) return { x: b.x, y: b.y };
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - CARD.width - 24, y: a.y + 24 };   // ilk açılış: sağ üst
}
// Üste sabitliyse her şeyin üstünde, değilse masaüstünde (pencerelerin arkasında).
function applyLayer() {
  if (!alive(card) || SNAPSHOT) return;
  if (state.onTop) card.setAlwaysOnTop(true, 'floating');
  else { card.setAlwaysOnTop(false); desktopTick(); }
}
function desktopTick() {
  if (!SNAPSHOT && alive(card) && !state.onTop) desktop.keepOnDesktop([card]);
}
function setOnTop(on) { state.onTop = on; saveState(); applyLayer(); updateTray(); }

function cardMenu() {
  return Menu.buildFromTemplate([
    { label: 'Yeni not', accelerator: hotkey || undefined, registerAccelerator: false, click: () => openPanel({ new: true }) },
    { type: 'separator' },
    { label: 'Üste sabitle', type: 'checkbox', checked: state.onTop, click: m => setOnTop(m.checked) },
    { label: 'Kartı gizle', click: () => setCard(false) },
  ]);
}

function showCard() {
  if (alive(card)) { card.showInactive(); applyLayer(); return; }
  const b = cardBounds();
  const w = new BrowserWindow({
    x: b.x, y: b.y, width: CARD.width, height: CARD.height, useContentSize: true,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, show: false, title: 'Notlar', icon: ICON, webPreferences: PREFS,
  });
  card = w;
  w.setMenu(null);
  w.once('ready-to-show', () => { w.showInactive(); applyLayer(); });   // odak çalmadan
  w.on('blur', () => setTimeout(() => { if (!state.onTop) applyLayer(); }, 60));
  w.on('moved', () => {
    if (SNAPSHOT || !alive(w)) return;
    const [x, y] = w.getPosition();
    state.bounds = { x, y };
    saveState();
  });
  w.on('query-session-end', () => w.webContents.send('flush'));   // Windows kapanıyor
  w.webContents.on('context-menu', () => cardMenu().popup({ window: w }));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.on('closed', () => { if (card === w) card = null; });
  w.loadFile(path.join(UI, 'index.html'));
}
function setCard(on) {
  state.card = on;
  saveState();
  if (on) showCard();
  else if (alive(card)) card.close();
  updateTray();
}

// Kartı taşıma: sayfa basılı tutup kaydırınca haber verir, pencere imleci izler.
let dragTimer = null;
function stopDrag() {
  if (!dragTimer) return;
  clearInterval(dragTimer);
  dragTimer = null;
  if (alive(card)) {
    const [x, y] = card.getPosition();
    state.bounds = { x, y };
    saveState();
  }
}
ipcMain.on('drag-start', (e, off) => {
  if (!isCard(e.sender) || !off || !Number.isFinite(off.x) || !Number.isFinite(off.y)) return;
  stopDrag();
  const [width, height] = card.getSize();   // farklı ölçekli ekranlar arasında boyut kaymasın
  dragTimer = setInterval(() => {
    // Tuş bırakıldıysa (pointerup kaçsa bile) dur.
    if (!alive(card) || desktop.primaryDown() === false) return stopDrag();
    const p = screen.getCursorScreenPoint();
    card.setBounds({ x: Math.round(p.x - off.x), y: Math.round(p.y - off.y), width, height });
  }, 8);
});
ipcMain.on('drag-end', e => { if (isCard(e.sender)) stopDrag(); });

// İçeriğe göre kart yüksekliği
ipcMain.on('resize', (e, height) => {
  if (!isCard(e.sender) || !Number.isFinite(height)) return;
  const h = Math.round(Math.min(Math.max(height, CARD.min), CARD.max));
  const [cw, ch] = card.getContentSize();
  if (ch !== h) card.setContentSize(cw, h);
});

// ---- Notlar (kayıt) ----
ipcMain.handle('store-get', e => {
  if (!ours(e.sender)) return null;
  if (SNAPSHOT) return readJson(SNAPSHOT + '.store.json');
  return readJson(NOTES_FILE) || readJson(NOTES_FILE + '.bak');   // dosya bozuksa yedekten
});
ipcMain.handle('store-set', (e, value) => {
  if (!ours(e.sender) || SNAPSHOT || !value || !Array.isArray(value.notes)) return false;
  writeAtomic(NOTES_FILE, JSON.stringify(value, null, 2));
  // Pencerede yazılan not kartta da görünsün.
  for (const w of [card, panel]) if (alive(w) && w.webContents !== e.sender) w.webContents.send('store', value);
  return true;
});

// ---- Not penceresi ----
// Ekranın ortasında, üstte açılır; Esc'ye basınca ya da başka yere geçilince gizlenir.
// Hızlı açılsın diye kapatılmaz, gizlenir (ilk açılıştan önce de arkada hazırlanır).
let panelReady = false, panelMsg = null, menuOpen = false;
function panelBounds() {
  const { width, height } = PANEL;
  if (SNAPSHOT) return { x: -4000, y: -4000, width, height };
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  return {
    x: Math.round(a.x + (a.width - width) / 2),
    y: Math.round(a.y + Math.max(0, Math.min(a.height * 0.14, a.height - height))),
    width, height,
  };
}
function showPanel() {
  if (!alive(panel)) return;
  if (SNAPSHOT) { panel.showInactive(); return; }
  panel.setAlwaysOnTop(true, 'pop-up-menu');
  panel.show();
  panel.moveTop();
  panel.focus();
  panel.webContents.focus();
}
function hidePanel() {
  if (!alive(panel) || !panel.isVisible()) return;
  panel.webContents.send('flush');   // yazılan son harfler de kaydedilsin
  panel.hide();
}
const EDIT_MENU = Menu.buildFromTemplate([
  { label: 'Geri al', role: 'undo' }, { label: 'Yinele', role: 'redo' }, { type: 'separator' },
  { label: 'Kes', role: 'cut' }, { label: 'Kopyala', role: 'copy' }, { label: 'Yapıştır', role: 'paste' },
  { type: 'separator' }, { label: 'Tümünü seç', role: 'selectAll' },
]);
// msg: { new: true } yeni not, { note: id } o not, {} en son not, { prewarm: true } gösterme
function openPanel(msg) {
  msg = msg || {};
  if (alive(panel)) {
    if (msg.prewarm) return;
    if (!panel.isVisible()) panel.setBounds(panelBounds());
    // Önce içerik güncellensin, sonra görünsün (gizliyken eski not bir an görünmesin).
    if (panelReady) { panel.webContents.send('panel-open', msg); setTimeout(showPanel, 25); }
    else panelMsg = msg;
    return;
  }
  const b = panelBounds();
  const p = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, movable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, show: false, title: 'Notlar', icon: ICON,
    webPreferences: Object.assign({}, PREFS, { backgroundThrottling: false }),   // gizliyken de hazır
  });
  panel = p;
  panelMsg = msg;
  panelReady = false;
  p.setMenu(null);
  p.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  p.webContents.on('will-navigate', e => e.preventDefault());
  p.webContents.on('context-menu', (_e, params) => {
    if (!params.isEditable) return;
    menuOpen = true;
    EDIT_MENU.popup({ window: p, callback: () => { menuOpen = false; } });
  });
  if (!SNAPSHOT) {
    p.on('blur', () => setTimeout(() => {
      if (alive(p) && !p.isFocused() && !menuOpen) hidePanel();
    }, 80));
  }
  p.on('query-session-end', () => p.webContents.send('flush'));
  p.on('closed', () => { if (panel === p) { panel = null; panelReady = false; panelMsg = null; } });
  p.loadFile(path.join(UI, 'panel.html'));
}
function togglePanel() {
  if (alive(panel) && panel.isVisible() && panel.isFocused()) hidePanel();
  else openPanel({ new: true });
}
ipcMain.on('open-panel', (e, msg) => {
  if (!isCard(e.sender)) return;
  const m = msg && typeof msg === 'object' ? msg : {};
  openPanel(typeof m.note === 'string' ? { note: m.note.slice(0, 40) } : { new: !!m.new });
});
ipcMain.on('close-panel', e => { if (isPanel(e.sender)) hidePanel(); });

ipcMain.on('ready', e => {
  if (isPanel(e.sender)) {
    panelReady = true;
    const msg = panelMsg || {};
    panelMsg = null;
    if (!msg.prewarm) { e.sender.send('panel-open', msg); setTimeout(showPanel, 25); }
    return;
  }
  if (isCard(e.sender) && SNAPSHOT) setTimeout(takeSnapshot, 800);
});

// ---- Genel kısayol (not penceresini her yerden açar; pencerenin sol altından değiştirilir) ----
let hotkey = null;   // şu an kayıtlı kısayol
function unregisterShortcut() {
  if (!hotkey) return;
  try { globalShortcut.unregister(hotkey); } catch (e) { /* yoksay */ }
  hotkey = null;
}
function registerShortcut(acc) {
  unregisterShortcut();
  if (!acc || SNAPSHOT) return false;
  let ok = false;
  try { ok = globalShortcut.register(acc, togglePanel); } catch (e) { ok = false; }
  if (ok) hotkey = acc;
  return ok;
}
// Testte kısayol hiç kaydedilmez; bunu "çalışmıyor" diye gösterme.
const shortcutInfo = () => ({ shortcut: state.shortcut, ok: SNAPSHOT ? true : !!hotkey });
ipcMain.handle('shortcut-get', e => (ours(e.sender) ? shortcutInfo() : null));
ipcMain.handle('shortcut-set', (e, acc) => {
  if (!isPanel(e.sender) || typeof acc !== 'string' || acc.length > 40 || !/^[A-Za-z0-9+]+$/.test(acc)) {
    return { ok: false, error: 'Geçersiz kısayol' };
  }
  const old = state.shortcut;
  if (!registerShortcut(acc)) {
    registerShortcut(old);
    return { ok: false, error: 'Bu kısayol başka bir yerde kullanılıyor' };
  }
  state.shortcut = acc;
  saveState();
  for (const w of [card, panel]) if (alive(w)) w.webContents.send('shortcut', shortcutInfo());
  updateTray();
  return { ok: true };
});
// Yeni kısayol yakalanırken eskisi araya girmesin.
ipcMain.on('shortcut-pause', (e, on) => {
  if (!isPanel(e.sender)) return;
  if (on) unregisterShortcut();
  else if (!hotkey) registerShortcut(state.shortcut);
});

// Uykuya geçerken, ekran kilitlenirken, çıkarken: bekleyen kayıtlar hemen yazılsın.
function flushAll() {
  for (const w of [card, panel]) if (alive(w)) w.webContents.send('flush');
}

// ---- Tepsi ----
function updateTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Yeni not', accelerator: hotkey || undefined, registerAccelerator: false, click: () => openPanel({ new: true }) },
    { label: 'Notları aç', click: () => openPanel({}) },
    { type: 'separator' },
    { label: 'Masaüstü kartı', type: 'checkbox', checked: state.card, click: m => setCard(m.checked) },
    { label: 'Kart üstte dursun', type: 'checkbox', checked: state.onTop, enabled: state.card, click: m => setOnTop(m.checked) },
    { type: 'separator' },
    { label: 'Notların klasörü', click: () => shell.openPath(DATA) },
    { label: 'Çıkış', click: () => app.quit() },
  ]));
}

// ---- Test görüntüsü ----
async function takeSnapshot() {
  try {
    let win = card;
    if (SNAP_PANEL) {
      openPanel({});
      await new Promise(r => setTimeout(r, 2500));
      win = panel || card;
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(SNAPSHOT, img.toPNG());
  } finally { app.exit(0); }
}

// ---- Başlangıç ----
app.setAppUserModelId('Karalama');
if (!SNAPSHOT && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Uygulama tekrar çalıştırılırsa (kısayol, başlat menüsü): yeni not.
  app.on('second-instance', () => openPanel({ new: true }));
  app.on('window-all-closed', () => { /* tepside çalışmaya devam */ });
  let quitting = false;
  app.on('before-quit', e => {
    if (quitting || SNAPSHOT) return;
    quitting = true;
    e.preventDefault();
    flushAll();
    setTimeout(() => app.quit(), 300);   // son kayıt yazılsın
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(() => {
    if (SNAPSHOT) { showCard(); return; }
    tray = new Tray(ICON);
    tray.setToolTip('Karalama');
    tray.on('click', () => openPanel({}));
    registerShortcut(state.shortcut);
    updateTray();
    if (state.card) showCard();
    setInterval(desktopTick, 500);
    powerMonitor.on('suspend', flushAll);
    powerMonitor.on('lock-screen', flushAll);
    if (process.argv.includes('--yeni')) openPanel({ new: true });
    setTimeout(() => openPanel({ prewarm: true }), 2000);
  });
}
