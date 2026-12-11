'use strict';
// Masaüstü kartı: son notların listesi. Kaleme ya da boş karta tıkla -> yeni not,
// nota tıkla -> not penceresinde o not açılır. Notları pencere (panel.js) yazar; kart yalnızca gösterir.
const $ = id => document.getElementById(id);
const W = window.karalama;
const MAX_SHOWN = 6;

let notes = [];
let shortcut = '';

function fitHeight() {
  requestAnimationFrame(() => W.resize(Math.ceil($('card').getBoundingClientRect().height)));
}

function render() {
  const list = $('list');
  list.textContent = '';
  const sorted = notes.slice().sort(Not.byRecent);
  for (const n of sorted.slice(0, MAX_SHOWN)) {
    const ls = Not.lines(n.text);
    const it = Not.el('div', 'n');
    it.dataset.id = n.id;
    it.append(Not.el('div', 't', ls[0]));
    const m = Not.el('div', 'm');
    m.append(Not.el('b', null, Not.when(n.updated)), document.createTextNode(ls[1] || 'Ek metin yok'));
    it.append(m);
    list.append(it);
  }
  if (sorted.length > MAX_SHOWN) list.append(Not.el('div', 'more', '+' + (sorted.length - MAX_SHOWN) + ' not daha'));

  const keys = Not.keyNames(shortcut).join('+');
  $('count').textContent = notes.length ? String(notes.length) : '';
  $('empty').hidden = notes.length > 0;
  $('emptyHint').textContent = 'Yazmak için tıkla' + (keys ? '  ·  ' + keys : '');
  $('compose').title = 'Yeni not' + (keys ? '  (' + keys + ')' : '');
  fitHeight();
}

// Tıkla = aç, basılı tutup kaydır = kartı taşı. (Sürükleme alanı tıklamaları yuttuğu için taşımayı kendimiz yapıyoruz.)
const card = $('card');
let press = null;
card.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  press = { x: e.clientX, y: e.clientY, sx: e.screenX, sy: e.screenY, dragging: false, target: e.target };
  card.setPointerCapture(e.pointerId);
});
card.addEventListener('pointermove', e => {
  if (!press || press.dragging) return;
  if (Math.hypot(e.screenX - press.sx, e.screenY - press.sy) > 4) {
    press.dragging = true;
    document.body.classList.add('dragging');
    W.dragStart(press.x, press.y);
  }
});
function activate(t) {
  if (t.closest('.compose, .empty')) return W.openPanel({ new: true });
  const n = t.closest('.n');
  if (n) return W.openPanel({ note: n.dataset.id });
  if (t.closest('.more')) return W.openPanel({});
}
function release(click) {
  if (!press) return;
  const p = press;
  press = null;
  document.body.classList.remove('dragging');
  if (p.dragging) W.dragEnd();
  else if (click) activate(p.target);
}
card.addEventListener('pointerup', e => { if (e.button === 0) release(true); });
card.addEventListener('pointercancel', () => release(false));
card.addEventListener('lostpointercapture', () => release(false));

$('compose').innerHTML = Not.ICON_COMPOSE;
W.onStore(v => { notes = Not.clean(v); render(); });
W.onShortcut(info => { shortcut = (info && info.shortcut) || ''; render(); });

(async () => {
  notes = Not.clean(await W.load());
  const info = await W.shortcut();
  shortcut = (info && info.shortcut) || '';
  render();
  setInterval(render, 60000);   // "19:40" -> "Dün" gibi zamanlar güncel kalsın
  W.ready();
})();
