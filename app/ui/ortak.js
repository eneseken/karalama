'use strict';
// Masaüstü kartı (view.js) ile not penceresinin (panel.js) ortak yardımcıları.
// Kayıt: %APPDATA%\Karalama\notlar.json = { v: 1, notes: [{ id, text, created, updated }] }
const Not = (() => {
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const AY_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const pad = n => String(n).padStart(2, '0');
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  // Kayıttan gelen listeyi doğrula; boş notlar atılır.
  function clean(v) {
    const list = v && Array.isArray(v.notes) ? v.notes : [];
    const out = [];
    for (const n of list) {
      if (!n || typeof n.id !== 'string' || typeof n.text !== 'string' || !n.text.trim()) continue;
      const created = Number(n.created) || Date.now();
      out.push({ id: n.id, text: n.text, created, updated: Number(n.updated) || created });
    }
    return out;
  }

  const lines = t => t.split('\n').map(s => s.trim()).filter(Boolean);
  const byRecent = (a, b) => b.updated - a.updated;

  // Listede: bugün saat, dün "Dün", bu hafta gün adı, sonra tarih.
  function when(ts) {
    const d = new Date(ts), now = new Date();
    const diff = Math.round((dayStart(now) - dayStart(d)) / 86400000);
    if (diff <= 0) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (diff === 1) return 'Dün';
    if (diff < 7) return GUN[d.getDay()];
    return d.getDate() + ' ' + AY[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
  }
  const full = ts => {
    const d = new Date(ts);
    return d.getDate() + ' ' + AY_UZUN[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // "Ctrl+Alt+N" -> ["Ctrl", "Alt", "N"] (Super = Windows tuşu)
  const keyNames = acc => (acc ? acc.split('+').map(k => (k === 'Super' ? 'Win' : k)) : []);

  const ICON_COMPOSE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.2 3.6H5.6a2 2 0 0 0-2 2v8.8a2 2 0 0 0 2 2h8.8a2 2 0 0 0 2-2v-3.6"/><path d="M14.7 2.8a1.6 1.6 0 0 1 2.3 2.3l-6.9 6.9-3.1.8.8-3.1z"/></svg>';
  const ICON_TRASH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M6 4V2.8c0-.4.3-.8.8-.8h2.4c.5 0 .8.4.8.8V4M4 4l.7 9.1c0 .5.5.9 1 .9h4.6c.5 0 1-.4 1-.9L12 4M6.6 7v4.2M9.4 7v4.2"/></svg>';
  const ICON_SEARCH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4l3.4 3.4"/></svg>';

  return { clean, lines, byRecent, when, full, el, keyNames, ICON_COMPOSE, ICON_TRASH, ICON_SEARCH };
})();
