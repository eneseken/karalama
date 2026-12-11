'use strict';
// Not penceresi (Spotlight gibi). Yazdıkça kaydeder (0,3 sn sonra), pencere gizlenirken / uykuda / kapanırken
// hemen yazar. Esc ya da başka yere tıklamak kapatır. Ctrl+N yeni not, Ctrl+F ara,
// Alt+Yukarı/Aşağı notlar arasında gez. Soldaki tuşlara tıklayıp yeni kısayol seçilebilir.
const $ = id => document.getElementById(id);
const W = window.karalama;
const editor = $('editor');

let notes = [];       // { id, text, created, updated } (boş not yalnızca açıkken bellekte durur)
let cur = null;       // açık notun id'si
let query = '';
let loaded = false;
let dirty = false;
let saveTimer = null;
let undoNote = null, toastTimer = null;
let capturing = false;
let keyInfo = { shortcut: '', ok: false };
let msgTimer = null;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byId = id => notes.find(n => n.id === id);
const current = () => byId(cur);

// ---- Kayıt ----
function persist() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!loaded || !dirty) return;
  dirty = false;
  const out = notes.filter(n => n.text.trim()).map(n => ({ id: n.id, text: n.text, created: n.created, updated: n.updated }));
  W.save({ v: 1, notes: out }).catch(() => { dirty = true; scheduleSave(2000); });
}
function scheduleSave(ms) { clearTimeout(saveTimer); saveTimer = setTimeout(persist, ms || 300); }
function changed() { dirty = true; scheduleSave(); }

// ---- Çizim ----
function visible() {
  const q = query.trim().toLocaleLowerCase('tr');
  return notes
    .filter(n => n.text.trim() || n.id === cur)
    .filter(n => !q || n.text.toLocaleLowerCase('tr').includes(q))
    .sort(Not.byRecent);
}

function renderList() {
  const box = $('notes');
  box.textContent = '';
  const list = visible();
  for (const n of list) {
    const ls = Not.lines(n.text);
    const it = Not.el('div', 'note' + (n.id === cur ? ' sel' : ''));
    it.dataset.id = n.id;
    it.append(Not.el('div', 't' + (ls[0] ? '' : ' blank'), ls[0] || 'Yeni not'));
    const m = Not.el('div', 'm');
    m.append(Not.el('b', null, Not.when(n.updated)), document.createTextNode(ls[1] || (ls[0] ? 'Ek metin yok' : '')));
    it.append(m);
    const del = Not.el('button', 'del');
    del.title = 'Sil';
    del.innerHTML = Not.ICON_TRASH;
    it.append(del);
    box.append(it);
  }
  if (!list.length) box.append(Not.el('div', 'none', query.trim() ? 'Eşleşen not yok' : 'Henüz not yok'));
  const sel = box.querySelector('.sel');
  if (sel) sel.scrollIntoView({ block: 'nearest' });
}

function renderMeta() {
  const n = current();
  $('meta').textContent = n ? Not.full(n.updated) : '';
}

// ---- Notlar ----
function dropIfEmpty(id) {
  const n = byId(id);
  if (n && !n.text.trim()) notes = notes.filter(x => x !== n);
}

function select(id) {
  const n = byId(id);
  if (!n) return;
  if (cur && cur !== id) dropIfEmpty(cur);
  cur = id;
  editor.value = n.text;
  renderList();
  renderMeta();
  editor.focus();
  editor.setSelectionRange(n.text.length, n.text.length);   // kaldığın yerden devam
  editor.scrollTop = editor.scrollHeight;
}

function newNote() {
  const c = current();
  if (c && !c.text.trim()) { select(c.id); return; }
  const now = Date.now();
  const n = { id: uid(), text: '', created: now, updated: now };
  notes.push(n);
  select(n.id);
}

function step(dir) {
  const list = visible();
  if (!list.length) return;
  const i = list.findIndex(n => n.id === cur);
  const next = list[Math.min(list.length - 1, Math.max(0, (i < 0 ? 0 : i + dir)))];
  if (next) select(next.id);
}

function remove(id) {
  const n = byId(id);
  if (!n) return;
  const order = visible();
  const idx = order.findIndex(x => x.id === id);
  notes = notes.filter(x => x !== n);
  if (n.text.trim()) { undoNote = n; showToast(); }
  dirty = true;
  persist();
  if (cur === id) {
    cur = null;
    const rest = order.filter(x => x.id !== id && x.text.trim());
    const next = rest[Math.min(idx, rest.length - 1)];
    if (next) select(next.id); else newNote();
  } else {
    renderList();
  }
}

function showToast() {
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() { $('toast').hidden = true; undoNote = null; }

$('undo').addEventListener('click', () => {
  if (!undoNote) return;
  const n = undoNote;
  hideToast();
  notes.push(n);
  dirty = true;
  persist();
  select(n.id);
});

// ---- Olaylar ----
editor.addEventListener('input', () => {
  let n = current();
  if (!n) { newNote(); n = current(); }
  n.text = editor.value;
  n.updated = Date.now();
  changed();
  renderList();
  renderMeta();
});

$('notes').addEventListener('click', e => {
  const it = e.target.closest('.note');
  if (!it) return;
  if (e.target.closest('.del')) { remove(it.dataset.id); return; }
  select(it.dataset.id);
});
$('newBtn').addEventListener('click', () => newNote());

$('search').addEventListener('input', () => { query = $('search').value; renderList(); });
$('search').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === 'ArrowDown') {
    e.preventDefault();
    const first = visible().find(n => n.text.trim());
    if (first) select(first.id); else editor.focus();
  }
});
function clearSearch() { query = ''; $('search').value = ''; }

// Kartın dışındaki saydam kenara tıklamak = kapat
document.addEventListener('mousedown', e => { if (!e.target.closest('.shell')) W.closePanel(); });

document.addEventListener('keydown', e => {
  if (capturing) { captureKey(e); return; }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (document.activeElement === $('search') && $('search').value) { clearSearch(); renderList(); return; }
    W.closePanel();
    return;
  }
  const ctrlOnly = e.ctrlKey && !e.altKey && !e.metaKey;
  if (ctrlOnly && e.code === 'KeyN') { e.preventDefault(); clearSearch(); newNote(); return; }
  if (ctrlOnly && e.code === 'KeyF') { e.preventDefault(); $('search').focus(); $('search').select(); return; }
  if (ctrlOnly && e.code === 'KeyS') { e.preventDefault(); dirty = true; persist(); return; }   // alışkanlık: Ctrl+S
  if (e.altKey && !e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    step(e.key === 'ArrowUp' ? -1 : 1);
  }
}, true);

// Gizlenirken, uykuya geçerken, kapanırken: bekleyen kaydı hemen yaz.
W.onFlush(persist);
window.addEventListener('blur', persist);
window.addEventListener('beforeunload', persist);

// Karttan, kısayoldan ya da tepsiden açıldı.
W.onPanel(msg => {
  if (capturing) stopCapture();
  clearSearch();
  if (msg.note && byId(msg.note)) select(msg.note);
  else if (msg.new) newNote();
  else {
    const top = notes.filter(n => n.text.trim()).sort(Not.byRecent)[0];
    if (top) select(top.id); else newNote();
  }
  const shell = $('shell');
  shell.classList.remove('pop');
  void shell.offsetWidth;
  shell.classList.add('pop');
});

// ---- Kısayol seçme ----
function footMsg(text, err) {
  const m = $('footMsg');
  m.textContent = text;
  m.classList.toggle('err', !!err);
}
function renderKeys() {
  const b = $('keys');
  b.textContent = '';
  b.classList.toggle('capturing', capturing);
  b.classList.toggle('bad', !capturing && !!keyInfo.shortcut && !keyInfo.ok);
  if (capturing) {
    b.append(Not.el('span', 'hint', 'Tuşlara bas…'));
  } else if (!keyInfo.shortcut) {
    b.append(Not.el('span', 'hint', 'Ayarla'));
  } else {
    Not.keyNames(keyInfo.shortcut).forEach(k => b.append(Not.el('kbd', null, k)));
  }
  if (msgTimer) return;
  if (capturing) footMsg('Esc: vazgeç');
  else if (keyInfo.shortcut && !keyInfo.ok) footMsg('Kısayol çalışmıyor', true);
  else footMsg('Kısayol');
}
function startCapture() { capturing = true; W.pauseShortcut(true); renderKeys(); }
function stopCapture() { capturing = false; W.pauseShortcut(false); renderKeys(); }
$('keys').addEventListener('click', () => (capturing ? stopCapture() : startCapture()));
window.addEventListener('blur', () => { if (capturing) stopCapture(); });

const NAMED = {
  Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
};
function keyOf(code) {
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^F(\d{1,2})$/.exec(code))) return 'F' + m[1];
  if ((m = /^Numpad(\d)$/.exec(code))) return 'num' + m[1];
  return NAMED[code] || null;
}
function flash(text) {
  clearTimeout(msgTimer);
  footMsg(text, true);
  msgTimer = setTimeout(() => { msgTimer = null; renderKeys(); }, 2600);
}
async function captureKey(e) {
  e.preventDefault();
  e.stopPropagation();
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'OS'].includes(e.key)) return;   // devamını bekle
  if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) { stopCapture(); return; }
  const key = keyOf(e.code);
  if (!key) { flash('Bu tuş olmaz, başka dene'); return; }
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');
  if (!/^F\d+$/.test(key) && !mods.some(m => m !== 'Shift')) { flash('Ctrl, Alt ya da Win ile birlikte bas'); return; }
  capturing = false;
  const r = await W.setShortcut(mods.concat(key).join('+'));
  W.pauseShortcut(false);
  keyInfo = (await W.shortcut()) || keyInfo;
  if (!r || !r.ok) flash((r && r.error) || 'Kısayol ayarlanamadı');
  renderKeys();
  editor.focus();
}
W.onShortcut(info => { if (info) { keyInfo = info; renderKeys(); } });

// ---- Başlangıç ----
$('newBtn').innerHTML = Not.ICON_COMPOSE;
$('searchIcon').innerHTML = Not.ICON_SEARCH;
setInterval(() => { if (document.visibilityState === 'visible') renderList(); }, 60000);
(async () => {
  notes = Not.clean(await W.load());
  keyInfo = (await W.shortcut()) || keyInfo;
  loaded = true;
  renderKeys();
  renderList();
  W.ready();   // ana süreç bunun üzerine 'panel-open' gönderir
})();
