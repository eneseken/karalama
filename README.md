# Karalama

Windows için el yazısıyla not uygulaması. Masaüstünde son notlarını gösteren küçük bir kart ve bir kısayolla her yerden açılan, Spotlight benzeri bir not penceresi.

![Not penceresi](docs/pencere.png)

## Özellikler

- **Her yerden not:** `Ctrl+Alt+N` not penceresini açar; hemen yazmaya başlarsın. Kısayol değiştirilebilir.
- **Masaüstü kartı:** Son notlar masaüstünde, pencerelerin arkasında durur. Bir nota tıklayınca o not açılır, kaleme tıklayınca yeni not. Basılı tutup sürükleyerek taşınır.
- **El yazısı:** Caveat yazı tipi, çizgili kâğıt.
- **Kaybolmaz:** Yazarken kendiliğinden kaydeder ve her kaydı diske boşaltır (fsync). Uykuya geçerken, ekran kilitlenirken ve kapanırken bekleyen kaydı hemen yazar. Bir önceki hali yedek dosyada durur.
- **Arama, silme ve geri alma**
- **Tamamen yerel:** Hesap yok, internet bağlantısı yok. Notlar düz bir JSON dosyasında.

<img src="docs/kart.png" width="320" alt="Masaüstü kartı">

## Kurulum

Gerekenler: Windows 10 ya da 11 ve [Node.js](https://nodejs.org) (kurulum sırasında Electron'u indirmek için).

1. Repoyu indir: **Code → Download ZIP** (ya da `git clone`).
2. `Kur.cmd` dosyasına çift tıkla.

Kurulum Electron'u bir kereye mahsus indirir (~100 MB) ve uygulamayı `%LOCALAPPDATA%\Karalama` klasörüne kurar. Windows açılışında ve Başlat menüsünde kısayol oluşturup uygulamayı başlatır. Yönetici izni gerekmez.

Güncellemek için yeni sürümü indirip `Kur.cmd`'yi tekrar çalıştır; notlarına dokunmaz.

Kaldırmak için `kaldir.ps1` dosyasını çalıştır (notlar silinmez; onları da silmek için `-NotlarDahil`).

## Kullanım

| Tuş | Ne yapar |
| --- | --- |
| `Ctrl+Alt+N` | Not penceresini aç (yeni not) / kapat |
| `Esc` | Kapat (dışarı tıklamak da kapatır) |
| `Ctrl+N` | Yeni not |
| `Ctrl+F` | Notlarda ara |
| `Alt+↑` / `Alt+↓` | Önceki / sonraki not |
| `Ctrl+S` | Hemen kaydet (zaten kendiliğinden kaydeder) |

- **Kısayolu değiştirmek:** Not penceresinin sol altındaki tuşlara tıkla ve yeni kombinasyona bas. Kombinasyonda Ctrl, Alt ya da Win olmalı; `Esc` vazgeçer. Başka bir program kullanıyorsa uyarı çıkar ve eski kısayol kalır.
- **Not başlığı:** Notun ilk satırıdır.
- **Tepsi simgesi:**
  - Tıklayınca notlar açılır.
  - Sağ tıkta yeni not, masaüstü kartını göster/gizle, kartı üstte tut, notların klasörü ve çıkış var.
- **Kartta sağ tık:** Yeni not, üste sabitle, kartı gizle.

## Notlar nerede?

`%APPDATA%\Karalama\notlar.json`: düz JSON, bir önceki hali `notlar.json.bak`. Yedeklemek ya da başka bilgisayara taşımak için bu dosyayı kopyalaman yeter.

```json
{ "v": 1, "notes": [{ "id": "…", "text": "Market listesi\nSüt, yumurta", "created": 1797000000000, "updated": 1797000000000 }] }
```

## Geliştirme

```
npm install
npm start
```

Ekran görüntüsü testi (pencere ekran dışında çizilir, hiçbir şey kaydedilmez):

```
npx electron app --snapshot=kart.png             # masaüstü kartı
npx electron app --snapshot=pencere.png --panel  # not penceresi
```

Örnek notlar `kart.png.store.json` dosyasından okunur (biçim yukarıdaki gibi).

| Dosya | İçinde |
| --- | --- |
| `app/main.js` | Pencereler, kısayol, tepsi, kayıt |
| `app/preload.js` | Sayfaların ana süreçle konuştuğu köprü (`window.karalama`) |
| `app/desktop.js` | Kartı masaüstü katmanında tutar (user32, [koffi](https://koffi.dev)) |
| `app/ui/index.html`, `view.js`, `card.css` | Masaüstü kartı |
| `app/ui/panel.html`, `panel.js`, `panel.css` | Not penceresi |
| `app/ui/ortak.js` | İkisinin ortak yardımcıları |
| `kur.ps1`, `kaldir.ps1` | Kurulum ve kaldırma |

## Lisans

MIT. Caveat yazı tipi SIL Open Font License 1.1 ile dağıtılır (`app/fonts/Caveat-LICENSE.txt`).

---

## English

**Karalama** ("scribble" in Turkish) is a small hand-drawn style notes app for Windows 10/11, built with Electron. The interface is in Turkish.

- Press `Ctrl+Alt+N` anywhere to open a Spotlight-like note window and start typing. The shortcut can be changed in the window's bottom-left corner.
- A desktop card shows your latest notes behind all windows. Click a note to open it, or drag the card to move it.
- Notes are saved as you type, flushed to disk, and backed up. They live in `%APPDATA%\Karalama\notlar.json`.
- It is local only: no account and no network access.

**Install:** install [Node.js](https://nodejs.org), download this repo, and double-click `Kur.cmd`. To uninstall, run `kaldir.ps1`; your notes are kept.
