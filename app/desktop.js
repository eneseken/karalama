'use strict';
// Not kartını masaüstü katmanında tutar: tüm pencerelerin arkasında, masaüstünün
// hemen üstünde. "Masaüstünü göster" (Win+D) ile öne gelen masaüstü katmanının (WorkerW)
// da üstüne çıkar, böylece masaüstündeyken hep görünür. Electron'da API'si yok; user32 ile.
let u = null;
try {
  const koffi = require('koffi');
  const lib = koffi.load('user32.dll');
  u = {
    FindWindowW: lib.func('intptr __stdcall FindWindowW(str16 cls, str16 name)'),
    GetWindow: lib.func('intptr __stdcall GetWindow(intptr hWnd, uint cmd)'),
    GetForegroundWindow: lib.func('intptr __stdcall GetForegroundWindow()'),
    IsWindowVisible: lib.func('bool __stdcall IsWindowVisible(intptr hWnd)'),
    GetClassNameW: lib.func('int __stdcall GetClassNameW(intptr hWnd, _Out_ uint16_t *buf, int max)'),
    GetWindowLongPtrW: lib.func('intptr __stdcall GetWindowLongPtrW(intptr hWnd, int idx)'),
    SetWindowPos: lib.func('bool __stdcall SetWindowPos(intptr hWnd, intptr after, int x, int y, int cx, int cy, uint flags)'),
    GetAsyncKeyState: lib.func('int16 __stdcall GetAsyncKeyState(int vKey)'),
    GetSystemMetrics: lib.func('int __stdcall GetSystemMetrics(int idx)'),
  };
} catch (e) {
  u = null;
}

const GW_HWNDNEXT = 2;
const GW_HWNDPREV = 3;
const HWND_TOP = 0;
const HWND_NOTOPMOST = -2;
const GWL_EXSTYLE = -20;
const WS_EX_TOPMOST = 0x8;
// SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER
const FLAGS = 0x0001 | 0x0002 | 0x0010 | 0x0200;

function hwndOf(win) {
  const b = win.getNativeWindowHandle();
  return Number(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0));
}

function className(h) {
  const buf = new Uint16Array(64);
  const n = u.GetClassNameW(h, buf, 64);
  return n > 0 ? String.fromCharCode(...buf.subarray(0, n)) : '';
}

// Pencereyi target'ın hemen üstüne koy (arada yalnızca bizim pencerelerimiz veya gizli pencereler olabilir).
function placeAbove(me, target, ours) {
  let h = Number(u.GetWindow(me, GW_HWNDNEXT));
  while (h && h !== target && (ours.has(h) || !u.IsWindowVisible(h))) h = Number(u.GetWindow(h, GW_HWNDNEXT));
  if (h === target) return;                                   // zaten doğru yerde
  const above = Number(u.GetWindow(target, GW_HWNDPREV));
  let after;
  if (!above) after = HWND_TOP;
  else if (Number(u.GetWindowLongPtrW(above, GWL_EXSTYLE)) & WS_EX_TOPMOST) after = HWND_NOTOPMOST;  // normal pencerelerin en üstü
  else after = above;                                         // SetWindowPos(me, X): me X'in hemen altına
  u.SetWindowPos(me, after, 0, 0, 0, 0, FLAGS);
}

// wins: masaüstünde tutulacak pencereler
function keepOnDesktop(wins) {
  if (!u) return;
  try {
    const list = wins.filter(w => w && !w.isDestroyed() && w.isVisible()).map(hwndOf);
    if (!list.length) return;
    const ours = new Set(list);
    const fg = Number(u.GetForegroundWindow());
    if (ours.has(fg)) return;                                 // kullanıcı kartta çalışıyor: dokunma
    let target = 0;
    if (fg) {
      const cls = className(fg);
      if (cls === 'WorkerW' || cls === 'Progman') target = fg; // masaüstü önde (Win+D veya masaüstüne tıklandı)
    }
    if (!target) target = Number(u.FindWindowW('Progman', null));
    if (!target) return;
    for (const me of list) placeAbove(me, target, ours);
  } catch (e) { /* yoksay */ }
}

// Birincil fare tuşu basılı mı? (sol/sağ yer değiştirmişse sağ tuş). Bilinmiyorsa null.
function primaryDown() {
  if (!u) return null;
  try {
    const vk = u.GetSystemMetrics(23 /* SM_SWAPBUTTON */) ? 0x02 : 0x01;
    return (u.GetAsyncKeyState(vk) & 0x8000) !== 0;
  } catch (e) { return null; }
}

module.exports = { keepOnDesktop, primaryDown, available: () => !!u };
