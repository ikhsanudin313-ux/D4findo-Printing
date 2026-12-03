/* PWA: service worker + tombol "Pasang" */
(function () {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  var kotak = document.getElementById('pasang'), tawar = null;
  if (!kotak) return;
  var mandiri = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  var baruTutup = function () { try { return Date.now() - Number(localStorage.getItem('d4_pasang_x') || 0) < 7 * 864e5; } catch (e) { return false; } };
  var tutup = function () { kotak.hidden = true; try { localStorage.setItem('d4_pasang_x', String(Date.now())); } catch (e) { } };
  document.getElementById('pasangX').onclick = tutup;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); tawar = e; if (!mandiri && !baruTutup()) kotak.hidden = false; });
  document.getElementById('pasangOk').onclick = function () { if (tawar) { tawar.prompt(); tawar.userChoice.then(function () { tawar = null; kotak.hidden = true; }); } else tutup(); };
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !mandiri && !baruTutup()) {
    document.getElementById('pasangTeks').textContent = 'Pasang: ketuk Bagikan ⬆️ lalu "Tambah ke Layar Utama"'; document.getElementById('pasangOk').hidden = true; kotak.hidden = false;
  }
  window.addEventListener('appinstalled', function () { kotak.hidden = true; });
})();
