/* =====================================================================
   D4FINDO PRINTING — JavaScript.html
   Arsitektur (gas-instant-ux): SPA 0 ms, optimistic UI + localStorage,
   sinkronisasi delta di latar belakang, antrean offline, tanpa window.location.
   ===================================================================== */
(function () {
'use strict';

/* ───────────── Utilitas dasar ───────────── */
const $ = (id) => document.getElementById(id);
const qs = (s, r) => (r || document).querySelector(s);
const qsa = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { if (typeof v === 'number') return isFinite(v) ? v : 0; const n = Number(String(v == null ? '' : v).replace(/\.(?=\d{3}(?!\d))/g, '').replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; };
const rp = (n) => (n < 0 ? '-Rp ' : 'Rp ') + String(Math.round(Math.abs(num(n)))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ribu = (n) => String(Math.round(num(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ic = (n, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const fmtWIB = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const sekarang = () => fmtWIB.format(new Date()).replace('T', ' ');           // yyyy-MM-dd HH:mm:ss (WIB)
const hariIni = () => sekarang().slice(0, 10);
function tambahHari(tgl, n) { const d = new Date(tgl + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function awalBulan(tgl) { return tgl.slice(0, 8) + '01'; }
function fmtTgl(s, tanpaJam) {
  s = String(s || ''); if (s.length < 10) return '—';
  const t = BULAN[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(8, 10).replace(/^0/, '') + ', ' + s.slice(0, 4);
  return tanpaJam || s.length < 16 ? t : t + ' · ' + s.slice(11, 16);
}
function fmtTglPendek(s) { s = String(s || ''); return s.length < 10 ? '—' : s.slice(8, 10).replace(/^0/, '') + ' ' + BULAN[Number(s.slice(5, 7)) - 1]; }
const inisial = (n) => String(n || '?').split(/\s+/).map((x) => x.replace(/^[^A-Za-z0-9]+/, '')).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?';
const debounce = (fn, ms) => { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms); }; };
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { } };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const KAT_IKON = { 'Fotokopi & Print': 'printer', 'Cetak Foto': 'image', 'Cetak Undangan': 'mail', 'Laminating': 'layers', 'Jasa Ketik': 'edit', 'Jilid & Finishing': 'book', 'Banner & Spanduk': 'file', 'Lainnya': 'tag' };
const METODE = ['Tunai', 'Transfer', 'QRIS'];
const METODE_IKON = { Tunai: 'banknote', Transfer: 'bank', QRIS: 'qr' };
const STATUS_BAYAR = ['Lunas', 'DP', 'Belum Lunas'];
const STATUS_KERJA = ['Antri', 'Dikerjakan', 'Selesai', 'Diambil'];
const WARNA_BAYAR = { 'Lunas': 'green', 'DP': 'amber', 'Belum Lunas': 'red' };
const WARNA_KERJA = { 'Antri': 'amber', 'Dikerjakan': 'blue', 'Selesai': 'green', 'Diambil': '' };
const PER_HAL = 15;

/* ───────────── State ───────────── */
const S = {
  token: '', me: null, konfig: {}, layanan: [], namaKasir: {}, pengguna: [], log: [],
  trx: new Map(), exp: new Map(), versi: {}, sejak: '', since: '',
  view: '', dirty: {}, busy: new Set(), online: navigator.onLine !== false,
  antrean: [], flushing: false, syncing: false, syncTimer: null, ingat: true,
  cart: { items: [], nama: '', hp: '', diskon: 0, catatan: '', deadline: '', langsung: false, metode: 'Tunai', status: 'Lunas', dibayar: '' },
  kat: 'Semua', cariK: '', tampil: lsGet('d4_view', 'grid'), urut: lsGet('d4_urut', 'terlaris'), hal: { pesanan: 1, riwayat: 1 }, tabP: 'aktif', dPeriode: 'hari', lTab: 'ringkas',
  nota: null, detailId: '', sudahMuatLama: 0, charts: {},
  stok: { barang: [], resep: [], mutasi: [], muat: 0 }, sTab: 'barang'
};
const ADMIN = () => S.me && S.me.role === 'Admin';
const store = () => (S.ingat ? localStorage : sessionStorage);

/* ───────────── RPC: fetch → Google Apps Script (REST) ───────────── */
const API_URL = () => String((window.D4_CONFIG && window.D4_CONFIG.GAS_URL) || '').trim();
async function rpc(fn) {
  const args = Array.prototype.slice.call(arguments, 1), url = API_URL();
  if (!/^https?:\/\/\S+/.test(url) || /GANTI/.test(url)) throw new Error('URL server belum diisi. Isi GAS_URL di js/config.js.');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
  let res;
  try {
    // text/plain = "simple request": tanpa preflight CORS (Apps Script tidak mendukung OPTIONS)
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, args }), redirect: 'follow', signal: ctl.signal });
  } catch (e) { throw new Error('Tidak terhubung ke server.'); } finally { clearTimeout(t); }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('Respons server tidak valid. Pastikan deployment Web App: Execute as Me, akses Anyone.'); }
  if (j && j.error) {
    if (/^Fungsi tidak dikenal/.test(j.error)) throw new Error('Server belum diperbarui: ' + j.error + '. Tempel Kode.gs terbaru di Apps Script, lalu Deploy → Manage deployments → Edit → New version.');
    throw new Error(j.error);
  }
  const r = j ? j.result : null;
  if (r && r.success === false && r.code === 'AUTH') paksaKeluar('Sesi berakhir. Silakan masuk kembali.');
  return r || { success: false, message: 'Respons kosong.' };
}
const tkn = () => S.token;

/* ───────────── Toast, konfirmasi, modal ───────────── */
function toast(judul, pesan, jenis, aksi) {
  const el = document.createElement('div');
  el.className = 'toast ' + (jenis || 'ok');
  el.innerHTML = '<div>' + ic(jenis === 'err' ? 'alert' : jenis === 'warn' ? 'alert' : 'circle-check') + '</div><div style="flex:1;min-width:0"><div class="tt">' + esc(judul) + '</div>' + (pesan ? '<div class="tm">' + esc(pesan) + '</div>' : '') + '</div>';
  if (aksi) { const b = document.createElement('button'); b.className = 'btn btn-soft btn-sm'; b.textContent = aksi.label; b.onclick = () => { aksi.fn(); el.remove(); }; el.lastChild.appendChild(b); }
  $('toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, jenis === 'err' ? 6000 : 3200);
}
const ok = (m, p) => toast(m, p, 'ok');
const gagal = (m, p) => toast(m, p, 'err');
const buka = (id) => { const e = $(id); e.classList.add('open'); document.body.style.overflow = 'hidden'; const f = qs('input:not([type=hidden]):not([type=file]),select,textarea', e); if (f && window.innerWidth > 767 && id !== 'mNota') setTimeout(() => f.focus(), 40); };
const tutup = (id) => { const e = $(id); if (!e) return; e.classList.remove('open'); if (!qs('.ov.open') && !$('drawer').classList.contains('open')) document.body.style.overflow = ''; };
function konfirmasi(judul, pesan, tombol, bahaya) {
  return new Promise((res) => {
    $('cfJudul').textContent = judul; $('cfPesan').textContent = pesan;
    const ok1 = $('cfOk'); ok1.textContent = tombol || 'Ya, lanjutkan'; ok1.className = 'btn ' + (bahaya ? 'btn-danger' : 'btn-primary');
    const selesai = (v) => { tutup('mConfirm'); ok1.onclick = null; $('cfBatal').onclick = null; res(v); };
    ok1.onclick = () => selesai(true); $('cfBatal').onclick = () => selesai(false);
    buka('mConfirm');
  });
}
function setBtn(btn, muat, teks) {
  if (!btn) return;
  if (muat) { btn._h = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span><span>' + esc(teks || 'Memproses…') + '</span>'; }
  else { btn.disabled = false; if (btn._h != null) btn.innerHTML = btn._h; }
}
const pesanErr = (e) => (e && e.message) ? e.message : 'Terjadi kesalahan. Coba lagi.';

/* ───────────── Tema ───────────── */
function setTema(t, anim) {
  const h = document.documentElement;
  if (anim) { h.classList.add('theme-anim'); setTimeout(() => h.classList.remove('theme-anim'), 400); }
  h.setAttribute('data-theme', t); try { localStorage.setItem('d4_theme', t); } catch (e) { }
  $('btnTheme').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
  $('mmTemaT').textContent = t === 'dark' ? 'Mode terang' : 'Mode gelap';
  const m = qs('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0B1020' : '#4F46E5';
  if (S.view === 'dashboard' || S.view === 'laporan') { S.dirty[S.view] = true; renderView(S.view); }
}
const temaSekarang = () => document.documentElement.getAttribute('data-theme') || 'light';

/* ───────────── Penyimpanan lokal (stale-while-revalidate) ───────────── */
const simpanSnap = debounce(() => {
  if (!S.token) return;
  const snap = {
    me: S.me, konfig: S.konfig, layanan: S.layanan, namaKasir: S.namaKasir, pengguna: S.pengguna, versi: S.versi, stok: { barang: S.stok.barang, resep: S.stok.resep },
    sejak: S.sejak, since: S.since,
    transaksi: Array.from(S.trx.values()).filter((t) => !t._pending), pengeluaran: Array.from(S.exp.values()).filter((e) => !e._pending)
  };
  const w = store();
  if (!lsSetIn(w, 'd4_snap', snap)) { snap.transaksi = snap.transaksi.slice(0, 400); snap.pengeluaran = snap.pengeluaran.slice(0, 200); lsSetIn(w, 'd4_snap', snap); }
}, 800);
function lsSetIn(w, k, v) { try { w.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function simpanAntrean() { lsSet('d4_q', S.antrean); }
const simpanKeranjang = debounce(() => lsSet('d4_cart', S.cart), 250);

function terapkanBoot(b, lengkap) {
  S.konfig = b.konfig || S.konfig; S.layanan = b.layanan || S.layanan; S.namaKasir = b.namaKasir || S.namaKasir;
  if (b.pengguna) S.pengguna = b.pengguna; if (b.log) S.log = b.log;
  if (b.stok) { S.stok.barang = b.stok.barang || []; S.stok.resep = b.stok.resep || []; }
  S.versi = b.versi || S.versi;
  if (lengkap) {
    const pend = Array.from(S.trx.values()).filter((t) => t._pending), pe = Array.from(S.exp.values()).filter((e) => e._pending);
    S.trx = new Map(); S.exp = new Map();
    (b.transaksi || []).forEach((t) => S.trx.set(t.ID_Transaksi, t));
    (b.pengeluaran || []).forEach((e) => S.exp.set(e.ID, e));
    pend.forEach((t) => S.trx.set(t.ID_Transaksi, t)); pe.forEach((e) => S.exp.set(e.ID, e));
    S.sejak = b.sejak || S.sejak;
    S.since = b.since || (b.serverNow ? tambahHari(b.serverNow.slice(0, 10), -1) + ' 00:00:00' : S.since);
  }
}

/* ───────────── Login & sesi ───────────── */
function masukkanApp(dariSnap) {
  document.body.dataset.role = S.me.role;
  $('view-login').classList.remove('on');
  $('app').hidden = false;
  $('boot').style.display = 'none';
  const nm = S.me.nama || S.me.username;
  ['sbAvatar', 'tbAvatar', 'mmAvatar'].forEach((i) => { $(i).textContent = inisial(nm); });
  $('sbNama').textContent = nm; $('mmNama').textContent = nm; $('sbPeran').textContent = S.me.role; $('mmPeran').textContent = S.me.role + ' · @' + S.me.username;
  bangunNavMobile();
  setTema(temaSekarang());
  perbaruiChipWaktu();
  const awal = S.view && S.view !== 'login' ? S.view : 'kasir';
  S.view = ''; navigateTo(awal, true);
  refreshPesananBadge();
  mulaiSync();
  if (S.antrean.length) alirkanAntrean();
}
function simpanSesi() {
  const w = store(); const lain = S.ingat ? sessionStorage : localStorage;
  try { lain.removeItem('d4_tok'); lain.removeItem('d4_snap'); } catch (e) { }
  lsSetIn(w, 'd4_tok', S.token); lsSetIn(localStorage, 'd4_ingat', S.ingat ? 1 : 0);
  simpanSnap();
}
function bersihkanSesi() {
  ['localStorage', 'sessionStorage'].forEach((n) => { try { window[n].removeItem('d4_tok'); window[n].removeItem('d4_snap'); } catch (e) { } });
}
async function doLogin(e) {
  e.preventDefault();
  const u = $('loginUser').value.trim().toLowerCase(), p = $('loginPin').value;
  tampilGalatLogin('');
  if (!u || !p) { tampilGalatLogin('Isi username dan PIN terlebih dahulu.'); return; }
  const btn = $('loginBtn'); setBtn(btn, true, 'Memeriksa…');
  try {
    const r = await rpc('apiLogin', u, p);
    if (!r.success) { tampilGalatLogin(r.message + (r.code === 'BAD_CRED' && r.sisa <= 2 ? ' Sisa percobaan: ' + r.sisa + '.' : '')); $('loginPin').value = ''; $('loginPin').dispatchEvent(new Event('input')); $('loginPin').focus(); return; }
    S.token = r.data.token; S.me = r.data.me; S.ingat = $('swRemember').classList.contains('on');
    S.trx = new Map(); S.exp = new Map();
    terapkanBoot(r.data.boot, true);
    $('loginPin').value = ''; $('loginPin').dispatchEvent(new Event('input'));
    simpanSesi(); masukkanApp(false);
    ok('Selamat datang, ' + (S.me.nama || S.me.username) + '!', 'Siap bertransaksi.');
  } catch (err) { tampilGalatLogin('Gagal terhubung ke server. Periksa koneksi internet Anda.'); }
  finally { setBtn(btn, false); }
}
function tampilGalatLogin(t) { $('loginError').hidden = !t; $('loginErrorText').textContent = t || ''; }
function tampilLogin(pesan) {
  clearInterval(S.syncTimer); S.syncTimer = null;
  $('app').hidden = true; $('boot').style.display = 'none'; $('view-login').classList.add('on');
  document.body.dataset.role = ''; S.view = '';
  if (pesan) tampilGalatLogin(pesan);
  setTimeout(() => $('loginUser').focus(), 50);
}
function paksaKeluar(pesan) {
  if (!S.token) return;
  S.token = ''; S.me = null; bersihkanSesi();
  qsa('.ov.open').forEach((o) => o.classList.remove('open')); tutupDrawer(); document.body.style.overflow = '';
  tampilLogin(pesan);
}
async function keluar(semua) {
  const t = S.token;
  if (semua) {
    try { const r = await rpc('apiKeluarSemua', t); if (!r.success) { gagal('Gagal', r.message); return; } } catch (e) { gagal('Gagal', 'Tidak ada koneksi.'); return; }
  }
  S.token = ''; S.me = null; bersihkanSesi(); lsDel('d4_cart');
  S.cart = { items: [], nama: '', hp: '', diskon: 0, catatan: '', deadline: '', langsung: false, metode: 'Tunai', status: 'Lunas', dibayar: '' };
  qsa('.ov.open').forEach((o) => o.classList.remove('open')); tutupDrawer(); document.body.style.overflow = '';
  tampilLogin('');
}
async function mulaiDariSnapshot() {
  const w = lsGet('d4_ingat', 1) ? localStorage : sessionStorage;
  let tok = null, snap = null;
  for (const st of [localStorage, sessionStorage]) {
    try { const t = st.getItem('d4_tok'); if (t) { tok = JSON.parse(t); snap = JSON.parse(st.getItem('d4_snap') || 'null'); S.ingat = st === localStorage; break; } } catch (e) { }
  }
  S.antrean = lsGet('d4_q', []);
  const c = lsGet('d4_cart', null); if (c && Array.isArray(c.items)) S.cart = Object.assign(S.cart, c);
  if (!tok) { tampilLogin(''); return; }
  S.token = tok;
  if (snap && snap.me) {
    S.me = snap.me; terapkanBoot(snap, false);
    S.trx = new Map((snap.transaksi || []).map((t) => [t.ID_Transaksi, t])); S.exp = new Map((snap.pengeluaran || []).map((x) => [x.ID, x]));
    S.sejak = snap.sejak || ''; S.since = snap.since || '';
    S.antrean.forEach(pulihkanSementara);
    masukkanApp(true);                                  // tampil instan dari cache
  }
  try {
    const r = await rpc('apiBootstrap', tok);
    if (!r.success) { if (r.code !== 'AUTH') { if (!snap) tampilLogin(r.message); } return; }
    S.me = r.data.me; terapkanBoot(r.data.boot, true);
    simpanSnap();
    if (!snap) masukkanApp(false); else { refreshSemua(); }
  } catch (e) {
    if (!snap) tampilLogin('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    else setSync('off');
  }
}

/* ───────────── Navigasi SPA (0 ms) ───────────── */
const JUDUL = { kasir: 'Kasir', pesanan: 'Pesanan', riwayat: 'Riwayat Transaksi', pengeluaran: 'Pengeluaran', dashboard: 'Dashboard', laporan: 'Laporan', layanan: 'Kelola Layanan', stok: 'Stok & Modal', pasfoto: 'Template Pas Foto', pengguna: 'Kelola Pengguna', pengaturan: 'Pengaturan' };
const KHUSUS_ADMIN = ['dashboard', 'laporan', 'layanan', 'stok', 'pengguna', 'pengaturan'];
function navigateTo(id, paksa) {
  if (!JUDUL[id]) id = 'kasir';
  if (KHUSUS_ADMIN.indexOf(id) >= 0 && !ADMIN()) id = 'kasir';
  if (S.view === id && !paksa) return;
  qsa('.view.on').forEach((v) => v.classList.remove('on'));
  $('v-' + id).classList.add('on');
  S.view = id;
  qsa('#nav button[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === id));
  qsa('#bnav button[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === id || (b.dataset.go === 'more' && KHUSUS_MORE.indexOf(id) >= 0)));
  $('pageTitle').textContent = JUDUL[id];
  $('btnOrderBaru').hidden = id === 'kasir';
  $('btnCetakCepat').hidden = id === 'kasir';
  if (S.dirty[id] !== false) renderView(id);
  const c = qs('.content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0);
  if (id !== 'kasir') tutupKeranjang();
}
let KHUSUS_MORE = [];
function bangunNavMobile() {
  const adm = ADMIN();
  const item = (id, ikon, label) => '<button data-go="' + id + '">' + ic(ikon) + '<span>' + label + '</span>' + (id === 'pesanan' ? '<span class="nbadge zero" id="badgePesananM"></span>' : '') + '</button>';
  let h = item('kasir', 'receipt', 'Kasir') + item('pesanan', 'file', 'Pesanan') + item('riwayat', 'history', 'Riwayat');
  if (adm) { h += item('dashboard', 'dashboard', 'Dashboard'); KHUSUS_MORE = ['laporan', 'pengeluaran', 'pasfoto', 'layanan', 'stok', 'pengguna', 'pengaturan']; }
  else { h += item('pengeluaran', 'wallet', 'Biaya'); KHUSUS_MORE = ['pasfoto']; }
  h += '<button data-go="more">' + ic('more') + '<span>Lainnya</span></button>';
  $('bnav').innerHTML = h;
  const more = adm ? [['pengeluaran', 'wallet', 'Pengeluaran'], ['pasfoto', 'camera', 'Template Pas Foto'], ['laporan', 'chart', 'Laporan'], ['layanan', 'layers', 'Kelola Layanan'], ['stok', 'box', 'Stok & Modal'], ['pengguna', 'users', 'Kelola Pengguna'], ['pengaturan', 'sliders', 'Pengaturan']] : [['pasfoto', 'camera', 'Template Pas Foto']];
  more.push(['__akun', 'user', 'Akun saya']);
  $('moreList').innerHTML = more.map((m) => '<button data-go="' + m[0] + '">' + ic(m[1]) + '<span>' + m[2] + '</span></button>').join('');
  KHUSUS_MORE = KHUSUS_MORE.concat(adm ? [] : []);
}
function tutupKeranjang() { $('cart').classList.remove('open'); }
function bukaKeranjang() { $('cart').classList.add('open'); }

/* ───────────── Indikator sinkronisasi ───────────── */
function setSync(mode, n) {
  const e = $('syncState'), t = $('syncText'), l = $('loginSync');
  e.classList.remove('pending', 'off');
  if (mode === 'pending') { e.classList.add('pending'); t.textContent = n ? n + ' menunggu kirim' : 'Menyinkronkan…'; }
  else if (mode === 'off') { e.classList.add('off'); t.textContent = 'Offline'; }
  else t.textContent = 'Tersinkron';
  l.classList.toggle('off', !S.online);
  qs('span', l).textContent = S.online ? 'Online & sinkron' : 'Offline';
  $('netBanner').hidden = S.online;
}
function perbaruiStatusSync() {
  if (!S.online) setSync('off');
  else if (S.antrean.length || S.syncing) setSync('pending', S.antrean.length);
  else setSync('ok');
}
function perbaruiChipWaktu() {
  const t = sekarang(), h = Number(t.slice(11, 13));
  $('chipTanggal').textContent = fmtTgl(t, true);
  $('chipShift').textContent = h < 11 ? 'Shift Pagi' : h < 15 ? 'Shift Siang' : h < 19 ? 'Shift Sore' : 'Shift Malam';
  $('loginClock').textContent = t.slice(11, 16) + ' WIB';
}

/* ───────────── Data: gabung, sinkron, antrean offline ───────────── */
const layMap = () => { const m = {}; S.layanan.forEach((l) => { m[l.ID_Layanan] = l; }); return m; };
const lay = (id) => S.layanan.find((l) => l.ID_Layanan === id);
const semuaTrx = () => Array.from(S.trx.values()).sort((a, b) => (a.Tanggal_Jam < b.Tanggal_Jam ? 1 : a.Tanggal_Jam > b.Tanggal_Jam ? -1 : 0));
const aktif = (t) => t.Status_Transaksi !== 'Batal';
const namaKasirDari = (u) => S.namaKasir[u] || u || '—';
const sisaBayar = (t) => Math.max(0, num(t.Total) - num(t.Jumlah_Dibayar));
const ringkasItem = (t) => { const it = t.items || []; if (!it.length) return '—'; return it[0].n + (it.length > 1 ? ' +' + (it.length - 1) + ' lainnya' : ''); };
const bd = (teks, warna, titik) => '<span class="bd ' + (warna || '') + '">' + (titik ? '<span class="dot"></span>' : '') + esc(teks) + '</span>';
const badgeBayar = (t) => (aktif(t) ? bd(t.Status_Bayar, WARNA_BAYAR[t.Status_Bayar], true) : bd('Dibatalkan', 'red'));
const badgeKerja = (t) => (aktif(t) ? bd(t.Status_Pekerjaan, WARNA_KERJA[t.Status_Pekerjaan], true) : '');

function gabungData(d) {
  const refAntre = {}; S.antrean.forEach((q) => { refAntre[q.ref] = q; });
  (d.transaksi || []).forEach((t) => {
    if (S.busy.has(t.ID_Transaksi)) return;
    if (t.Client_Ref && refAntre[t.Client_Ref]) {        // jawaban simpan hilang di jaringan, tetapi server sudah menyimpan
      const q = refAntre[t.Client_Ref]; S.trx.delete(q.rec.ID_Transaksi);
      S.antrean = S.antrean.filter((x) => x !== q); simpanAntrean();
      if (S.nota && S.nota.ref === q.ref) S.nota.id = t.ID_Transaksi;
    }
    S.trx.set(t.ID_Transaksi, t);
  });
  (d.hapus || []).forEach((id) => S.trx.delete(id));
  (d.pengeluaran || []).forEach((e) => { if (e.Status === 'Dihapus') S.exp.delete(e.ID); else if (!S.busy.has(e.ID)) S.exp.set(e.ID, e); });
  if (d.layanan) S.layanan = d.layanan;
  if (d.konfig) S.konfig = d.konfig;
  if (d.namaKasir) S.namaKasir = d.namaKasir;
  if (d.pengguna) S.pengguna = d.pengguna;
  if (d.stok) { S.stok.barang = d.stok.barang || []; S.stok.resep = d.stok.resep || []; }
}
async function sinkron(manual) {
  if (!S.token || !S.online || S.syncing) { if (manual && !S.online) gagal('Offline', 'Tidak ada koneksi internet.'); return; }
  S.syncing = true; perbaruiStatusSync();
  try {
    const r = await rpc('apiSync', S.token, S.since, S.versi);
    if (r.success) {
      gabungData(r.data); S.since = r.data.sinceBerikut || S.since; S.versi = Object.assign({}, S.versi, r.data.versi || {});
      simpanSnap(); refreshSemua();
      if (manual) ok('Data diperbarui');
    } else if (manual) gagal('Gagal menyegarkan', r.message);
  } catch (e) { if (manual) gagal('Gagal menyegarkan', 'Tidak dapat terhubung ke server.'); }
  finally { S.syncing = false; perbaruiStatusSync(); }
}
let terakhirAktif = Date.now();
function mulaiSync() {
  clearInterval(S.syncTimer);
  S.syncTimer = setInterval(() => {
    perbaruiChipWaktu();
    if (document.hidden || !S.online || !S.token) return;
    if (S.antrean.length) alirkanAntrean();
    if (Date.now() - (S._sync0 || 0) >= 44000) { S._sync0 = Date.now(); sinkron(false); }
  }, 15000);
  S._sync0 = Date.now();
}

function pulihkanSementara(q) { if (q && q.rec) S.trx.set(q.rec.ID_Transaksi, q.rec); }
async function alirkanAntrean() {
  if (S.flushing || !S.antrean.length || !S.online || !S.token) return;
  S.flushing = true; perbaruiStatusSync();
  try {
    while (S.antrean.length) {
      const q = S.antrean[0]; let r;
      try { r = await rpc('apiSimpanTransaksi', S.token, q.payload); } catch (e) { break; }
      if (r.success) {
        S.trx.delete(q.rec.ID_Transaksi); S.trx.set(r.data.ID_Transaksi, r.data);
        S.antrean.shift(); simpanAntrean();
        if (S.nota && S.nota.ref === q.ref) { S.nota.id = r.data.ID_Transaksi; if ($('mNota').classList.contains('open')) renderNota(); }
        if (S.detailId === q.rec.ID_Transaksi) S.detailId = r.data.ID_Transaksi;
        simpanSnap(); refreshSemua();
      } else if (r.code === 'AUTH') { break; }
      else {
        S.antrean.shift(); simpanAntrean(); S.trx.delete(q.rec.ID_Transaksi);
        if (S.nota && S.nota.ref === q.ref) { tutup('mNota'); S.nota = null; }
        toast('Transaksi ditolak server', r.message, 'err'); refreshSemua();
      }
    }
  } finally { S.flushing = false; perbaruiStatusSync(); }
}

/* ───────────── Render: pengatur ───────────── */
const RENDER = {};
function renderView(id) { S.dirty[id] = false; if (RENDER[id]) RENDER[id](); }
let rafSemua = 0;
function refreshSemua() {
  if (rafSemua) return;
  rafSemua = requestAnimationFrame(() => {
    rafSemua = 0;
    Object.keys(JUDUL).forEach((k) => { S.dirty[k] = true; });
    if (S.view) renderView(S.view);
    refreshPesananBadge(); badgeStok();
    if ($('drawer').classList.contains('open')) renderDrawer();
    if ($('mNota').classList.contains('open') && S.nota) renderNota();
  });
}
function refreshPesananBadge() {
  let n = 0; S.trx.forEach((t) => { if (aktif(t) && (t.Status_Pekerjaan === 'Antri' || t.Status_Pekerjaan === 'Dikerjakan')) n++; });
  ['badgePesanan', 'badgePesananM'].forEach((i) => { const e = $(i); if (e) { e.textContent = n || ''; e.classList.toggle('zero', !n); } });
}
function kosong(ikon, judul, pesan, aksi) {
  return '<div class="empty"><div class="art">' + ic(ikon, 'lg') + '</div><b>' + esc(judul) + '</b><span>' + esc(pesan || '') + '</span>' + (aksi || '') + '</div>';
}
function pagerHtml(total, hal, kunci) {
  const n = Math.max(1, Math.ceil(total / PER_HAL)); if (n <= 1) return '';
  const dari = Math.max(1, Math.min(hal - 2, n - 4)), sampai = Math.min(n, dari + 4);
  let h = '<span class="small muted">' + ((hal - 1) * PER_HAL + 1) + '–' + Math.min(total, hal * PER_HAL) + ' dari ' + total + '</span><span class="sp"></span>';
  h += '<button class="btn btn-outline btn-sm btn-icon" data-pg="' + kunci + ':' + (hal - 1) + '" ' + (hal <= 1 ? 'disabled' : '') + ' aria-label="Sebelumnya">' + ic('chev-l') + '</button>';
  for (let i = dari; i <= sampai; i++) h += '<button class="pg' + (i === hal ? ' on' : '') + '" data-pg="' + kunci + ':' + i + '">' + i + '</button>';
  h += '<button class="btn btn-outline btn-sm btn-icon" data-pg="' + kunci + ':' + (hal + 1) + '" ' + (hal >= n ? 'disabled' : '') + ' aria-label="Berikutnya">' + ic('chev-r') + '</button>';
  return h;
}

/* ───────────── KASIR / POS ───────────── */
function kategoriAda() {
  const set = new Set(); S.layanan.forEach((l) => { if (l.Status_Aktif === 'Aktif') set.add(l.Kategori || 'Lainnya'); });
  const urut = (S.konfig.KATEGORI_LAYANAN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hasil = urut.filter((k) => set.has(k)); set.forEach((k) => { if (hasil.indexOf(k) < 0) hasil.push(k); });
  return hasil;
}
function renderChipsKasir() {
  const kat = kategoriAda(); if (kat.indexOf(S.kat) < 0 && S.kat !== 'Semua') S.kat = 'Semua';
  $('kChips').innerHTML = ['Semua'].concat(kat).map((k) => '<button class="chip' + (k === S.kat ? ' on' : '') + '" data-kat="' + esc(k) + '">' + esc(k) + '</button>').join('');
}
const KAT_WARNA = { 'Fotokopi & Print': ['#6366f1', '#3b82f6'], 'Cetak Foto': ['#ec4899', '#f43f5e'], 'Cetak Undangan': ['#f59e0b', '#f97316'], 'Laminating': ['#14b8a6', '#06b6d4'], 'Jasa Ketik': ['#0ea5e9', '#6366f1'], 'Jilid & Finishing': ['#8b5cf6', '#d946ef'], 'Banner & Spanduk': ['#f97316', '#ef4444'], 'Lainnya': ['#64748b', '#475569'] };
const IMG = { mem: {}, antri: [], jalan: 0 };
function gambarCache(gid) { if (IMG.mem[gid]) return IMG.mem[gid]; const c = lsGet('d4_img_' + gid, null); if (c) IMG.mem[gid] = c; return c; }
function muatGambar(gid) {
  if (!gid || IMG.mem[gid] || IMG.antri.indexOf(gid) >= 0 || IMG['x' + gid] || !S.token || !S.online) return; IMG.antri.push(gid); jalankanGambar();
}
function jalankanGambar() {
  while (IMG.jalan < 2 && IMG.antri.length) {
    const gid = IMG.antri.shift(); IMG.jalan++;
    rpc('apiAmbilFile', S.token, gid).then((r) => {
      if (r.success) { const u = 'data:' + r.data.mime + ';base64,' + r.data.b64; IMG.mem[gid] = u; if (u.length < 160000) lsSet('d4_img_' + gid, u); qsa('[data-gid="' + gid + '"]').forEach((el) => { el.innerHTML = '<img alt="" src="' + u + '">'; el.classList.add('has'); }); } else IMG['x' + gid] = 1;
    }).catch(() => { IMG['x' + gid] = 1; }).finally(() => { IMG.jalan--; jalankanGambar(); });
  }
}
function terjualPerLayanan() {
  const batas = Date.now() - 30 * 864e5, m = {};
  S.trx.forEach((t) => { if (!aktif(t)) return; const w = Date.parse(String(t.Tanggal_Jam || '').replace(' ', 'T')); if (w && w < batas) return; (t.items || []).forEach((x) => { m[x.i] = (m[x.i] || 0) + num(x.j); }); });
  return m;
}
function renderGrid() {
  const q = S.cariK.toLowerCase(); const qty = {}; S.cart.items.forEach((i) => { qty[i.id] = i.j; });
  const sold = terjualPerLayanan();
  let daftar = S.layanan.filter((l) => l.Status_Aktif === 'Aktif' && (S.kat === 'Semua' || (l.Kategori || 'Lainnya') === S.kat) && (!q || l.Nama_Layanan.toLowerCase().indexOf(q) >= 0));
  const u = S.urut || 'terlaris';
  daftar = daftar.slice().sort((a, b) => u === 'termurah' ? a.Harga - b.Harga : u === 'termahal' ? b.Harga - a.Harga : u === 'az' ? a.Nama_Layanan.localeCompare(b.Nama_Layanan) : ((sold[b.ID_Layanan] || 0) - (sold[a.ID_Layanan] || 0)) || a.Nama_Layanan.localeCompare(b.Nama_Layanan));
  const top = Object.keys(sold).sort((a, b) => sold[b] - sold[a]).slice(0, 3).filter((k) => sold[k] > 0);
  const g = $('kGrid'), list = S.tampil !== 'grid'; $('kUrut').value = u; $('shopNama').textContent = (S.konfig.NAMA_USAHA || 'Toko') + ' — Etalase Layanan';
  g.className = list ? 'svc-list' : 'shop-grid';
  qsa('#kView button').forEach((b) => b.classList.toggle('on', b.dataset.view === (list ? 'list' : 'grid')));
  if (!daftar.length) { g.innerHTML = '<div style="grid-column:1/-1">' + kosong('search', 'Layanan tidak ditemukan', S.layanan.length ? 'Coba kata kunci lain atau pilih kategori Semua.' : 'Belum ada layanan. Admin dapat menambahkannya di menu Kelola Layanan.') + '</div>'; return; }
  g.innerHTML = list ? daftar.map((l) => {
    const n = qty[l.ID_Layanan] || 0;
    return '<div class="svr' + (n ? ' in' : '') + '" data-id="' + esc(l.ID_Layanan) + '"><span class="ico">' + ic(KAT_IKON[l.Kategori] || 'tag', 'lg') + '</span>' +
      '<span class="mid"><span class="nm">' + esc(l.Nama_Layanan) + '</span><span class="sub">' + esc(l.Kategori || 'Lainnya') + ' · per ' + esc(l.Satuan) + '</span></span>' +
      '<span class="pr">' + rp(l.Harga) + '</span>' +
      (n ? '<span class="stepper"><button type="button" data-rq="-1" aria-label="Kurangi">' + ic('minus') + '</button><b class="qn">' + n + '</b><button type="button" data-rq="1" aria-label="Tambah">' + ic('plus') + '</button></span>' : '<span class="plus">' + ic('plus') + '</span>') + '</div>';
  }).join('') : daftar.map((l) => {
    const id = l.ID_Layanan, n = qty[id] || 0, w = KAT_WARNA[l.Kategori] || KAT_WARNA.Lainnya, gid = l.Gambar_ID, cache = gid ? gambarCache(gid) : null, terjual = sold[id] || 0;
    if (gid && !cache) muatGambar(gid);
    const lencana = (top.indexOf(id) >= 0 ? '<span class="shop-badge hot">Terlaris</span>' : '');
    return '<div class="svc shop-card' + (n ? ' in' : '') + '" data-id="' + esc(id) + '" tabindex="0" role="button" aria-label="Tambah ' + esc(l.Nama_Layanan) + ' ke keranjang">' +
      '<div class="shop-img' + (cache ? ' has' : '') + '"' + (gid ? ' data-gid="' + esc(gid) + '"' : '') + ' style="--g1:' + w[0] + ';--g2:' + w[1] + '">' + (cache ? '<img alt="" src="' + cache + '">' : '<span class="shop-ph">' + ic(KAT_IKON[l.Kategori] || 'tag', 'lg') + '</span>') + '</div>' + lencana + (n ? '<span class="qty">' + n + '</span>' : '') +
      '<div class="shop-body"><span class="shop-kat">' + esc(l.Kategori || 'Lainnya') + '</span><span class="shop-nm">' + esc(l.Nama_Layanan) + '</span>' +
      '<span class="shop-pr">' + rp(l.Harga) + '<small> / ' + esc(l.Satuan) + '</small></span>' + (terjual ? '<span class="shop-sold">Terjual ' + ribu(terjual) + '+ bulan ini</span>' : '<span class="shop-sold">&nbsp;</span>') + '</div>' +
      '<div class="shop-act">' + (n ? '<span class="stepper"><button type="button" data-rq="-1" aria-label="Kurangi">' + ic('minus') + '</button><b class="qn">' + n + '</b><button type="button" data-rq="1" aria-label="Tambah">' + ic('plus') + '</button></span>' : '<span class="shop-add">' + ic('plus', 'sm') + '<span>Keranjang</span></span>') + '</div></div>';
  }).join('');
}
function totals() {
  const sub = S.cart.items.reduce((a, i) => { const l = lay(i.id); return a + (l ? Math.round(l.Harga * i.j) : 0); }, 0);
  const diskon = Math.min(Math.max(0, num(S.cart.diskon)), sub);
  return { sub, diskon, total: sub - diskon };
}
function hitungBayar() {
  const c = S.cart, t = totals(), d = num(c.dibayar);
  if (c.status === 'Lunas') {
    if (c.metode === 'Tunai') { const diterima = c.dibayar === '' ? t.total : d; return { mode: 'tunai', diterima, kembali: diterima - t.total }; }
    return { mode: 'non', diterima: t.total, kembali: 0 };
  }
  if (c.status === 'DP') return { mode: 'dp', diterima: d, sisa: t.total - d };
  return { mode: 'belum', diterima: 0, sisa: t.total };
}

/* ───────────── QRIS toko ───────────── */
let qrisMuat = '';
function qrisUrl() { const id = S.konfig.QRIS_FILE_ID; if (!id) return ''; const c = lsGet('d4_qris', null); return c && c.id === id ? c.url : ''; }
async function pastikanQris() {
  const id = S.konfig.QRIS_FILE_ID; if (!id || qrisUrl() || qrisMuat === id || !S.token || !S.online) return;
  qrisMuat = id;
  try {
    const r = await rpc('apiAmbilFile', S.token, id);
    if (r.success) { lsSet('d4_qris', { id, url: 'data:' + r.data.mime + ';base64,' + r.data.b64 }); tampilQris(); renderQrisPengaturan(); }
  } catch (e) { } finally { qrisMuat = ''; }
}
function tampilQris() {
  const box = $('boxQris'); const perlu = S.cart.metode === 'QRIS' && S.cart.status !== 'Belum Lunas' && S.cart.items.length;
  box.hidden = !perlu; if (!perlu) return;
  const u = qrisUrl(), img = $('qrisImg');
  if (u) { img.src = u; img.style.display = 'block'; $('qrisInfo').textContent = 'Nominal: ' + rp(S.cart.status === 'DP' ? num(S.cart.dibayar) : totals().total); }
  else { img.style.display = 'none'; $('qrisInfo').textContent = S.konfig.QRIS_FILE_ID ? 'Memuat kode QRIS…' : 'Kode QRIS belum diunggah. Admin: menu Pengaturan.'; pastikanQris(); }
}
function renderQrisPengaturan() { const u = qrisUrl(), i = $('cfgQrisImg'); if (!i) return; i.style.display = u ? 'block' : 'none'; if (u) i.src = u; }
function bangunSegKasir() {
  $('segMetode').innerHTML = METODE.map((m) => '<button type="button" data-metode="' + m + '">' + ic(METODE_IKON[m], 'sm') + m + '</button>').join('');
  const cls = { 'Lunas': 's-lunas', 'DP': 's-dp', 'Belum Lunas': 's-belum' };
  $('segStatus').innerHTML = STATUS_BAYAR.map((m) => '<button type="button" class="' + cls[m] + '" data-status="' + m + '">' + m + '</button>').join('');
}
function renderCart() {
  const c = S.cart, t = totals();
  const jml = c.items.reduce((a, i) => a + i.j, 0);
  $('cartCount').textContent = c.items.length + ' item';
  $('cartItems').innerHTML = c.items.length ? c.items.map((i) => {
    const l = lay(i.id); if (!l) return '';
    return '<div class="ci" data-id="' + esc(i.id) + '"><div class="nm">' + esc(l.Nama_Layanan) + '</div><div class="right bold">' + rp(Math.round(l.Harga * i.j)) + '</div>' +
      '<div class="sub">' + rp(l.Harga) + ' / ' + esc(l.Satuan) + '</div><div class="ctl"><div class="stepper"><button type="button" data-q="-1" aria-label="Kurangi">' + ic('minus') + '</button><input type="number" inputmode="numeric" min="1" value="' + i.j + '" data-qty aria-label="Jumlah"><button type="button" data-q="1" aria-label="Tambah">' + ic('plus') + '</button></div>' +
      '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-del aria-label="Hapus item" style="color:var(--red)">' + ic('trash') + '</button></div></div>';
  }).join('') : '<div class="empty" style="padding:24px 8px">' + '<div class="art">' + ic('cart', 'lg') + '</div><b>Keranjang kosong</b><span>Ketuk layanan di sebelah kiri untuk menambahkan.</span></div>';
  $('cSubtotal').textContent = rp(t.sub);
  $('lineDiskon').hidden = !t.diskon; $('cDiskonTampil').textContent = '-' + rp(t.diskon);
  $('cTotal').textContent = rp(t.total);
  qsa('#segMetode button').forEach((b) => b.classList.toggle('on', b.dataset.metode === c.metode));
  qsa('#segStatus button').forEach((b) => b.classList.toggle('on', b.dataset.status === c.status));
  const p = hitungBayar();
  const tampilInput = p.mode === 'tunai' || p.mode === 'dp';
  $('boxDibayar').hidden = !tampilInput;
  $('lblDibayar').textContent = p.mode === 'dp' ? 'Nominal DP (uang muka)' : 'Nominal diterima';
  $('cDibayar').placeholder = p.mode === 'tunai' ? ribu(t.total) : '0';
  // pil nominal cepat
  let pil = [];
  if (p.mode === 'tunai' && t.total > 0) {
    const set = [t.total, Math.ceil(t.total / 10000) * 10000, Math.ceil(t.total / 50000) * 50000, Math.ceil(t.total / 100000) * 100000];
    pil = set.filter((v, i) => v >= t.total && set.indexOf(v) === i).slice(0, 4).map((v) => [v, v === t.total ? 'Uang pas' : ribu(v)]);
  } else if (p.mode === 'dp' && t.total > 0) {
    pil = [0.25, 0.5].map((f) => Math.round(t.total * f / 1000) * 1000).filter((v) => v > 0 && v < t.total).map((v) => [v, ribu(v)]);
  }
  $('quickPay').innerHTML = pil.map((x) => '<button type="button" class="pill" data-pay="' + x[0] + '">' + x[1] + '</button>').join('');
  const kb = $('boxKembali');
  if (p.mode === 'tunai') { kb.style.display = ''; kb.classList.toggle('warn', p.kembali < 0); $('lblKembali').textContent = p.kembali < 0 ? 'Kurang' : 'Kembalian'; $('cKembali').textContent = rp(Math.abs(p.kembali)); }
  else if (p.mode === 'dp') { kb.style.display = ''; kb.classList.add('warn'); $('lblKembali').textContent = 'Sisa tagihan'; $('cKembali').textContent = rp(Math.max(0, p.sisa)); }
  else if (p.mode === 'belum') { kb.style.display = ''; kb.classList.add('warn'); $('lblKembali').textContent = 'Belum dibayar'; $('cKembali').textContent = rp(t.total); }
  else kb.style.display = 'none';
  tampilQris();
  $('btnSimpan').disabled = !c.items.length;
  $('cartBar').classList.toggle('empty-c', !c.items.length);
  $('cbText').textContent = 'Keranjang (' + jml + ')'; $('cbTotal').textContent = rp(t.total);
  $('swLangsung').classList.toggle('on', !!c.langsung);
  $('cErr').textContent = '';
  renderGrid();
}
function sinkronFormKeranjang() {
  const c = S.cart;
  $('cNama').value = c.nama || ''; $('cHp').value = c.hp || ''; $('cCatatan').value = c.catatan || ''; $('cDeadline').value = c.deadline || '';
  $('cDiskon').value = c.diskon ? ribu(c.diskon) : ''; $('cDibayar').value = c.dibayar === '' ? '' : ribu(c.dibayar);
}
function tambahKeranjang(id, n) {
  const l = lay(id); if (!l) return;
  const it = S.cart.items.find((i) => i.id === id);
  if (it) it.j = Math.min(100000, it.j + (n || 1)); else S.cart.items.push({ id, j: n || 1 });
  renderCart(); simpanKeranjang();
}
function ubahQty(id, j) {
  const it = S.cart.items.find((i) => i.id === id); if (!it) return;
  if (j <= 0) S.cart.items = S.cart.items.filter((i) => i.id !== id); else it.j = Math.min(100000, Math.round(j));
  renderCart(); simpanKeranjang();
}
function resetKeranjang(tanya) {
  const lakukan = () => { S.cart = { items: [], nama: '', hp: '', diskon: 0, catatan: '', deadline: '', langsung: false, metode: 'Tunai', status: 'Lunas', dibayar: '' }; sinkronFormKeranjang(); renderCart(); simpanKeranjang(); };
  if (tanya && S.cart.items.length > 1) konfirmasi('Kosongkan keranjang?', 'Semua item dan isian pada transaksi ini akan dihapus.', 'Kosongkan', true).then((y) => { if (y) lakukan(); });
  else lakukan();
}
RENDER.kasir = function () { renderChipsKasir(); renderCart(); };

function simpanTransaksi() {
  const c = S.cart, t = totals(), p = hitungBayar(), err = $('cErr');
  if (!c.items.length) { err.textContent = 'Keranjang masih kosong.'; return; }
  if (num(c.diskon) > t.sub) { err.textContent = 'Diskon tidak boleh melebihi subtotal.'; return; }
  if (p.mode === 'tunai' && p.diterima < t.total) { err.textContent = 'Nominal diterima kurang dari total tagihan.'; $('cDibayar').focus(); return; }
  if (p.mode === 'dp' && !(p.diterima > 0)) { err.textContent = 'Isi nominal DP lebih dari 0.'; $('cDibayar').focus(); return; }
  if (c.items.some((i) => !lay(i.id))) { err.textContent = 'Ada layanan yang sudah tidak tersedia. Hapus dari keranjang.'; return; }
  const ref = 'c' + rid(), now = sekarang();
  let status = c.status, dibayar = status === 'Lunas' ? t.total : status === 'Belum Lunas' ? 0 : Math.round(p.diterima);
  if (status === 'DP' && dibayar >= t.total) { status = 'Lunas'; dibayar = t.total; }
  const items = c.items.map((i) => { const l = lay(i.id); const o = { i: l.ID_Layanan, n: l.Nama_Layanan, j: i.j, h: l.Harga, s: Math.round(l.Harga * i.j) }; if (ADMIN()) o.m = num(l.Modal); return o; });
  const payload = { clientRef: ref, nama: c.nama, hp: c.hp, items: c.items.map((i) => ({ id: i.id, jumlah: i.j })), diskon: t.diskon, metode: c.metode, statusBayar: status, dibayar, catatan: c.catatan, deadline: c.deadline, langsung: !!c.langsung };
  const rec = {
    ID_Transaksi: 'TMP-' + ref.slice(-6).toUpperCase(), Tanggal_Jam: now, Nama_Pelanggan: c.nama.trim(), No_HP: String(c.hp || '').replace(/[^\d+]/g, ''), Total: t.total, Diskon: t.diskon,
    Metode_Bayar: c.metode, Status_Bayar: status, Jumlah_Dibayar: dibayar, Status_Pekerjaan: c.langsung ? 'Diambil' : 'Antri', Kasir: S.me.username, Catatan: c.catatan.trim(),
    Link_Nota: '', Status_Transaksi: 'Aktif', Alasan_Batal: '', Deadline: (c.deadline || '').replace('T', ' '), Client_Ref: ref, Link_File: '', Updated_At: now, items, _pending: true
  };
  S.trx.set(rec.ID_Transaksi, rec);
  S.antrean.push({ ref, payload, rec }); simpanAntrean();
  S.nota = { ref, id: rec.ID_Transaksi, mode: p.mode, kembali: p.mode === 'tunai' ? p.kembali : status === 'Lunas' ? 0 : t.total - dibayar };
  resetKeranjang(false); tutupKeranjang();
  renderNota(); buka('mNota');
  refreshSemua(); perbaruiStatusSync(); alirkanAntrean();
}

/* ───────────── Nota: pratinjau, cetak, WhatsApp, PDF ───────────── */
function notaTeks(t) {
  const k = S.konfig, sisa = sisaBayar(t), it = t.items || [];
  const baris = (a, b) => '<div class="r2"><span>' + a + '</span><span>' + b + '</span></div>';
  return '<div class="c"><b>' + esc(k.NAMA_USAHA || 'D4FINDO PRINTING') + '</b><br>' + esc(k.TAGLINE || '') + '<br>' + esc(k.ALAMAT || '') + '<br>' + esc(k.TELP || '') + '</div><hr>' +
    baris('No.', '<b>' + esc(t.ID_Transaksi) + '</b>') + baris('Tgl', esc(t.Tanggal_Jam.slice(0, 16))) + baris('Kasir', esc(namaKasirDari(t.Kasir))) + baris('Pelanggan', esc(t.Nama_Pelanggan || 'Umum')) + '<hr>' +
    it.map((x) => '<div><b>' + esc(x.n) + '</b></div>' + baris(esc(x.j) + ' x ' + rp(x.h), rp(x.s))).join('') + '<hr>' +
    baris('Subtotal', rp(num(t.Total) + num(t.Diskon))) + (num(t.Diskon) ? baris('Diskon', '-' + rp(t.Diskon)) : '') + baris('<b>TOTAL</b>', '<b>' + rp(t.Total) + '</b>') +
    baris('Dibayar (' + esc(t.Metode_Bayar) + ')', rp(t.Jumlah_Dibayar)) + (sisa > 0 ? baris('Sisa', rp(sisa)) : '') +
    '<div class="c" style="margin:8px 0"><b>*** ' + (sisa > 0 ? 'BELUM LUNAS' : 'LUNAS') + ' ***</b></div>' +
    (t.Deadline ? '<div class="c">Estimasi selesai: ' + esc(fmtTgl(t.Deadline)) + '</div>' : '') +
    '<div class="c" style="margin-top:6px">' + esc(k.FOOTER_NOTA || '') + '</div>';
}
function noWa(hp) { let n = String(hp || '').replace(/[^\d]/g, ''); if (!n) return ''; if (n[0] === '0') n = '62' + n.slice(1); else if (n.slice(0, 2) !== '62') n = '62' + n; return n; }
function teksWa(t) {
  const k = S.konfig, sisa = sisaBayar(t);
  const baris = (t.items || []).map((x) => '• ' + x.n + ' (' + x.j + ' × ' + rp(x.h) + ') = ' + rp(x.s)).join('\n');
  return 'Halo' + (t.Nama_Pelanggan ? ' ' + t.Nama_Pelanggan : '') + ', terima kasih telah menggunakan ' + (k.NAMA_USAHA || 'D4FINDO PRINTING') + '.\n\nNota: ' + t.ID_Transaksi + '\nTanggal: ' + t.Tanggal_Jam.slice(0, 16) + '\n' + baris +
    '\n\nTotal: ' + rp(t.Total) + '\nDibayar: ' + rp(t.Jumlah_Dibayar) + (sisa > 0 ? '\nSisa tagihan: ' + rp(sisa) : '\nStatus: LUNAS') + (t.Deadline ? '\nEstimasi selesai: ' + fmtTgl(t.Deadline) : '') + '\n\n' + (k.FOOTER_NOTA || '');
}
function cetakNota(t) {
  const css = '@page{size:58mm auto;margin:0}body{margin:0;padding:3mm;width:52mm;font:11px/1.4 "Courier New",monospace;color:#000}.c{text-align:center}hr{border:0;border-top:1px dashed #000;margin:5px 0}.r2{display:flex;justify-content:space-between;gap:6px}';
  let f = $('printFrame'); if (f) f.remove();
  f = document.createElement('iframe'); f.id = 'printFrame'; f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  const d = f.contentWindow.document; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + notaTeks(t) + '</body></html>'); d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Cetak tidak tersedia', 'Gunakan tombol Unduh PDF lalu cetak dari file tersebut.', 'warn'); } }, 150);
}
const trxNota = () => (S.nota ? S.trx.get(S.nota.id) : null);
function renderNota() {
  const t = trxNota(); if (!t) return;
  const tmp = !!t._pending;
  $('nJudul').textContent = 'Transaksi Berhasil!';
  $('nSub').textContent = (tmp ? 'Nomor nota final menyusul… ' : '') + (tmp ? '' : t.ID_Transaksi + ' · ') + fmtTgl(t.Tanggal_Jam);
  $('nSync').className = 'bd ' + (tmp ? 'amber' : 'green'); $('nSync').innerHTML = '<span class="dot"></span>' + (tmp ? (S.online ? 'Menyimpan…' : 'Menunggu koneksi') : 'Tersimpan');
  $('nReceipt').innerHTML = notaTeks(t);
  $('nStatusBayar').className = 'bd ' + WARNA_BAYAR[t.Status_Bayar]; $('nStatusBayar').textContent = t.Status_Bayar.toUpperCase();
  $('nMetode').textContent = 'via ' + t.Metode_Bayar; $('nTotal').textContent = rp(t.Total);
  const sisa = sisaBayar(t);
  $('nLblKembali').textContent = S.nota.mode === 'tunai' ? 'KEMBALIAN' : sisa > 0 ? 'SISA TAGIHAN' : 'KEMBALIAN';
  $('nKembali').textContent = rp(S.nota.mode === 'tunai' ? Math.max(0, S.nota.kembali) : sisa);
  const wa = noWa(t.No_HP);
  $('nWa').href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(teksWa(t));
  $('nPdf').disabled = tmp; $('nFile').disabled = tmp; $('nDetail').disabled = tmp;
  const files = daftarFile(t);
  $('nFiles').innerHTML = files.map((f, i) => '<button type="button" class="file-chip" data-file="' + esc(f.id) + '" data-fn="' + esc(f.n) + '">' + ic('clip', 'sm') + esc(f.n) + '</button>').join('');
}
function daftarFile(t) { try { const a = t.Link_File ? JSON.parse(t.Link_File) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function unduhBlob(blob, nama) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function b64Blob(b64, mime) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime }); }
async function unduhPdfNota(id, btn) {
  const t = S.trx.get(id); if (!t || t._pending) { toast('Tunggu sebentar', 'Nota sedang disimpan ke server.', 'warn'); return; }
  setBtn(btn, true, 'Membuat PDF…');
  try {
    const r = await rpc('apiNotaPdf', S.token, id, true);
    if (!r.success) { gagal('Gagal membuat PDF', r.message); return; }
    unduhBlob(b64Blob(r.data.b64, 'application/pdf'), r.data.nama);
    if (r.data.Link_Nota && !t.Link_Nota) { t.Link_Nota = r.data.Link_Nota; simpanSnap(); }
    ok('PDF nota diunduh', 'Salinan juga tersimpan di folder Nota Google Drive.');
  } catch (e) { gagal('Gagal membuat PDF', 'Tidak dapat terhubung ke server.'); } finally { setBtn(btn, false); }
}
async function unggahBerkas(id, file) {
  if (!file) return;
  if (file.size > 3.6 * 1024 * 1024) { gagal('Berkas terlalu besar', 'Maksimal ±3,5 MB per berkas.'); return; }
  const t = S.trx.get(id); if (!t || t._pending) { toast('Tunggu sebentar', 'Transaksi sedang disimpan ke server.', 'warn'); return; }
  toast('Mengunggah…', file.name, 'warn');
  const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(file); });
  S.busy.add(id);
  try {
    const r = await rpc('apiUploadFile', S.token, id, file.name, file.type || 'application/octet-stream', b64);
    if (!r.success) { gagal('Gagal mengunggah', r.message); return; }
    t.Link_File = r.data.Link_File; t.Updated_At = r.data.Updated_At; ok('Berkas terlampir', file.name); simpanSnap(); refreshSemua();
  } catch (e) { gagal('Gagal mengunggah', 'Tidak dapat terhubung ke server.'); } finally { S.busy.delete(id); }
}
let pvBlob = null, pvNama = '';
async function pratinjauBerkas(fileId, nama) {
  $('pvJudul').textContent = nama || 'Pratinjau Berkas'; $('pvBody').innerHTML = '<div class="empty"><span class="spin" style="color:var(--primary)"></span><span>Memuat berkas…</span></div>'; pvBlob = null; buka('mPreview');
  try {
    const r = await rpc('apiAmbilFile', S.token, fileId);
    if (!r.success) { $('pvBody').innerHTML = kosong('alert', 'Tidak dapat memuat berkas', r.message); return; }
    pvBlob = b64Blob(r.data.b64, r.data.mime); pvNama = r.data.nama; const url = URL.createObjectURL(pvBlob);
    if (/^image\//.test(r.data.mime)) $('pvBody').innerHTML = '<img src="' + url + '" alt="' + esc(r.data.nama) + '" style="max-width:100%;max-height:70vh;border-radius:12px">';
    else if (r.data.mime === 'application/pdf') $('pvBody').innerHTML = '<iframe src="' + url + '" title="Pratinjau PDF" style="width:100%;height:70vh;border:0;border-radius:12px"></iframe>';
    else $('pvBody').innerHTML = kosong('file', 'Pratinjau tidak tersedia', 'Jenis berkas ini tidak dapat ditampilkan. Gunakan tombol Unduh.');
  } catch (e) { $('pvBody').innerHTML = kosong('alert', 'Tidak dapat memuat berkas', 'Periksa koneksi internet Anda.'); }
}

/* ───────────── Mutasi (optimistic + rollback) ───────────── */
async function ubahKerja(id, status) {
  const t = S.trx.get(id); if (!t) return;
  if (t._pending) { toast('Tunggu sebentar', 'Transaksi sedang disimpan ke server.', 'warn'); return; }
  const lama = t.Status_Pekerjaan; if (lama === status) return;
  t.Status_Pekerjaan = status; S.busy.add(id); refreshSemua();
  try {
    const r = await rpc('apiUbahStatusKerja', S.token, id, status);
    if (!r.success) { t.Status_Pekerjaan = lama; gagal('Gagal mengubah status', r.message); }
    else { t.Updated_At = r.data.Updated_At; simpanSnap(); }
  } catch (e) { t.Status_Pekerjaan = lama; gagal('Tidak terkirim', 'Periksa koneksi, lalu coba lagi.'); }
  finally { S.busy.delete(id); refreshSemua(); }
}
let bayarId = '';
function bukaBayar(id) {
  const t = S.trx.get(id); if (!t) return; if (t._pending) { toast('Tunggu sebentar', 'Transaksi sedang disimpan ke server.', 'warn'); return; }
  bayarId = id; const sisa = sisaBayar(t);
  $('yaTotal').textContent = rp(t.Total); $('yaDibayar').textContent = rp(t.Jumlah_Dibayar); $('yaSisa').textContent = rp(sisa);
  $('yaNominal').value = ribu(sisa); $('yaErr').textContent = '';
  const set = [sisa, Math.ceil(sisa / 10000) * 10000, Math.ceil(sisa / 50000) * 50000, Math.ceil(sisa / 100000) * 100000];
  $('yaQuick').innerHTML = set.filter((v, i) => v >= sisa && set.indexOf(v) === i).slice(0, 4).map((v) => '<button type="button" class="pill" data-pay="' + v + '">' + (v === sisa ? 'Lunasi ' + ribu(v) : ribu(v)) + '</button>').join('');
  buka('mBayar'); setTimeout(() => { $('yaNominal').select(); }, 60);
}
async function simpanBayar() {
  const t = S.trx.get(bayarId); if (!t) return; const nominal = num($('yaNominal').value), sisa = sisaBayar(t);
  if (!(nominal > 0)) { $('yaErr').textContent = 'Isi nominal pembayaran.'; return; }
  const masuk = Math.min(nominal, sisa), lamaDib = t.Jumlah_Dibayar, lamaSt = t.Status_Bayar;
  t.Jumlah_Dibayar = num(lamaDib) + masuk; t.Status_Bayar = t.Jumlah_Dibayar >= num(t.Total) ? 'Lunas' : 'DP';
  S.busy.add(bayarId); tutup('mBayar'); refreshSemua();
  const id = bayarId;
  try {
    const r = await rpc('apiCatatPelunasan', S.token, id, nominal);
    if (!r.success) { t.Jumlah_Dibayar = lamaDib; t.Status_Bayar = lamaSt; gagal('Pembayaran gagal dicatat', r.message); }
    else {
      t.Jumlah_Dibayar = r.data.Jumlah_Dibayar; t.Status_Bayar = r.data.Status_Bayar; t.Updated_At = r.data.Updated_At; simpanSnap();
      ok('Pembayaran dicatat', r.data.Status_Bayar === 'Lunas' ? 'Transaksi ' + id + ' LUNAS.' + (r.data.kembalian > 0 ? ' Kembalian ' + rp(r.data.kembalian) : '') : 'Sisa tagihan ' + rp(sisaBayar(t)));
    }
  } catch (e) { t.Jumlah_Dibayar = lamaDib; t.Status_Bayar = lamaSt; gagal('Tidak terkirim', 'Periksa koneksi, lalu coba lagi.'); }
  finally { S.busy.delete(id); refreshSemua(); }
}
let batalId = '';
function bukaBatal(id) { batalId = id; $('bAlasan').value = ''; $('bErr').textContent = ''; buka('mBatal'); }
async function simpanBatal() {
  const alasan = $('bAlasan').value.trim(); if (alasan.length < 3) { $('bErr').textContent = 'Alasan pembatalan wajib diisi.'; return; }
  const t = S.trx.get(batalId); if (!t) return; const id = batalId;
  const lama = { s: t.Status_Transaksi, a: t.Alasan_Batal };
  t.Status_Transaksi = 'Batal'; t.Alasan_Batal = alasan; S.busy.add(id); tutup('mBatal'); refreshSemua();
  try {
    const r = await rpc('apiBatalkanTransaksi', S.token, id, alasan);
    if (!r.success) { t.Status_Transaksi = lama.s; t.Alasan_Batal = lama.a; gagal('Gagal membatalkan', r.message); }
    else { t.Updated_At = r.data.Updated_At; simpanSnap(); ok('Transaksi dibatalkan', id); }
  } catch (e) { t.Status_Transaksi = lama.s; t.Alasan_Batal = lama.a; gagal('Tidak terkirim', 'Periksa koneksi, lalu coba lagi.'); }
  finally { S.busy.delete(id); refreshSemua(); }
}

/* ───────────── Detail transaksi (drawer) ───────────── */
function bukaDetail(id) { S.detailId = id; renderDrawer(); $('dov').classList.add('open'); $('drawer').classList.add('open'); document.body.style.overflow = 'hidden'; }
function tutupDrawer() { $('dov').classList.remove('open'); $('drawer').classList.remove('open'); if (!qs('.ov.open')) document.body.style.overflow = ''; S.detailId = ''; }
function renderDrawer() {
  const t = S.trx.get(S.detailId); if (!t) { tutupDrawer(); return; }
  const sisa = sisaBayar(t), tmp = !!t._pending, files = daftarFile(t);
  $('dtId').textContent = t.ID_Transaksi; $('dtSub').textContent = fmtTgl(t.Tanggal_Jam) + ' · ' + namaKasirDari(t.Kasir);
  let h = '<div class="row wrap">' + badgeBayar(t) + badgeKerja(t) + (tmp ? bd('Menyimpan…', 'amber') : '') + '</div>';
  if (!aktif(t)) h += '<div class="alert warn">' + ic('alert') + '<div><b>Transaksi dibatalkan.</b><br>Alasan: ' + esc(t.Alasan_Batal || '—') + '</div></div>';
  h += '<dl class="kv"><dt>Pelanggan</dt><dd>' + esc(t.Nama_Pelanggan || 'Umum') + '</dd><dt>WhatsApp</dt><dd>' + (t.No_HP ? esc(t.No_HP) : '—') + '</dd><dt>Metode</dt><dd>' + esc(t.Metode_Bayar) + '</dd><dt>Tenggat</dt><dd>' + (t.Deadline ? esc(fmtTgl(t.Deadline)) : '—') + '</dd><dt>Catatan</dt><dd>' + (t.Catatan ? esc(t.Catatan) : '—') + '</dd></dl>';
  h += '<div class="box"><div class="lbl-s mb8">RINCIAN LAYANAN</div>' + (t.items || []).map((x) => '<div class="line"><span>' + esc(x.n) + '<br><span class="small muted">' + esc(x.j) + ' × ' + rp(x.h) + '</span></span><b>' + rp(x.s) + '</b></div>').join('') +
    (num(t.Diskon) ? '<div class="line"><span class="muted">Diskon</span><b class="money-neg">-' + rp(t.Diskon) + '</b></div>' : '') +
    '<div class="line tot"><span>Total</span><span>' + rp(t.Total) + '</span></div><div class="line"><span class="muted">Dibayar</span><b>' + rp(t.Jumlah_Dibayar) + '</b></div>' + (sisa > 0 && aktif(t) ? '<div class="line"><span class="muted">Sisa tagihan</span><b class="money-neg">' + rp(sisa) + '</b></div>' : '') + '</div>';
  if (aktif(t)) h += '<div><div class="lbl-s mb8">STATUS PENGERJAAN</div><div class="seg">' + STATUS_KERJA.map((s) => '<button type="button" data-act="kerja" data-v="' + s + '" data-id="' + esc(t.ID_Transaksi) + '" class="' + (t.Status_Pekerjaan === s ? 'on' : '') + '">' + s + '</button>').join('') + '</div></div>';
  h += '<div><div class="lbl-s mb8">BERKAS PESANAN</div><div class="row wrap">' + files.map((f) => '<button type="button" class="file-chip" data-file="' + esc(f.id) + '" data-fn="' + esc(f.n) + '">' + ic('clip', 'sm') + esc(f.n) + '</button>').join('') +
    (tmp ? '' : '<button type="button" class="btn btn-outline btn-sm" data-act="upload" data-id="' + esc(t.ID_Transaksi) + '">' + ic('upload', 'sm') + '<span>Lampirkan</span></button>') + (files.length || !tmp ? '' : '<span class="muted small">Belum ada berkas</span>') + '</div></div>';
  $('dtBody').innerHTML = h;
  let f = '';
  if (aktif(t) && sisa > 0) f += '<button class="btn btn-money" data-act="bayar" data-id="' + esc(t.ID_Transaksi) + '">' + ic('banknote') + '<span>Catat Pelunasan</span></button>';
  f += '<button class="btn btn-outline" data-act="cetak" data-id="' + esc(t.ID_Transaksi) + '">' + ic('printer') + '<span>Cetak</span></button>';
  f += '<a class="btn btn-outline" target="_blank" rel="noopener noreferrer" href="https://wa.me/' + noWa(t.No_HP) + '?text=' + encodeURIComponent(teksWa(t)) + '">' + ic('msg') + '<span>WhatsApp</span></a>';
  f += '<button class="btn btn-outline" data-act="pdf" data-id="' + esc(t.ID_Transaksi) + '" ' + (tmp ? 'disabled' : '') + '>' + ic('download') + '<span>PDF</span></button>';
  if (ADMIN() && aktif(t) && !tmp) f += '<button class="btn btn-danger-o" data-act="batal" data-id="' + esc(t.ID_Transaksi) + '">' + ic('x') + '<span>Batalkan</span></button>';
  $('dtFoot').innerHTML = f;
}

/* ───────────── PESANAN ───────────── */
function filterPesanan() {
  const q = $('pSearch').value.trim().toLowerCase(), by = $('pBayar').value, per = $('pTanggal').value, h = hariIni();
  const dasar = semuaTrx().filter((t) => aktif(t) && t.Status_Pekerjaan !== 'Diambil');
  const cnt = { aktif: dasar.length, Antri: 0, Dikerjakan: 0, Selesai: 0, belum: 0 };
  dasar.forEach((t) => { cnt[t.Status_Pekerjaan]++; });
  cnt.belum = semuaTrx().filter((t) => aktif(t) && sisaBayar(t) > 0).length;
  let l = S.tabP === 'belum' ? semuaTrx().filter((t) => aktif(t) && sisaBayar(t) > 0) : S.tabP === 'aktif' ? dasar : dasar.filter((t) => t.Status_Pekerjaan === S.tabP);
  l = l.filter((t) => (!by || t.Status_Bayar === by) && (per === 'semua' || (per === 'hari' ? t.Tanggal_Jam.slice(0, 10) === h : t.Tanggal_Jam.slice(0, 10) >= tambahHari(h, -6))) &&
    (!q || (t.ID_Transaksi + ' ' + t.Nama_Pelanggan + ' ' + t.No_HP).toLowerCase().indexOf(q) >= 0));
  l.sort((a, b) => (a.Tanggal_Jam < b.Tanggal_Jam ? -1 : 1));
  return { l, cnt };
}
RENDER.pesanan = function () {
  const { l, cnt } = filterPesanan();
  const tabs = [['aktif', 'Semua aktif'], ['Antri', 'Antri'], ['Dikerjakan', 'Dikerjakan'], ['Selesai', 'Siap diambil'], ['belum', 'Belum lunas']];
  $('pTabs').innerHTML = tabs.map((x) => '<button class="chip' + (S.tabP === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + ' <span class="n">' + (cnt[x[0]] || 0) + '</span></button>').join('');
  $('pCount').textContent = l.length + ' pesanan';
  const hal = Math.min(S.hal.pesanan, Math.max(1, Math.ceil(l.length / PER_HAL))); S.hal.pesanan = hal;
  const now = sekarang().slice(0, 16);
  const maju = { Antri: ['Dikerjakan', 'Mulai kerjakan', 'zap'], Dikerjakan: ['Selesai', 'Tandai selesai', 'check'], Selesai: ['Diambil', 'Serahkan', 'arrow-r'] };
  $('pBody').innerHTML = l.slice((hal - 1) * PER_HAL, hal * PER_HAL).map((t) => {
    const telat = t.Deadline && t.Deadline.slice(0, 16) < now && t.Status_Pekerjaan !== 'Selesai';
    const m = maju[t.Status_Pekerjaan], sisa = sisaBayar(t);
    return '<tr><td data-l="Pesanan"><div class="cell-main"><button class="id-link" data-act="detail" data-id="' + esc(t.ID_Transaksi) + '">' + esc(t.ID_Transaksi) + '</button></div><div class="cell-sub">' + esc(t.Nama_Pelanggan || 'Umum') + (t.No_HP ? ' · ' + esc(t.No_HP) : '') + '</div></td>' +
      '<td data-l="Layanan"><div class="ellipsis" style="max-width:240px">' + esc(ringkasItem(t)) + '</div></td>' +
      '<td data-l="Tenggat">' + (t.Deadline ? '<span class="' + (telat ? 'money-neg bold' : '') + '">' + esc(fmtTgl(t.Deadline)) + (telat ? ' · lewat' : '') + '</span>' : '<span class="muted">—</span>') + '</td>' +
      '<td data-l="Status kerja">' + badgeKerja(t) + '</td>' +
      '<td data-l="Pembayaran">' + badgeBayar(t) + (sisa > 0 ? '<div class="cell-sub">Sisa ' + rp(sisa) + '</div>' : '') + '</td>' +
      '<td class="acts-td r" data-l="">' + (m ? '<button class="btn btn-primary btn-sm" data-act="maju" data-id="' + esc(t.ID_Transaksi) + '" data-v="' + m[0] + '">' + ic(m[2], 'sm') + '<span>' + m[1] + '</span></button> ' : '') + '<button class="btn btn-outline btn-sm" data-act="detail" data-id="' + esc(t.ID_Transaksi) + '">Detail</button></td></tr>';
  }).join('');
  $('pEmpty').innerHTML = l.length ? '' : kosong('file', 'Tidak ada pesanan di sini', 'Pesanan baru akan muncul otomatis setelah transaksi disimpan.');
  const pg = pagerHtml(l.length, hal, 'pesanan'); $('pPager').hidden = !pg; $('pPager').innerHTML = pg;
};

/* ───────────── RIWAYAT ───────────── */
function rentangPeriode(p) {
  const h = hariIni();
  if (p === 'hari') return [h, h]; if (p === 'kemarin') return [tambahHari(h, -1), tambahHari(h, -1)];
  if (p === '7') return [tambahHari(h, -6), h]; if (p === 'bulan') return [awalBulan(h), h]; return ['0000-00-00', '9999-99-99'];
}
function filterRiwayat() {
  const q = $('rSearch').value.trim().toLowerCase(), [d, s] = rentangPeriode($('rPeriode').value), st = $('rStatus').value, me = $('rMetode').value, ks = ADMIN() ? $('rKasir').value : '';
  return semuaTrx().filter((t) => { const tg = t.Tanggal_Jam.slice(0, 10); if (tg < d || tg > s) return false;
    if (st === 'Batal') { if (aktif(t)) return false; } else if (st && (!aktif(t) || t.Status_Bayar !== st)) return false;
    if (me && t.Metode_Bayar !== me) return false; if (ks && t.Kasir !== ks) return false;
    return !q || (t.ID_Transaksi + ' ' + t.Nama_Pelanggan + ' ' + t.No_HP).toLowerCase().indexOf(q) >= 0; });
}
function kartuKpi(label, nilai, ikon, warna, sub) { return '<div class="card kpi"><span class="l">' + esc(label) + '</span><span class="v">' + nilai + '</span>' + (sub ? '<span class="small muted">' + sub + '</span>' : '') + '<span class="ico ' + (warna || '') + '">' + ic(ikon) + '</span></div>'; }
RENDER.riwayat = function () {
  if (ADMIN() && !$('rKasir').options.length) $('rKasir').innerHTML = '<option value="">Semua kasir</option>' + Object.keys(S.namaKasir).map((u) => '<option value="' + esc(u) + '">' + esc(S.namaKasir[u]) + '</option>').join('');
  const l = filterRiwayat(), a = l.filter(aktif);
  const omzet = a.reduce((x, t) => x + num(t.Total), 0), piutang = a.reduce((x, t) => x + sisaBayar(t), 0);
  $('rKpi').innerHTML = kartuKpi('Transaksi', a.length, 'receipt', '', l.length - a.length ? (l.length - a.length) + ' dibatalkan' : '') + kartuKpi('Total omzet', '<span class="money-pos">' + rp(omzet) + '</span>', 'banknote', 'g') + kartuKpi('Rata-rata / nota', rp(a.length ? omzet / a.length : 0), 'up', '') + kartuKpi('Belum terbayar', '<span class="' + (piutang ? 'money-neg' : '') + '">' + rp(piutang) + '</span>', 'clock', 'a');
  const hal = Math.min(S.hal.riwayat, Math.max(1, Math.ceil(l.length / PER_HAL))); S.hal.riwayat = hal;
  $('rBody').innerHTML = l.slice((hal - 1) * PER_HAL, hal * PER_HAL).map((t) =>
    '<tr' + (aktif(t) ? '' : ' style="opacity:.6"') + '><td data-l="Nota"><button class="id-link" data-act="detail" data-id="' + esc(t.ID_Transaksi) + '">' + esc(t.ID_Transaksi) + '</button><div class="cell-sub">' + esc(fmtTgl(t.Tanggal_Jam)) + '</div></td>' +
    '<td data-l="Pelanggan"><div class="cell-main">' + esc(t.Nama_Pelanggan || 'Umum') + '</div>' + (t.No_HP ? '<div class="cell-sub">' + esc(t.No_HP) + '</div>' : '') + '</td>' +
    '<td data-l="Layanan"><div class="ellipsis" style="max-width:220px">' + esc(ringkasItem(t)) + '</div></td><td class="r" data-l="Total"><b>' + rp(t.Total) + '</b></td>' +
    '<td data-l="Metode">' + esc(t.Metode_Bayar) + '</td><td data-l="Status">' + badgeBayar(t) + '</td><td data-l="Kasir">' + esc(namaKasirDari(t.Kasir)) + '</td>' +
    '<td class="acts-td" data-l=""><button class="btn btn-outline btn-sm" data-act="detail" data-id="' + esc(t.ID_Transaksi) + '">Detail</button></td></tr>').join('');
  $('rEmpty').innerHTML = l.length ? '' : kosong('history', 'Tidak ada transaksi', 'Ubah filter periode atau status untuk melihat data lain.');
  const pg = pagerHtml(l.length, hal, 'riwayat'); $('rPager').hidden = !pg; $('rPager').innerHTML = pg;
  $('rInfo').textContent = 'Data dimuat sejak ' + fmtTgl(S.sejak, true);
};
async function muatRentang(dari, sampai, btn) {
  setBtn(btn, true, 'Memuat…');
  try {
    const r = await rpc('apiTransaksiRange', S.token, dari, sampai);
    if (!r.success) { gagal('Gagal memuat data', r.message); return false; }
    (r.data.transaksi || []).forEach((t) => { if (!S.busy.has(t.ID_Transaksi)) S.trx.set(t.ID_Transaksi, t); });
    (r.data.pengeluaran || []).forEach((e) => { if (e.Status === 'Dihapus') S.exp.delete(e.ID); else S.exp.set(e.ID, e); });
    if (dari < S.sejak) S.sejak = dari;
    simpanSnap(); refreshSemua(); return true;
  } catch (e) { gagal('Gagal memuat data', 'Tidak dapat terhubung ke server.'); return false; } finally { setBtn(btn, false); }
}
const muatLama = (btn) => muatRentang(tambahHari(S.sejak, -62), tambahHari(S.sejak, -1), btn).then((b) => { if (b) ok('Data lebih lama dimuat', 'Mulai ' + fmtTgl(S.sejak, true)); });

/* ───────────── Ekspor (SheetJS & jsPDF dimuat saat dibutuhkan) ───────────── */
const _skrip = {};
function muatSkrip(url) { if (_skrip[url]) return _skrip[url]; return (_skrip[url] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = () => { delete _skrip[url]; rej(new Error('gagal memuat ' + url)); }; document.head.appendChild(s); })); }
function unduhCsv(judul, head, rows) {
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  unduhBlob(new Blob(['﻿' + [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), judul + '.csv');
}
async function ekspor(jenis, judul, head, rows, foot) {
  const nama = judul.replace(/\s+/g, '_') + '_' + hariIni();
  if (!rows.length) { toast('Tidak ada data', 'Ubah filter terlebih dahulu.', 'warn'); return; }
  toast('Menyiapkan ' + (jenis === 'x' ? 'Excel' : 'PDF') + '…', '', 'warn');
  try {
    if (jenis === 'x') {
      await muatSkrip('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      const ws = XLSX.utils.aoa_to_sheet([head].concat(rows, foot ? [foot] : [])); ws['!cols'] = head.map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length + 2, ...rows.slice(0, 50).map((r) => String(r[i] == null ? '' : r[i]).length + 2))) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Data'); XLSX.writeFile(wb, nama + '.xlsx');
    } else {
      await muatSkrip('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'); await muatSkrip('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js');
      const doc = new window.jspdf.jsPDF({ orientation: head.length > 7 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
      doc.setFontSize(14); doc.text((S.konfig.NAMA_USAHA || 'D4FINDO PRINTING') + ' — ' + judul, 40, 40); doc.setFontSize(9); doc.setTextColor(100); doc.text('Dicetak ' + sekarang().slice(0, 16) + ' WIB oleh ' + (S.me.nama || S.me.username), 40, 56);
      doc.autoTable({ head: [head], body: rows.concat(foot ? [foot] : []), startY: 70, styles: { fontSize: 8 }, headStyles: { fillColor: [79, 70, 229] } });
      doc.save(nama + '.pdf');
    }
  } catch (e) {
    unduhCsv(nama, head, rows.concat(foot ? [foot] : [])); toast('Pustaka ekspor tidak termuat', 'Data diunduh sebagai CSV (bisa dibuka di Excel).', 'warn');
  }
}
const barisRiwayat = () => filterRiwayat().map((t) => [t.ID_Transaksi, t.Tanggal_Jam, t.Nama_Pelanggan, t.No_HP, (t.items || []).map((x) => x.n + ' x' + x.j).join('; '), num(t.Total), num(t.Diskon), num(t.Jumlah_Dibayar), sisaBayar(t), t.Metode_Bayar, aktif(t) ? t.Status_Bayar : 'Batal', t.Status_Pekerjaan, namaKasirDari(t.Kasir)]);
const headRiwayat = ['No. Nota', 'Tanggal', 'Pelanggan', 'WhatsApp', 'Layanan', 'Total', 'Diskon', 'Dibayar', 'Sisa', 'Metode', 'Status', 'Pengerjaan', 'Kasir'];

/* ───────────── PENGELUARAN ───────────── */
const kategoriExp = () => (S.konfig.KATEGORI_PENGELUARAN || 'Lainnya').split(',').map((s) => s.trim()).filter(Boolean);
RENDER.pengeluaran = function () {
  const sel = $('eBulan');
  if (!sel.options.length) { const h = hariIni(); let o = ''; for (let i = 0; i < 12; i++) { const d = new Date(h.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - i); const v = d.toISOString().slice(0, 7); o += '<option value="' + v + '">' + BULAN_PANJANG[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + '</option>'; } sel.innerHTML = o; }
  const ks = $('eKat'); const kv = ks.value; ks.innerHTML = '<option value="">Semua kategori</option>' + kategoriExp().map((k) => '<option>' + esc(k) + '</option>').join(''); ks.value = kv;
  const bln = sel.value, kat = ks.value;
  const l = Array.from(S.exp.values()).filter((e) => e.Status !== 'Dihapus' && e.Tanggal.slice(0, 7) === bln && (!kat || e.Kategori === kat)).sort((a, b) => (a.Tanggal < b.Tanggal ? 1 : -1));
  const tot = l.reduce((a, e) => a + num(e.Nominal), 0);
  $('eTotal').textContent = rp(tot); $('eSub').textContent = l.length + ' catatan' + (kat ? ' · ' + kat : '');
  $('eBody').innerHTML = l.map((e) => '<tr><td data-l="Tanggal">' + esc(fmtTgl(e.Tanggal, true)) + '</td><td data-l="Kategori">' + bd(e.Kategori, 'indigo') + '</td><td data-l="Keterangan"><div class="cell-main">' + esc(e.Keterangan) + '</div></td><td class="r" data-l="Nominal"><b class="money-neg">' + rp(e.Nominal) + '</b></td><td data-l="Dicatat oleh">' + esc(namaKasirDari(e.Dicatat_Oleh)) + '</td>' +
    '<td class="acts-td" data-l="">' + (ADMIN() && !e._pending ? '<button class="btn btn-outline btn-sm btn-icon" data-act="edit-exp" data-id="' + esc(e.ID) + '" aria-label="Ubah">' + ic('edit', 'sm') + '</button> <button class="btn btn-danger-o btn-sm btn-icon" data-act="hapus-exp" data-id="' + esc(e.ID) + '" aria-label="Hapus">' + ic('trash', 'sm') + '</button>' : (e._pending ? bd('Menyimpan…', 'amber') : '')) + '</td></tr>').join('');
  const lama = (bln + '-01') < S.sejak;
  $('eEmpty').innerHTML = l.length && !lama ? '' : (l.length ? '' : kosong('wallet', 'Belum ada pengeluaran', 'Catat biaya kertas, tinta, listrik, dan lainnya.')) + (lama ? '<div class="center" style="padding:12px"><button class="btn btn-outline btn-sm" data-act="muat-lama">Muat data bulan ini dari server</button></div>' : '');
};
function bukaExp(id) {
  const e = id ? S.exp.get(id) : null; $('mExpJudul').textContent = e ? 'Ubah Pengeluaran' : 'Tambah Pengeluaran'; $('exId').value = e ? e.ID : '';
  $('exKat').innerHTML = kategoriExp().map((k) => '<option>' + esc(k) + '</option>').join(''); $('exKat').value = e ? e.Kategori : kategoriExp()[0];
  $('exTgl').value = e ? e.Tanggal : hariIni(); $('exKet').value = e ? e.Keterangan : ''; $('exNominal').value = e ? ribu(e.Nominal) : ''; $('exErr').textContent = ''; buka('mExp');
}
async function simpanExp() {
  const o = { ID: $('exId').value, Tanggal: $('exTgl').value, Kategori: $('exKat').value, Keterangan: $('exKet').value.trim(), Nominal: num($('exNominal').value) };
  if (!o.Tanggal) { $('exErr').textContent = 'Tanggal wajib diisi.'; return; } if (!o.Keterangan) { $('exErr').textContent = 'Keterangan wajib diisi.'; return; } if (!(o.Nominal > 0)) { $('exErr').textContent = 'Nominal harus lebih dari 0.'; return; }
  const baru = !o.ID, id = o.ID || 'TMP-' + rid().slice(-6).toUpperCase(), lama = S.exp.get(id);
  S.exp.set(id, { ID: id, Tanggal: o.Tanggal, Keterangan: o.Keterangan, Kategori: o.Kategori, Nominal: o.Nominal, Dicatat_Oleh: baru ? S.me.username : lama.Dicatat_Oleh, Status: 'Aktif', Updated_At: sekarang(), _pending: true });
  S.busy.add(id); tutup('mExp'); refreshSemua();
  try {
    const r = await rpc('apiPengeluaranSimpan', S.token, o);
    if (!r.success) { if (baru) S.exp.delete(id); else S.exp.set(id, lama); gagal('Gagal menyimpan pengeluaran', r.message); }
    else { if (baru) S.exp.delete(id); S.exp.set(r.data.ID, r.data); simpanSnap(); ok('Pengeluaran tersimpan', rp(o.Nominal)); }
  } catch (e) { if (baru) S.exp.delete(id); else S.exp.set(id, lama); gagal('Tidak terkirim', 'Periksa koneksi, lalu coba lagi.'); }
  finally { S.busy.delete(id); refreshSemua(); }
}
async function hapusExp(id) {
  const e = S.exp.get(id); if (!e) return;
  if (!(await konfirmasi('Hapus pengeluaran?', e.Keterangan + ' — ' + rp(e.Nominal), 'Hapus', true))) return;
  S.exp.delete(id); S.busy.add(id); refreshSemua();
  try {
    const r = await rpc('apiPengeluaranHapus', S.token, id);
    if (!r.success) { S.exp.set(id, e); gagal('Gagal menghapus', r.message); } else { simpanSnap(); ok('Pengeluaran dihapus'); }
  } catch (x) { S.exp.set(id, e); gagal('Tidak terkirim', 'Periksa koneksi, lalu coba lagi.'); }
  finally { S.busy.delete(id); refreshSemua(); }
}

/* ───────────── Grafik (Chart.js dimuat defer; tunggu bila belum siap) ───────────── */
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function gambarChart(kunci, canvasId, cfgFn) {
  const cv = $(canvasId); if (!cv) return;
  const coba = (n) => {
    if (window.Chart) {
      if (S.charts[kunci]) S.charts[kunci].destroy();
      Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.color = cssVar('--muted') || '#64748B';
      S.charts[kunci] = new Chart(cv.getContext('2d'), cfgFn());
    } else if (n < 40) setTimeout(() => coba(n + 1), 250);
    else cv.parentNode.innerHTML = '<div class="empty"><span>Grafik tidak dapat dimuat (offline). Data tetap tersedia di tabel.</span></div>';
  };
  coba(0);
}
const sumbuOpsi = () => ({ x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true, grid: { color: cssVar('--border') || '#E2E8F0' }, ticks: { callback: (v) => (v >= 1e6 ? (v / 1e6) + ' jt' : v >= 1e3 ? (v / 1e3) + ' rb' : v) } } });
const WARNA_METODE = { Tunai: '#10B981', Transfer: '#4F46E5', QRIS: '#F59E0B' };

/* ───────────── DASHBOARD ───────────── */
function rentangDash() {
  const h = hariIni();
  if (S.dPeriode === 'hari') return { d: h, s: h, pd: tambahHari(h, -1), ps: tambahHari(h, -1), label: 'kemarin' };
  if (S.dPeriode === '7') return { d: tambahHari(h, -6), s: h, pd: tambahHari(h, -13), ps: tambahHari(h, -7), label: '7 hari sebelumnya' };
  const awal = awalBulan(h), n = Number(h.slice(8, 10)), pAwal = awalBulan(tambahHari(awal, -1));
  return { d: awal, s: h, pd: pAwal, ps: tambahHari(pAwal, n - 1), label: 'bulan lalu' };
}
const dalam = (t, d, s) => { const g = t.Tanggal_Jam.slice(0, 10); return aktif(t) && g >= d && g <= s; };
const hariDalam = (d, s) => { const out = []; for (let x = d; x <= s; x = tambahHari(x, 1)) out.push(x); return out; };
function deltaHtml(skr, lalu, label, kebalik) {
  if (!lalu && !skr) return '<span class="delta flat">—</span>'; if (!lalu) return '<span class="delta">Baru</span>';
  const p = Math.round((skr - lalu) / lalu * 100), naik = kebalik ? p < 0 : p > 0;
  return '<span class="delta ' + (p === 0 ? 'flat' : naik ? '' : 'down') + '">' + (p > 0 ? '+' : '') + p + '% vs ' + label + '</span>';
}
RENDER.dashboard = function () {
  $('dSeg').innerHTML = [['hari', 'Hari ini'], ['7', '7 hari'], ['bulan', 'Bulan ini']].map((x) => '<button data-dp="' + x[0] + '" class="' + (S.dPeriode === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('');
  const R = rentangDash(), T = semuaTrx(), A = T.filter((t) => dalam(t, R.d, R.s)), B = T.filter((t) => dalam(t, R.pd, R.ps));
  const om = A.reduce((a, t) => a + num(t.Total), 0), omB = B.reduce((a, t) => a + num(t.Total), 0);
  const ex = (d, s) => Array.from(S.exp.values()).filter((e) => e.Status !== 'Dihapus' && e.Tanggal >= d && e.Tanggal <= s && biayaOps(e)).reduce((a, e) => a + num(e.Nominal), 0);
  const exA = ex(R.d, R.s), exB = ex(R.pd, R.ps), piutang = T.filter(aktif).reduce((a, t) => a + sisaBayar(t), 0);
  const hpp = A.reduce((a, t) => a + hppTrx(t), 0), hppB = B.reduce((a, t) => a + hppTrx(t), 0), kotor = om - hpp, kotorB = omB - hppB, laba = kotor - exA, labaB = kotorB - exB;
  const ada = stokAktif();
  $('dKpi').innerHTML =
    '<div class="card kpi"><span class="l">Omzet</span><span class="v money-pos">' + rp(om) + '</span>' + deltaHtml(om, omB, R.label) + '<span class="ico g">' + ic('banknote') + '</span></div>' +
    '<div class="card kpi"><span class="l">Transaksi</span><span class="v">' + A.length + '</span>' + deltaHtml(A.length, B.length, R.label) + '<span class="ico">' + ic('receipt') + '</span></div>' +
    '<div class="card kpi"><span class="l">Modal terjual (HPP)</span><span class="v sm">' + rp(hpp) + '</span><span class="small muted">' + (ada ? 'Bahan + modal lain' : 'Atur di menu Stok & Modal') + '</span><span class="ico a">' + ic('box') + '</span></div>' +
    '<div class="card kpi"><span class="l">Laba kotor</span><span class="v sm ' + (kotor < 0 ? 'money-neg' : 'money-pos') + '">' + rp(kotor) + '</span><span class="small muted">Margin ' + (om ? Math.round(kotor / om * 100) : 0) + '%</span><span class="ico g">' + ic('up') + '</span></div>' +
    '<div class="card kpi"><span class="l">Biaya operasional</span><span class="v sm money-neg">' + rp(exA) + '</span>' + deltaHtml(exA, exB, R.label, true) + '<span class="ico r">' + ic('wallet') + '</span></div>' +
    '<div class="card kpi"><span class="l">Laba bersih</span><span class="v sm ' + (laba < 0 ? 'money-neg' : 'money-pos') + '">' + rp(laba) + '</span>' + deltaHtml(laba, labaB, R.label) + '<span class="ico g">' + ic('chart') + '</span></div>' +
    '<div class="card kpi"><span class="l">Rata-rata / nota</span><span class="v sm">' + rp(A.length ? om / A.length : 0) + '</span><span class="small muted">Nilai rata-rata tiap transaksi</span><span class="ico">' + ic('up') + '</span></div>' +
    '<div class="card kpi"><span class="l">Piutang (belum lunas)</span><span class="v sm ' + (piutang ? 'money-neg' : '') + '">' + rp(piutang) + '</span><span class="small muted">Seluruh data dimuat</span><span class="ico a">' + ic('clock') + '</span></div>';
  const tp = barangTipis();
  $('dStokBanner').innerHTML = tp.length ? '<div class="alert-stok">' + ic('alert') + '<div class="tx"><b>' + tp.length + ' barang perlu restok:</b> ' + esc(tp.slice(0, 4).map((b) => b.Nama_Barang + ' (' + fmtQty(b.Stok) + ' ' + b.Satuan + ')').join(', ')) + (tp.length > 4 ? ' dan ' + (tp.length - 4) + ' lainnya' : '') + '</div><button class="btn btn-outline btn-sm" data-go="stok">Lihat stok</button></div>' : '';
  // Tren
  let label, nilai;
  if (S.dPeriode === 'hari') { label = []; nilai = []; for (let j = 7; j <= 21; j++) { label.push(String(j).padStart(2, '0') + ':00'); nilai.push(0); } A.forEach((t) => { const j = Math.min(21, Math.max(7, Number(t.Tanggal_Jam.slice(11, 13)))); nilai[j - 7] += num(t.Total); }); $('dTrenSub').textContent = 'Per jam · hari ini'; }
  else { const hr = hariDalam(R.d, R.s); label = hr.map(fmtTglPendek); nilai = hr.map((x) => A.filter((t) => t.Tanggal_Jam.slice(0, 10) === x).reduce((a, t) => a + num(t.Total), 0)); $('dTrenSub').textContent = 'Per hari'; }
  gambarChart('omzet', 'chOmzet', () => ({ type: 'bar', data: { labels: label, datasets: [{ data: nilai, backgroundColor: '#4F46E5', borderRadius: 6, maxBarThickness: 36 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => rp(c.parsed.y) } } }, scales: sumbuOpsi() } }));
  // Metode
  const mt = {}; METODE.forEach((m) => { mt[m] = 0; }); A.forEach((t) => { mt[t.Metode_Bayar] = (mt[t.Metode_Bayar] || 0) + num(t.Total); });
  const tm = METODE.reduce((a, m) => a + mt[m], 0);
  gambarChart('metode', 'chMetode', () => ({ type: 'doughnut', data: { labels: METODE, datasets: [{ data: METODE.map((m) => mt[m]), backgroundColor: METODE.map((m) => WARNA_METODE[m]), borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.label + ': ' + rp(c.parsed) } } } } }));
  $('dMetodeLegend').innerHTML = METODE.map((m) => '<div class="li"><span class="sw" style="background:' + WARNA_METODE[m] + '"></span><span style="flex:1">' + m + '</span><b>' + rp(mt[m]) + '</b><span class="muted small" style="min-width:38px;text-align:right">' + (tm ? Math.round(mt[m] / tm * 100) : 0) + '%</span></div>').join('');
  // Layanan terlaris
  const per = {}; A.forEach((t) => (t.items || []).forEach((x) => { const o = per[x.n] || (per[x.n] = { n: x.n, om: 0, j: 0 }); o.om += num(x.s); o.j += num(x.j); }));
  const top = Object.keys(per).map((k) => per[k]).sort((a, b) => b.om - a.om).slice(0, 5), mx = top.length ? top[0].om : 1;
  $('dTop').innerHTML = top.length ? top.map((x, i) => '<div class="rw"><div class="top"><span class="bold">' + (i + 1) + '. ' + esc(x.n) + '</span><span><b class="money-pos">' + rp(x.om) + '</b> <span class="muted small">· ' + ribu(x.j) + ' unit</span></span></div><div class="bar"><i style="width:' + Math.max(3, Math.round(x.om / mx * 100)) + '%"></i></div></div>').join('') : kosong('chart', 'Belum ada penjualan', 'Data muncul setelah ada transaksi pada periode ini.');
  // Piutang
  const pl = T.filter((t) => aktif(t) && sisaBayar(t) > 0).sort((a, b) => sisaBayar(b) - sisaBayar(a));
  $('dPiutangN').textContent = pl.length + ' nota'; $('dPiutangN').className = 'bd ' + (pl.length ? 'red' : 'green');
  $('dPiutang').innerHTML = pl.length ? pl.slice(0, 5).map((t) => '<div class="piutang-item"><div style="flex:1;min-width:0"><div class="bold ellipsis">' + esc(t.Nama_Pelanggan || 'Umum') + '</div><div class="small muted">' + esc(t.ID_Transaksi) + ' · ' + esc(fmtTglPendek(t.Tanggal_Jam)) + '</div></div><b class="money-neg">' + rp(sisaBayar(t)) + '</b><button class="btn btn-outline btn-sm" data-act="detail" data-id="' + esc(t.ID_Transaksi) + '">Tagih</button></div>').join('') : kosong('circle-check', 'Tidak ada piutang', 'Semua transaksi sudah lunas. Bagus!');
  // Insight otomatis
  const ins = [];
  if (!A.length) ins.push('Belum ada transaksi pada periode ini. Data akan dianalisis otomatis begitu ada penjualan.');
  else {
    if (omB) ins.push('Omzet ' + (om >= omB ? 'naik ' : 'turun ') + Math.abs(Math.round((om - omB) / omB * 100)) + '% dibanding ' + R.label + ' (' + rp(om) + ' vs ' + rp(omB) + ').'); else ins.push('Omzet periode ini ' + rp(om) + ' dari ' + A.length + ' transaksi.');
    if (top[0]) ins.push('Layanan terlaris: ' + top[0].n + ' dengan kontribusi ' + Math.round(top[0].om / Math.max(1, om) * 100) + '% dari omzet.');
    const jam = {}; A.forEach((t) => { const j = t.Tanggal_Jam.slice(11, 13); jam[j] = (jam[j] || 0) + 1; }); const jp = Object.keys(jam).sort((a, b) => jam[b] - jam[a])[0];
    if (jp && S.dPeriode !== 'hari') ins.push('Jam tersibuk sekitar pukul ' + jp + ':00 — pastikan kasir dan stok kertas siap.');
    const nt = tm ? Math.round((mt.Transfer + mt.QRIS) / tm * 100) : 0; if (nt) ins.push(nt + '% pembayaran non-tunai (Transfer/QRIS).');
    if (hpp > 0 && kotor / Math.max(1, om) < 0.2) ins.push('Margin laba kotor hanya ' + Math.round(kotor / Math.max(1, om) * 100) + '%. Tinjau harga jual atau modal layanan di menu Stok & Modal.');
    if (laba < 0) ins.push('Biaya melebihi laba kotor pada periode ini (laba bersih ' + rp(laba) + '). Tinjau biaya terbesar di menu Pengeluaran.');
  }
  if (tp.length) ins.push(tp.length + ' barang menipis/habis (' + tp.slice(0, 3).map((b) => b.Nama_Barang).join(', ') + '). Segera restok agar layanan tidak terhenti.');
  if (pl.length) ins.push(pl.length + ' nota belum lunas dengan total ' + rp(piutang) + '. Segera tagih agar arus kas aman.');
  const jatuh = T.filter((t) => aktif(t) && t.Deadline && t.Status_Pekerjaan !== 'Selesai' && t.Status_Pekerjaan !== 'Diambil' && t.Deadline.slice(0, 16) < sekarang().slice(0, 16)).length;
  if (jatuh) ins.push(jatuh + ' pesanan melewati tenggat dan belum selesai.');
  $('dInsight').innerHTML = ins.map((x) => '<li>' + esc(x) + '</li>').join('');
};

/* ───────────── LAPORAN ───────────── */
RENDER.laporan = function () {
  if (!$('lDari').value) { $('lDari').value = awalBulan(hariIni()); $('lSampai').value = hariIni(); }
  if (!$('lKat').options.length) {
    $('lKat').innerHTML = '<option value="">Semua kategori</option>' + (S.konfig.KATEGORI_LAYANAN || '').split(',').map((s) => s.trim()).filter(Boolean).map((k) => '<option>' + esc(k) + '</option>').join('');
    $('lKasir').innerHTML = '<option value="">Semua kasir</option>' + Object.keys(S.namaKasir).map((u) => '<option value="' + esc(u) + '">' + esc(S.namaKasir[u]) + '</option>').join('');
  }
  qsa('#lTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.lTab));
  const d = $('lDari').value, s = $('lSampai').value, kat = $('lKat').value, mt = $('lMetode').value, ks = $('lKasir').value;
  $('lMuat').hidden = !(d && d < S.sejak);
  const katDari = {}; S.layanan.forEach((l) => { katDari[l.ID_Layanan] = l.Kategori || 'Lainnya'; });
  const L = semuaTrx().filter((t) => dalam(t, d, s) && (!mt || t.Metode_Bayar === mt) && (!ks || t.Kasir === ks));
  const nilaiT = (t) => (kat ? (t.items || []).filter((x) => katDari[x.i] === kat).reduce((a, x) => a + num(x.s), 0) : num(t.Total));
  const Lk = L.filter((t) => !kat || nilaiT(t) > 0);
  const expAll = Array.from(S.exp.values()).filter((e) => e.Status !== 'Dihapus' && e.Tanggal >= d && e.Tanggal <= s && biayaOps(e));
  const hppT = (t) => (t.items || []).filter((x) => !kat || katDari[x.i] === kat).reduce((a, x) => a + hppItem(x), 0);
  const hr = hariDalam(d, s).slice(0, 400);
  const rows = []; let head, foot = null, num_ = [], chart;
  const omzet = Lk.reduce((a, t) => a + nilaiT(t), 0), hppL = Lk.reduce((a, t) => a + hppT(t), 0), diterima = Lk.reduce((a, t) => a + (kat ? nilaiT(t) * (num(t.Total) ? Math.min(1, num(t.Jumlah_Dibayar) / num(t.Total)) : 0) : num(t.Jumlah_Dibayar)), 0), biaya = kat || mt || ks ? 0 : expAll.reduce((a, e) => a + num(e.Nominal), 0);
  if (S.lTab === 'layanan') {
    const per = {}; Lk.forEach((t) => (t.items || []).forEach((x) => { if (kat && katDari[x.i] !== kat) return; const o = per[x.n] || (per[x.n] = { n: x.n, k: katDari[x.i] || '—', j: 0, om: 0, mo: 0 }); o.j += num(x.j); o.om += num(x.s); o.mo += hppItem(x); }));
    const arr = Object.keys(per).map((k) => per[k]).sort((a, b) => b.om - a.om), tot = arr.reduce((a, x) => a + x.om, 0);
    head = ['Layanan', 'Kategori', 'Jumlah terjual', 'Omzet', 'Modal', 'Laba', 'Margin']; num_ = [2, 3, 4, 5];
    arr.forEach((x) => rows.push([x.n, x.k, x.j, x.om, Math.round(x.mo), Math.round(x.om - x.mo), x.om ? Math.round((x.om - x.mo) / x.om * 100) + '%' : '0%'])); const tmo = arr.reduce((a, x) => a + x.mo, 0); foot = ['TOTAL', '', arr.reduce((a, x) => a + x.j, 0), tot, Math.round(tmo), Math.round(tot - tmo), tot ? Math.round((tot - tmo) / tot * 100) + '%' : '0%'];
    const t10 = arr.slice(0, 10); chart = { type: 'bar', labels: t10.map((x) => x.n.length > 22 ? x.n.slice(0, 21) + '…' : x.n), sets: [{ label: 'Omzet', data: t10.map((x) => x.om), backgroundColor: '#4F46E5' }, { label: 'Laba', data: t10.map((x) => Math.round(x.om - x.mo)), backgroundColor: '#10B981' }], horiz: true };
  } else if (S.lTab === 'labarugi') {
    const pk = {}; expAll.forEach((e) => { pk[e.Kategori] = (pk[e.Kategori] || 0) + num(e.Nominal); }); const bk = Object.keys(pk).sort((a, b) => pk[b] - pk[a]);
    head = ['Pos', 'Keterangan', 'Nilai']; num_ = [2];
    rows.push(['Pendapatan', 'Omzet penjualan (' + Lk.length + ' transaksi)', omzet]); rows.push(['Pendapatan', 'Kas yang sudah diterima', Math.round(diterima)]); rows.push(['Pendapatan', 'Piutang belum terbayar', Math.round(omzet - diterima)]);
    rows.push(['Modal', 'Harga pokok penjualan (bahan + modal lain)', Math.round(hppL)]); const kotorL = omzet - hppL; rows.push(['Laba kotor', 'Omzet − modal terjual', Math.round(kotorL)]);
    bk.forEach((k) => rows.push(['Biaya', k, pk[k]])); const totB = kat || mt || ks ? 0 : bk.reduce((a, k) => a + pk[k], 0);
    foot = ['LABA BERSIH', 'Laba kotor − biaya operasional' + (kat || mt || ks ? ' (filter kategori/metode/kasir tidak berlaku untuk biaya)' : '') + (stokAktif() ? '; pembelian Kertas & Tinta/Toner tidak dihitung ganda' : ''), Math.round(kotorL - totB)];
    chart = { type: 'bar', labels: ['Omzet', 'Modal', 'Laba kotor', 'Biaya', 'Laba bersih'], sets: [{ label: 'Rupiah', data: [omzet, Math.round(hppL), Math.round(kotorL), totB, Math.round(kotorL - totB)], backgroundColor: ['#4F46E5', '#F59E0B', '#10B981', '#EF4444', '#0EA5E9'] }] };
  } else {
    head = ['Tanggal', 'Transaksi', 'Omzet', 'Diterima', 'Pengeluaran', 'Laba bersih']; num_ = [1, 2, 3, 4, 5];
    const O = [], B = [];
    hr.forEach((x) => { const tt = Lk.filter((t) => t.Tanggal_Jam.slice(0, 10) === x), o = tt.reduce((a, t) => a + nilaiT(t), 0), di = tt.reduce((a, t) => a + num(t.Jumlah_Dibayar), 0), b = kat || mt || ks ? 0 : expAll.filter((e) => e.Tanggal === x).reduce((a, e) => a + num(e.Nominal), 0);
      O.push(o); B.push(b); if (tt.length || b) rows.push([fmtTgl(x, true), tt.length, o, kat ? Math.round(di * (o / Math.max(1, tt.reduce((a, t) => a + num(t.Total), 0)))) : di, b, Math.round(o - tt.reduce((a, t) => a + hppT(t), 0) - b)]); });
    foot = ['TOTAL', Lk.length, omzet, Math.round(diterima), biaya, Math.round(omzet - hppL - biaya)];
    chart = { type: 'bar', labels: hr.map(fmtTglPendek), sets: S.lTab === 'ringkas' ? [{ label: 'Omzet', data: O, backgroundColor: '#4F46E5', borderRadius: 4 }] : [{ label: 'Omzet', data: O, backgroundColor: '#4F46E5', borderRadius: 4 }, { label: 'Pengeluaran', data: B, backgroundColor: '#EF4444', borderRadius: 4 }] };
    if (S.lTab === 'ringkas') { // tampilan ringkas: metrik utama saja
      head = ['Ukuran', 'Nilai']; num_ = [1]; rows.length = 0;
      rows.push(['Jumlah transaksi', Lk.length]); rows.push(['Omzet', omzet]); rows.push(['Kas diterima', Math.round(diterima)]); rows.push(['Piutang', Math.round(omzet - diterima)]);
      rows.push(['Rata-rata per nota', Lk.length ? Math.round(omzet / Lk.length) : 0]); rows.push(['Modal terjual (HPP)', Math.round(hppL)]); rows.push(['Laba kotor', Math.round(omzet - hppL)]); rows.push(['Biaya operasional', biaya]); rows.push(['Laba bersih', Math.round(omzet - hppL - biaya)]); foot = null;
    }
  }
  S.lap = { judul: 'Laporan ' + ({ ringkas: 'Ringkasan', layanan: 'Per Layanan', hari: 'Per Hari', labarugi: 'Laba Rugi' }[S.lTab]) + ' ' + d + ' s.d. ' + s, head, rows, foot };
  const sel = (c, v) => (num_.indexOf(c) >= 0 ? (typeof v === 'number' ? ribu(v) : esc(v)) : esc(v));
  const uang = (head[0] === 'Ukuran' || head[0] === 'Pos');
  $('lHead').innerHTML = '<tr>' + head.map((h, i) => '<th class="' + (num_.indexOf(i) >= 0 ? 'r' : '') + '">' + esc(h) + '</th>').join('') + '</tr>';
  const fmtSel = (i, v, r) => { if (num_.indexOf(i) < 0) return esc(v); if (typeof v !== 'number') return esc(v); const jumlahUnit = (head[i] === 'Transaksi' || head[i] === 'Jumlah terjual') || (head[0] === 'Ukuran' && r[0] === 'Jumlah transaksi'); return jumlahUnit ? ribu(v) : rp(v); };
  $('lBody').innerHTML = rows.map((r) => '<tr>' + r.map((v, i) => '<td data-l="' + esc(head[i]) + '" class="' + (num_.indexOf(i) >= 0 ? 'r' : '') + '">' + fmtSel(i, v, r) + '</td>').join('') + '</tr>').join('');
  $('lFoot').innerHTML = foot ? '<tr style="font-weight:700;background:var(--surface-2)">' + foot.map((v, i) => '<td class="' + (num_.indexOf(i) >= 0 ? 'r' : '') + '">' + fmtSel(i, v, foot) + '</td>').join('') + '</tr>' : '';
  $('lEmpty').innerHTML = rows.length ? '' : kosong('chart', 'Tidak ada data', 'Ubah rentang tanggal atau filter lalu klik Terapkan.');
  gambarChart('laporan', 'chLaporan', () => ({ type: 'bar', data: { labels: chart.labels, datasets: chart.sets }, options: { indexAxis: chart.horiz ? 'y' : 'x', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: chart.sets.length > 1 }, tooltip: { callbacks: { label: (c) => (c.dataset.label ? c.dataset.label + ': ' : '') + rp(chart.horiz ? c.parsed.x : c.parsed.y) } } }, scales: chart.horiz ? { x: sumbuOpsi().y, y: { grid: { display: false } } } : sumbuOpsi() } }));
  void sel; void uang;
};

/* ───────────── KELOLA LAYANAN ───────────── */
RENDER.layanan = function () {
  const kat = $('yKat'), kv = kat.value; kat.innerHTML = '<option value="">Semua kategori</option>' + Array.from(new Set(S.layanan.map((l) => l.Kategori || 'Lainnya'))).map((k) => '<option>' + esc(k) + '</option>').join(''); kat.value = kv;
  const q = $('yCari').value.trim().toLowerCase(), st = $('yStatus').value, k = kat.value;
  const l = S.layanan.filter((x) => (!q || x.Nama_Layanan.toLowerCase().indexOf(q) >= 0) && (!k || x.Kategori === k) && (!st || x.Status_Aktif === st));
  const aktifN = S.layanan.filter((x) => x.Status_Aktif === 'Aktif').length;
  $('yKpi').innerHTML = kartuKpi('Total layanan', S.layanan.length, 'layers') + kartuKpi('Aktif', aktifN, 'circle-check', 'g') + kartuKpi('Nonaktif', S.layanan.length - aktifN, 'clock', 'a') + kartuKpi('Kategori', new Set(S.layanan.map((x) => x.Kategori)).size, 'tag');
  $('yBody').innerHTML = l.map((x) => '<tr><td data-l="Layanan"><div class="row"><span class="ico-sm" style="color:var(--primary-x)">' + ic(KAT_IKON[x.Kategori] || 'tag') + '</span><div class="cell-main">' + esc(x.Nama_Layanan) + '</div></div></td><td data-l="Kategori">' + bd(x.Kategori, 'indigo') + '</td><td data-l="Satuan">' + esc(x.Satuan) + '</td><td class="r" data-l="Harga"><b>' + rp(x.Harga) + '</b></td><td data-l="Status">' + bd(x.Status_Aktif, x.Status_Aktif === 'Aktif' ? 'green' : '', true) + '</td>' +
    '<td class="acts-td" data-l=""><button class="btn btn-outline btn-sm" data-act="edit-lay" data-id="' + esc(x.ID_Layanan) + '">' + ic('edit', 'sm') + '<span>Ubah</span></button> <button class="btn btn-outline btn-sm btn-icon btn-hapus" data-act="hapus-lay" data-id="' + esc(x.ID_Layanan) + '" aria-label="Hapus layanan" title="Hapus">' + ic('trash', 'sm') + '</button></td></tr>').join('');
  $('yEmpty').innerHTML = l.length ? '' : kosong('layers', 'Layanan tidak ditemukan', 'Tambahkan layanan baru atau ubah filter.');
};
function bukaLayanan(id) {
  const l = id ? lay(id) : null; $('mLayananJudul').textContent = l ? 'Ubah Layanan' : 'Tambah Layanan'; $('lyId').value = l ? l.ID_Layanan : '';
  const kats = (S.konfig.KATEGORI_LAYANAN || '').split(',').map((s) => s.trim()).filter(Boolean); if (l && kats.indexOf(l.Kategori) < 0) kats.push(l.Kategori);
  $('lyKat').innerHTML = kats.map((k) => '<option>' + esc(k) + '</option>').join(''); $('lyKat').value = l ? l.Kategori : kats[0];
  $('lyNama').value = l ? l.Nama_Layanan : ''; $('lySatuan').value = l ? l.Satuan : 'lembar'; if (l && $('lySatuan').value !== l.Satuan) { $('lySatuan').insertAdjacentHTML('beforeend', '<option>' + esc(l.Satuan) + '</option>'); $('lySatuan').value = l.Satuan; }
  $('lyHarga').value = l ? ribu(l.Harga) : ''; $('lyAktif').classList.toggle('on', l ? l.Status_Aktif === 'Aktif' : true); $('lyErr').textContent = ''; FOTO_LY = { baru: null, hapus: false }; tampilFotoLy(l && l.Gambar_ID ? gambarCache(l.Gambar_ID) : null); if (l && l.Gambar_ID && !gambarCache(l.Gambar_ID)) muatGambar(l.Gambar_ID); buka('mLayanan');
}
let FOTO_LY = { baru: null, hapus: false };
function tampilFotoLy(u) { const im = $('lyFotoImg'); if (u) { im.src = u; im.hidden = false; $('lyFotoKosong').hidden = true; } else { im.removeAttribute('src'); im.hidden = true; $('lyFotoKosong').hidden = false; } }
function kecilkanFoto(file, maks) {
  return new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, maks / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(url); const u = c.toDataURL('image/jpeg', 0.82); res({ url: u, mime: 'image/jpeg', b64: u.split(',')[1] }); }; im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Foto tidak dapat dibuka')); }; im.src = url; });
}
async function simpanLayanan() {
  const o = { ID_Layanan: $('lyId').value, Nama_Layanan: $('lyNama').value.trim(), Kategori: $('lyKat').value, Satuan: $('lySatuan').value, Harga: num($('lyHarga').value), Status_Aktif: $('lyAktif').classList.contains('on') ? 'Aktif' : 'Nonaktif' };
  if (!o.Nama_Layanan) { $('lyErr').textContent = 'Nama layanan wajib diisi.'; return; } if (!(o.Harga >= 0) || $('lyHarga').value === '') { $('lyErr').textContent = 'Harga wajib diisi.'; return; }
  const btn = $('lyOk'); setBtn(btn, true, 'Menyimpan…');
  try {
    const r = await rpc('apiLayananSimpan', S.token, o);
    if (!r.success) { $('lyErr').textContent = r.message; return; }
    let data = r.data;
    if (FOTO_LY.baru || (FOTO_LY.hapus && data.Gambar_ID)) { try { const rf = await rpc('apiLayananFoto', S.token, data.ID_Layanan, FOTO_LY.baru ? FOTO_LY.baru.mime : '', FOTO_LY.baru ? FOTO_LY.baru.b64 : ''); if (rf.success) { data = rf.data; if (FOTO_LY.baru && data.Gambar_ID) { IMG.mem[data.Gambar_ID] = FOTO_LY.baru.url; lsSet('d4_img_' + data.Gambar_ID, FOTO_LY.baru.url); } } else gagal('Foto belum tersimpan', rf.message); } catch (e) { gagal('Foto belum tersimpan', typeof pesanGalat === 'function' ? pesanGalat(e) : 'Coba lagi.'); } }
    const i = S.layanan.findIndex((x) => x.ID_Layanan === data.ID_Layanan); if (i >= 0) S.layanan[i] = data; else S.layanan.push(data); r.data = data;
    tutup('mLayanan'); ok('Layanan tersimpan', r.data.Nama_Layanan); simpanSnap(); refreshSemua();
  } catch (e) { $('lyErr').textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
}

/* ───────────── KELOLA PENGGUNA ───────────── */
const WARNA_AKSI = { LOGIN: 'green', LOGIN_GAGAL: 'amber', LOGIN_TERKUNCI: 'red', BATAL_TRX: 'red', PIN_RESET: 'amber' };
RENDER.pengguna = function () {
  const P = S.pengguna, adm = P.filter((u) => u.Peran === 'Admin').length;
  $('uKpi').innerHTML = kartuKpi('Total akun', P.length, 'users') + kartuKpi('Admin', adm, 'shield', 'g') + kartuKpi('Karyawan', P.length - adm, 'user') + kartuKpi('Nonaktif', P.filter((u) => u.Status_Aktif !== 'Aktif').length, 'lock', 'a');
  $('uBody').innerHTML = P.map((u) => '<tr><td data-l="Akun"><div class="row"><div class="avatar" style="width:36px;height:36px">' + esc(inisial(u.Nama)) + '</div><div><div class="cell-main">' + esc(u.Nama) + (u.Username === S.me.username ? ' <span class="muted small">(Anda)</span>' : '') + '</div><div class="cell-sub">@' + esc(u.Username) + '</div></div></div></td><td data-l="Peran">' + bd(u.Peran, u.Peran === 'Admin' ? 'indigo' : 'blue') + '</td><td data-l="Status">' + bd(u.Status_Aktif, u.Status_Aktif === 'Aktif' ? 'green' : '', true) + '</td><td class="acts-td" data-l=""><button class="btn btn-outline btn-sm" data-act="edit-user" data-id="' + esc(u.Username) + '">' + ic('edit', 'sm') + '<span>Ubah / Reset PIN</span></button></td></tr>').join('');
  renderLog();
};
function renderLog() { $('uLog').innerHTML = (S.log || []).map((x) => '<tr><td data-l="Waktu" class="mono small">' + esc(String(x.Waktu).slice(0, 19)) + '</td><td data-l="Pengguna">@' + esc(x.Username) + '</td><td data-l="Aksi">' + bd(x.Aksi, WARNA_AKSI[x.Aksi] || '') + '</td><td data-l="Detail" class="small">' + esc(x.Detail) + '</td></tr>').join('') || '<tr><td colspan="4" class="muted center">Belum ada aktivitas.</td></tr>'; }
function bukaUser(u) {
  const x = u ? S.pengguna.find((p) => p.Username === u) : null; $('mUserJudul').textContent = x ? 'Ubah Akun Staf' : 'Tambah Akun Staf'; $('usEdit').value = x ? x.Username : '';
  $('usName').value = x ? x.Username : ''; $('usName').disabled = !!x; $('usNama').value = x ? x.Nama : ''; $('usPeran').value = x ? x.Peran : 'Karyawan'; $('usPin').value = '';
  $('usPinLbl').innerHTML = x ? 'PIN baru (kosongkan bila tidak diganti)' : 'PIN 6 digit <b>*</b>'; $('usAktif').classList.toggle('on', x ? x.Status_Aktif === 'Aktif' : true); $('usErr').textContent = ''; buka('mUser');
}
async function simpanUser() {
  const o = { Username: $('usName').value.trim().toLowerCase(), Nama: $('usNama').value.trim(), Peran: $('usPeran').value, PIN: $('usPin').value.trim(), Status_Aktif: $('usAktif').classList.contains('on') ? 'Aktif' : 'Nonaktif' };
  if (!o.Username || !o.Nama) { $('usErr').textContent = 'Username dan nama wajib diisi.'; return; }
  if (o.PIN && !/^\d{6}$/.test(o.PIN)) { $('usErr').textContent = 'PIN harus 6 digit angka.'; return; }
  const btn = $('usOk'); setBtn(btn, true, 'Menyimpan…');
  try {
    const r = await rpc('apiPenggunaSimpan', S.token, o);
    if (!r.success) { $('usErr').textContent = r.message; return; }
    const i = S.pengguna.findIndex((x) => x.Username === r.data.Username); if (i >= 0) S.pengguna[i] = r.data; else S.pengguna.push(r.data);
    S.namaKasir[r.data.Username] = r.data.Nama; tutup('mUser'); ok('Akun tersimpan', '@' + r.data.Username + (o.PIN ? ' · PIN diperbarui' : '')); simpanSnap(); refreshSemua(); muatLog();
  } catch (e) { $('usErr').textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
}
async function muatLog() { try { const r = await rpc('apiLogAktivitas', S.token); if (r.success) { S.log = r.data; renderLog(); } } catch (e) { } }

/* ───────────── PENGATURAN ───────────── */
RENDER.pengaturan = function () {
  qsa('[data-cfg]').forEach((i) => { i.value = S.konfig[i.dataset.cfg] || ''; });
  $('swArsip').classList.toggle('on', S.konfig.NOTA_ARSIP_OTOMATIS !== 'tidak');
  renderQrisPengaturan(); pastikanQris();
};
async function simpanPengaturan() {
  const o = {}; qsa('[data-cfg]').forEach((i) => { o[i.dataset.cfg] = i.value.trim(); }); o.NOTA_ARSIP_OTOMATIS = $('swArsip').classList.contains('on') ? 'ya' : 'tidak';
  const btn = $('cfgSimpan'); setBtn(btn, true, 'Menyimpan…');
  try { const r = await rpc('apiPengaturanSimpan', S.token, o); if (!r.success) gagal('Gagal menyimpan', r.message); else { S.konfig = r.data; ok('Pengaturan disimpan'); simpanSnap(); refreshSemua(); } }
  catch (e) { gagal('Tidak terkirim', 'Periksa koneksi.'); } finally { setBtn(btn, false); }
}

/* ───────────── LABA / MODAL (helper dipakai Dashboard & Laporan) ───────────── */
const stokAktif = () => S.stok.barang.length > 0;
const BIAYA_BAHAN = ['Kertas', 'Tinta/Toner'];
// Pembelian bahan yang sudah dilacak lewat stok tidak dihitung lagi sebagai biaya (modal sudah masuk HPP)
const biayaOps = (e) => !(stokAktif() && BIAYA_BAHAN.indexOf(e.Kategori) >= 0);
const hppItem = (x) => num(x.m) * num(x.j);
const hppTrx = (t) => (t.items || []).reduce((a, x) => a + hppItem(x), 0);
const fmtQty = (n) => { const r = Math.round(num(n) * 1000) / 1000, p = String(Math.abs(r)).split('.'); return (r < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+$)/g, '.') + (p[1] ? ',' + p[1] : ''); };
const rpd = (n) => 'Rp ' + fmtQty(Math.round(num(n) * 100) / 100);
const statusStok = (b) => (b.Stok <= 0 ? 'out' : (b.Stok_Min > 0 && b.Stok <= b.Stok_Min) ? 'low' : 'ok');
const barangMap = () => { const m = {}; S.stok.barang.forEach((b) => { m[b.ID_Barang] = b; }); return m; };
const barangTipis = () => S.stok.barang.filter((b) => b.Status_Aktif === 'Aktif' && statusStok(b) !== 'ok');
function badgeStok() {
  const e = $('badgeStok'); if (!e) return;
  const n = ADMIN() ? barangTipis().length : 0; e.textContent = n || ''; e.classList.toggle('zero', !n);
}

/* ───────────── STOK & MODAL ───────────── */
async function muatStok(paksa) {
  if (!ADMIN() || !S.token || !S.online) return;
  if (!paksa && Date.now() - S.stok.muat < 60000) return;
  S.stok.muat = Date.now();
  try {
    const r = await rpc('apiStokData', S.token);
    if (r.success) { S.stok.barang = r.data.barang; S.stok.resep = r.data.resep; S.stok.mutasi = r.data.mutasi || []; if (r.data.layanan) S.layanan = r.data.layanan; if (S.view === 'stok') renderView('stok'); }
  } catch (e) { S.stok.muat = 0; }
}
function terapkanHasilStok(d) {
  if (!d) return;
  if (d.barang) S.stok.barang = d.barang; if (d.resep) S.stok.resep = d.resep; if (d.layanan) S.layanan = d.layanan;
  S.stok.muat = 0; simpanSnap(); refreshSemua(); muatStok(true);
}
RENDER.stok = function () {
  const B = S.stok.barang, tipis = barangTipis();
  const nilai = B.reduce((a, b) => a + Math.max(0, b.Stok) * b.Harga_Beli, 0);
  const L = S.layanan.filter((l) => l.Status_Aktif === 'Aktif' && l.Harga > 0), mg = L.length ? L.reduce((a, l) => a + (l.Harga - num(l.Modal)) / l.Harga, 0) / L.length : 0;
  $('sKpi').innerHTML = kartuKpi('Nilai stok', rp(nilai), 'wallet', 'g', 'Harga beli × sisa stok') + kartuKpi('Jenis barang', B.length, 'box') +
    kartuKpi('Perlu restok', tipis.length, 'alert', tipis.length ? 'r' : 'g', tipis.length ? 'Menipis atau habis' : 'Semua stok aman') + kartuKpi('Rata-rata margin', Math.round(mg * 100) + '%', 'up', 'g', 'Layanan aktif');
  qsa('#sTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.sTab));
  $('sPanelBarang').hidden = S.sTab !== 'barang'; $('sPanelModal').hidden = S.sTab !== 'modal'; $('sPanelMutasi').hidden = S.sTab !== 'mutasi';
  // Stok barang
  const q = $('sCari').value.trim().toLowerCase(), f = $('sFilter').value;
  const daftar = B.filter((b) => (!q || b.Nama_Barang.toLowerCase().indexOf(q) >= 0) && (!f || (f === 'tipis' ? b.Status_Aktif === 'Aktif' && statusStok(b) !== 'ok' : b.Status_Aktif === f)))
    .sort((a, b) => ({ out: 0, low: 1, ok: 2 }[statusStok(a)] - { out: 0, low: 1, ok: 2 }[statusStok(b)]) || a.Nama_Barang.localeCompare(b.Nama_Barang));
  $('sBody').innerHTML = daftar.map((b) => {
    const st = statusStok(b), ref = b.Stok_Min > 0 ? b.Stok_Min * 3 : Math.max(b.Stok, 1), pct = Math.max(3, Math.min(100, Math.round(Math.max(0, b.Stok) / ref * 100)));
    return '<tr><td data-l="Barang"><div class="cell-main">' + esc(b.Nama_Barang) + '</div><div class="cell-sub">' + (b.Status_Aktif !== 'Aktif' ? bd('Nonaktif', '', true) : st === 'out' ? bd('Habis', 'red', true) : st === 'low' ? bd('Menipis', 'amber', true) : bd('Aman', 'green', true)) + '</div></td>' +
      '<td data-l="Kategori">' + bd(b.Kategori || '—', 'indigo') + '</td>' +
      '<td class="r" data-l="Stok"><div class="stok-bar ' + st + '"><div class="trk"><i style="width:' + pct + '%"></i></div><b class="' + (st === 'out' ? 'money-neg' : '') + '">' + fmtQty(b.Stok) + '</b> <span class="muted small">' + esc(b.Satuan) + '</span></div></td>' +
      '<td class="r" data-l="Batas min.">' + fmtQty(b.Stok_Min) + '</td><td class="r" data-l="Harga beli">' + rpd(b.Harga_Beli) + '</td><td class="r" data-l="Nilai stok"><b>' + rp(Math.max(0, b.Stok) * b.Harga_Beli) + '</b></td>' +
      '<td class="acts-td" data-l=""><div class="row" style="gap:6px;justify-content:flex-end;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-act="stok-in" data-id="' + esc(b.ID_Barang) + '">' + ic('plus', 'sm') + '<span>Restok</span></button><button class="btn btn-outline btn-sm" data-act="stok-opname" data-id="' + esc(b.ID_Barang) + '"><span>Hitung ulang</span></button><button class="btn btn-outline btn-sm btn-icon" data-act="edit-brg" data-id="' + esc(b.ID_Barang) + '" aria-label="Ubah barang">' + ic('edit', 'sm') + '</button><button class="btn btn-outline btn-sm btn-icon btn-hapus" data-act="hapus-brg" data-id="' + esc(b.ID_Barang) + '" aria-label="Hapus barang" title="Hapus">' + ic('trash', 'sm') + '</button></div></td></tr>';
  }).join('');
  $('sEmpty').innerHTML = daftar.length ? '' : kosong('box', B.length ? 'Barang tidak ditemukan' : 'Belum ada barang', B.length ? 'Ubah kata kunci atau filter.' : 'Klik Tambah Barang untuk mencatat kertas, tinta, plastik laminating, dll.');
  // Modal & margin
  const bm = barangMap(), bahan = {};
  S.stok.resep.forEach((r) => { bahan[r.ID_Layanan] = (bahan[r.ID_Layanan] || 0) + r.Qty * ((bm[r.ID_Barang] || {}).Harga_Beli || 0); });
  const LL = S.layanan.slice().sort((a, b) => (a.Kategori || '').localeCompare(b.Kategori || '') || a.Nama_Layanan.localeCompare(b.Nama_Layanan));
  $('mBody').innerHTML = LL.map((l) => {
    const mb = bahan[l.ID_Layanan] || 0, lain = num(l.Modal_Lain), total = num(l.Modal), laba = l.Harga - total, m = l.Harga > 0 ? laba / l.Harga : 0, kls = !total ? 'mid' : m >= 0.4 ? 'hi' : m >= 0.2 ? 'mid' : 'lo';
    return '<tr><td data-l="Layanan"><div class="cell-main">' + esc(l.Nama_Layanan) + '</div><div class="cell-sub">' + esc(l.Kategori) + ' · per ' + esc(l.Satuan) + (l.Status_Aktif !== 'Aktif' ? ' · nonaktif' : '') + '</div></td>' +
      '<td class="r" data-l="Harga jual"><b>' + rp(l.Harga) + '</b></td><td class="r" data-l="Modal bahan">' + rpd(mb) + '</td><td class="r" data-l="Modal lain">' + rpd(lain) + '</td><td class="r" data-l="Modal total"><b>' + rpd(total) + '</b></td>' +
      '<td class="r" data-l="Laba / satuan"><b class="' + (laba < 0 ? 'money-neg' : 'money-pos') + '">' + rpd(laba) + '</b></td><td class="r" data-l="Margin"><span class="mg-pill ' + kls + '">' + (total ? Math.round(m * 100) + '%' : 'n/a') + '</span></td>' +
      '<td class="acts-td" data-l=""><button class="btn btn-outline btn-sm" data-act="edit-resep" data-id="' + esc(l.ID_Layanan) + '">' + ic('edit', 'sm') + '<span>Atur modal</span></button> <button class="btn btn-outline btn-sm btn-icon btn-hapus" data-act="hapus-lay" data-id="' + esc(l.ID_Layanan) + '" aria-label="Hapus layanan" title="Hapus">' + ic('trash', 'sm') + '</button></td></tr>';
  }).join('');
  $('mEmpty').innerHTML = LL.length ? '' : kosong('layers', 'Belum ada layanan', 'Tambahkan layanan di menu Kelola Layanan.');
  // Riwayat mutasi
  const nm = bm, warna = { Masuk: 'green', Keluar: 'red', Retur: 'blue', Koreksi: 'amber' };
  $('sMutBody').innerHTML = S.stok.mutasi.map((x) => { const b = nm[x.ID_Barang] || {}; return '<tr><td data-l="Waktu" class="mono small">' + esc(String(x.Waktu).slice(0, 16)) + '</td><td data-l="Barang">' + esc(b.Nama_Barang || x.ID_Barang) + '</td><td data-l="Jenis">' + bd(x.Jenis, warna[x.Jenis] || '') + '</td><td class="r" data-l="Jumlah"><b class="' + (num(x.Qty) < 0 ? 'money-neg' : 'money-pos') + '">' + (num(x.Qty) > 0 ? '+' : '') + fmtQty(x.Qty) + '</b> <span class="muted small">' + esc(b.Satuan || '') + '</span></td><td data-l="Referensi" class="small mono">' + esc(x.Ref || '—') + '</td><td data-l="Oleh">' + esc(x.Oleh) + '</td><td data-l="Catatan" class="small">' + esc(x.Catatan) + '</td></tr>'; }).join('');
  $('sMutEmpty').innerHTML = S.stok.mutasi.length ? '' : kosong('history', 'Belum ada riwayat', 'Pergerakan stok (restok, penjualan, koreksi) tampil di sini.');
  badgeStok(); muatStok(false);
};

function bukaBarang(id) {
  const b = id ? S.stok.barang.find((x) => x.ID_Barang === id) : null;
  $('mBarangJudul').textContent = b ? 'Ubah Barang' : 'Tambah Barang'; $('bgId').value = b ? b.ID_Barang : '';
  $('bgNama').value = b ? b.Nama_Barang : ''; $('bgKat').value = b ? b.Kategori : ''; $('bgSat').value = b ? b.Satuan : 'lembar';
  $('bgKatList').innerHTML = Array.from(new Set(S.stok.barang.map((x) => x.Kategori).filter(Boolean))).map((k) => '<option>' + esc(k) + '</option>').join('');
  $('bgStokBox').hidden = !!b; $('bgStok').value = '0'; $('bgMin').value = b ? b.Stok_Min : 0; $('bgBeli').value = b ? b.Harga_Beli : '';
  $('bgAktif').classList.toggle('on', b ? b.Status_Aktif === 'Aktif' : true); $('bgErr').textContent = ''; buka('mBarang');
}
async function simpanBarang() {
  const dec = (v) => num(String(v).replace(',', '.'));
  const o = { ID_Barang: $('bgId').value, Nama_Barang: $('bgNama').value.trim(), Kategori: $('bgKat').value.trim(), Satuan: $('bgSat').value.trim(), Stok: dec($('bgStok').value), Stok_Min: dec($('bgMin').value), Harga_Beli: dec($('bgBeli').value), Status_Aktif: $('bgAktif').classList.contains('on') ? 'Aktif' : 'Nonaktif' };
  if (!o.Nama_Barang) { $('bgErr').textContent = 'Nama barang wajib diisi.'; return; }
  if ($('bgBeli').value === '' || !(o.Harga_Beli >= 0)) { $('bgErr').textContent = 'Harga beli per satuan wajib diisi (boleh 0).'; return; }
  const btn = $('bgOk'); setBtn(btn, true, 'Menyimpan…');
  try {
    const r = await rpc('apiBarangSimpan', S.token, o);
    if (!r.success) { $('bgErr').textContent = r.message; return; }
    tutup('mBarang'); ok('Barang tersimpan', o.Nama_Barang); terapkanHasilStok(r.data);
  } catch (e) { $('bgErr').textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
}
function bukaStokIn(id, jenis) {
  const b = S.stok.barang.find((x) => x.ID_Barang === id); if (!b) return;
  const masuk = jenis === 'Masuk';
  $('siId').value = id; $('siJenis').value = jenis; $('siJudul').textContent = (masuk ? 'Restok — ' : 'Hitung Ulang Stok — ') + b.Nama_Barang;
  $('siInfo').innerHTML = 'Stok tercatat saat ini: <b>' + fmtQty(b.Stok) + ' ' + esc(b.Satuan) + '</b> · Harga beli ' + rpd(b.Harga_Beli) + ' / ' + esc(b.Satuan);
  $('siQtyLbl').textContent = masuk ? 'Jumlah masuk (' + b.Satuan + ')' : 'Stok hasil hitung fisik (' + b.Satuan + ')';
  $('siQty').value = masuk ? '' : b.Stok; $('siTotal').value = ''; $('siCat').value = ''; $('siBeliBox').hidden = !masuk; $('siErr').textContent = ''; $('siHarga').textContent = 'Isi agar harga beli per satuan diperbarui (rata-rata bergerak).'; buka('mStokIn');
}
async function simpanStokIn() {
  const jenis = $('siJenis').value, qty = num(String($('siQty').value).replace(',', '.'));
  if ($('siQty').value === '' || !(qty >= 0) || (jenis === 'Masuk' && !(qty > 0))) { $('siErr').textContent = jenis === 'Masuk' ? 'Isi jumlah masuk lebih dari 0.' : 'Isi stok hasil hitung fisik.'; return; }
  const btn = $('siOk'); setBtn(btn, true, 'Menyimpan…');
  try {
    const r = await rpc('apiStokMutasi', S.token, { ID_Barang: $('siId').value, jenis, qty, totalBeli: num($('siTotal').value), catatan: $('siCat').value.trim() });
    if (!r.success) { $('siErr').textContent = r.message; return; }
    tutup('mStokIn'); ok(jenis === 'Masuk' ? 'Stok bertambah' : 'Stok dikoreksi'); terapkanHasilStok(r.data);
  } catch (e) { $('siErr').textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
}
// Modal layanan (resep)
const RS = { id: '', rows: [] };
function bukaResep(id) {
  const l = lay(id); if (!l) return;
  RS.id = id; RS.rows = S.stok.resep.filter((r) => r.ID_Layanan === id).map((r) => ({ id: r.ID_Barang, qty: String(r.Qty).replace('.', ',') }));
  $('rsId').value = id; $('rsJudul').textContent = 'Atur Modal — ' + l.Nama_Layanan; $('rsInfo').innerHTML = 'Harga jual <b>' + rp(l.Harga) + '</b> per ' + esc(l.Satuan) + '. Isi bahan yang terpakai untuk <b>1 ' + esc(l.Satuan) + '</b>.';
  $('rsLain').value = l.Modal_Lain ? String(l.Modal_Lain).replace('.', ',') : ''; $('rsErr').textContent = ''; renderResep(); buka('mResep');
}
function renderResep() {
  const aktifB = S.stok.barang.filter((b) => b.Status_Aktif === 'Aktif' || RS.rows.some((r) => r.id === b.ID_Barang));
  $('rsBahan').innerHTML = RS.rows.length ? RS.rows.map((r, i) => '<div class="rs-row"><select class="select" data-rs="id" data-i="' + i + '">' + aktifB.map((b) => '<option value="' + esc(b.ID_Barang) + '"' + (b.ID_Barang === r.id ? ' selected' : '') + '>' + esc(b.Nama_Barang) + ' (' + esc(b.Satuan) + ')</option>').join('') + '</select><input class="input" inputmode="decimal" data-rs="qty" data-i="' + i + '" value="' + esc(r.qty) + '" placeholder="Qty" aria-label="Jumlah per satuan"><button class="btn btn-outline btn-icon btn-sm" data-rs="del" data-i="' + i + '" aria-label="Hapus bahan">' + ic('trash', 'sm') + '</button></div>').join('') : '<div class="small muted" style="margin-bottom:8px">Belum ada bahan. Boleh dikosongkan bila layanan hanya punya modal lain (mis. jasa ketik).</div>';
  hitungResep();
}
function hitungResep() {
  const l = lay(RS.id), bm = barangMap(), dec = (v) => num(String(v).replace(',', '.'));
  const bahan = RS.rows.reduce((a, r) => a + dec(r.qty) * ((bm[r.id] || {}).Harga_Beli || 0), 0), lain = dec($('rsLain').value), total = bahan + lain, laba = (l ? l.Harga : 0) - total, m = l && l.Harga > 0 ? Math.round(laba / l.Harga * 100) : 0;
  $('rsRingkas').innerHTML = '<div class="tt"><span>Modal bahan</span><b>' + rpd(bahan) + '</b></div><div class="tt"><span>Modal lain</span><b>' + rpd(lain) + '</b></div><div class="tt big"><span>Modal total / satuan</span><b>' + rpd(total) + '</b></div><div class="tt"><span>Laba / satuan</span><b class="' + (laba < 0 ? 'money-neg' : 'money-pos') + '">' + rpd(laba) + ' (' + m + '%)</b></div>';
}
async function simpanResep() {
  const dec = (v) => num(String(v).replace(',', '.'));
  const items = RS.rows.map((r) => ({ id: r.id, qty: dec(r.qty) })).filter((r) => r.id && r.qty > 0);
  const btn = $('rsOk'); setBtn(btn, true, 'Menyimpan…');
  try {
    const r = await rpc('apiResepSimpan', S.token, { ID_Layanan: RS.id, Modal_Lain: dec($('rsLain').value), items });
    if (!r.success) { $('rsErr').textContent = r.message; return; }
    tutup('mResep'); ok('Modal layanan tersimpan'); terapkanHasilStok(r.data);
  } catch (e) { $('rsErr').textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
}
function ikatStok() {
  $('sTambah').addEventListener('click', () => bukaBarang(''));
  $('bgOk').addEventListener('click', simpanBarang); $('bgAktifRow').addEventListener('click', () => $('bgAktif').classList.toggle('on'));
  $('siOk').addEventListener('click', simpanStokIn); pasangUang($('siTotal'));
  $('sTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { S.sTab = b.dataset.tab; renderView('stok'); } });
  $('sCari').addEventListener('input', debounce(() => renderView('stok'), 120)); $('sFilter').addEventListener('change', () => renderView('stok'));
  $('rsTambahBahan').addEventListener('click', () => { const pakai = new Set(RS.rows.map((r) => r.id)), b = S.stok.barang.find((x) => x.Status_Aktif === 'Aktif' && !pakai.has(x.ID_Barang)); if (!b) { $('rsErr').textContent = 'Semua barang aktif sudah ditambahkan. Tambah barang baru di menu Stok.'; return; } $('rsErr').textContent = ''; RS.rows.push({ id: b.ID_Barang, qty: '1' }); renderResep(); });
  $('rsBahan').addEventListener('change', (e) => { const t = e.target; if (t.dataset.rs === 'id') { RS.rows[Number(t.dataset.i)].id = t.value; hitungResep(); } });
  $('rsBahan').addEventListener('input', (e) => { const t = e.target; if (t.dataset.rs === 'qty') { RS.rows[Number(t.dataset.i)].qty = t.value; hitungResep(); } });
  $('rsBahan').addEventListener('click', (e) => { const t = e.target.closest('[data-rs="del"]'); if (t) { RS.rows.splice(Number(t.dataset.i), 1); renderResep(); } });
  $('rsLain').addEventListener('input', hitungResep); $('rsOk').addEventListener('click', simpanResep);
}

/* ───────────── TEMPLATE PAS FOTO (seluruhnya di perangkat; foto tidak dikirim ke server) ───────────── */

const pesanGalat = (e) => { const m = String((e && e.message) || e || ''); if (/function not found|is not a function|belum ada/i.test(m)) return 'Server belum diperbarui (' + m + '). Tempel Kode.gs terbaru di Apps Script lalu Deploy → New version.'; return m && !/^Tidak terhubung/.test(m) ? m : 'Periksa koneksi, lalu coba lagi.'; };
async function hapusLayanan(id, btn) {
  const l = S.layanan.find((x) => x.ID_Layanan === id); if (!l) return;
  if (!(await konfirmasi('Hapus layanan?', '“' + l.Nama_Layanan + '” akan dihapus permanen beserta resep modalnya. Riwayat transaksi lama tetap aman. Jika hanya ingin menyembunyikan dari kasir, pilih Ubah → Nonaktif.', 'Hapus', true))) return;
  setBtn(btn, true, ''); let r;
  try { r = await rpc('apiLayananHapus', S.token, id); } catch (e) { console.error(e); setBtn(btn, false); gagal('Gagal menghapus', pesanGalat(e)); return; }
  setBtn(btn, false);
  if (!r || !r.success) { gagal('Gagal menghapus', (r && r.message) || 'Server tidak merespons.'); return; }
  try {
    const d = r.data || {};
    if (Array.isArray(d.layanan)) S.layanan = d.layanan; else S.layanan = S.layanan.filter((x) => x.ID_Layanan !== id);
    if (S.stok) { if (Array.isArray(d.barang)) S.stok.barang = d.barang; if (Array.isArray(d.resep)) S.stok.resep = d.resep; }
    if (S.cart && Array.isArray(S.cart.items)) S.cart.items = S.cart.items.filter((c) => c.id !== id);
    try { simpanSnap(); } catch (e) { }
    refreshSemua();
  } catch (e) { console.error(e); S.layanan = (S.layanan || []).filter((x) => x.ID_Layanan !== id); try { refreshSemua(); } catch (x) { } }
  ok('Layanan dihapus', l.Nama_Layanan);
}
async function hapusBarang(id, btn) {
  const b = S.stok.barang.find((x) => x.ID_Barang === id); if (!b) return;
  const pakai = S.stok.resep.filter((r) => r.ID_Barang === id).length;
  if (!(await konfirmasi('Hapus barang?', '“' + b.Nama_Barang + '” akan dihapus permanen' + (pakai ? ' dan dilepas dari ' + pakai + ' resep layanan (modal layanan tersebut dihitung ulang)' : '') + '. Riwayat mutasi stok tetap tersimpan. Jika hanya tidak dipakai lagi, pilih Ubah → Nonaktif.', 'Hapus', true))) return;
  setBtn(btn, true, ''); let r;
  try { r = await rpc('apiBarangHapus', S.token, id); } catch (e) { console.error(e); setBtn(btn, false); gagal('Gagal menghapus', pesanGalat(e)); return; }
  setBtn(btn, false);
  if (!r || !r.success) { gagal('Gagal menghapus', (r && r.message) || 'Server tidak merespons.'); return; }
  try { terapkanHasilStok(r.data); } catch (e) { console.error(e); S.stok.barang = S.stok.barang.filter((x) => x.ID_Barang !== id); try { refreshSemua(); } catch (x) { } }
  ok('Barang dihapus', b.Nama_Barang);
}
const PF = { fotos: [], fi: 0, tajam: 55, dpi: 300, items: [{ u: '3x4', w: 3, h: 4, n: 0, f: 0 }], aktif: 0, warna: '#D32F2F', kertas: '4R', garis: true, raf: 0, drag: null, mode: null, brush: 30, banding: false, cur: null };
const FT = () => PF.fotos[PF.fi] || null;
window.__D4 = { PF, FT, rpc };
let _fid = 0;
const fotoBaru = (c, nama) => ({ id: ++_fid, nama, src: c, srcP: null, keyed: null, keyedP: null, cache: {}, ganti: true, tol: 38, tepi: 0, zoom: 1, x: 0, y: 0, terang: 100, kontras: 100, halus: 0, cerah: 0, sat: 100, hangat: 0, bw: false, preset: 'asli', strokes: [], ai: null, aiState: '', tf: null, bus: 'asli', busWarna: '#1b1b1f', busDasiW: '#B71C1C', dasi: true, busDy: 0, busS: 100, pl: null, pm: null });
const PF_BUSANA = { 'jas-hitam': { t: 'jas', c: '#1b1b1f', tie: '#B71C1C', dasi: true }, 'jas-navy': { t: 'jas', c: '#1d2b53', tie: '#8B1A1A', dasi: true }, 'jas-abu': { t: 'jas', c: '#4b5563', tie: '#1E3A8A', dasi: true }, 'kemeja-putih': { t: 'kemeja', c: '#f8fafc', tie: '#1E3A8A', dasi: false }, 'kemeja-biru': { t: 'kemeja', c: '#9CC3E6', tie: '#1E3A8A', dasi: false }, sd: { t: 'seragam', c: '#ffffff', tie: '#C62828', dasi: true }, smp: { t: 'seragam', c: '#ffffff', tie: '#1E3A8A', dasi: true }, sma: { t: 'seragam', c: '#ffffff', tie: '#6B7280', dasi: true } };
const PF_PRESET = { asli: { n: 'Asli', halus: 0, cerah: 0, sat: 100, hangat: 0, bw: false }, natural: { n: 'Natural', halus: 35, cerah: 25, sat: 102, hangat: 4, bw: false }, cantik: { n: 'Cantik', halus: 65, cerah: 45, sat: 106, hangat: 8, bw: false }, glamor: { n: 'Glamor', halus: 85, cerah: 65, sat: 110, hangat: 10, bw: false }, hangat: { n: 'Hangat', halus: 30, cerah: 20, sat: 105, hangat: 28, bw: false }, sejuk: { n: 'Sejuk', halus: 30, cerah: 20, sat: 100, hangat: -22, bw: false }, bw: { n: 'Hitam putih', halus: 40, cerah: 20, sat: 100, hangat: 0, bw: true } };
const KERTAS_MM = { '2R': [63.5, 88.9], '3R': [88.9, 127], '4R': [101.6, 152.4], '5R': [127, 177.8], '6R': [152.4, 203.2], '8R': [203.2, 254], 'S8R': [203.2, 304.8], '10R': [254, 304.8], 'A4': [210, 297] };
const mmPx = (mm, dpi) => Math.round(mm / 25.4 * dpi);
let _cid = 0;
const idKanvas = (c) => c._id || (c._id = ++_cid);
function kanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
// Perkecil bertahap (÷2 berulang) agar hasil tajam dan tanpa aliasing
function skalaBertahap(im, tw, th) {
  tw = Math.max(1, Math.round(tw)); th = Math.max(1, Math.round(th)); let c = im;
  while (c.width / 2 >= tw && c.height / 2 >= th) { const n = kanvas(c.width / 2, c.height / 2), g = n.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; }
  if (c.width !== tw || c.height !== th) { const n = kanvas(tw, th), g = n.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, tw, th); c = n; }
  return c;
}
function muatFoto(file) {
  return new Promise((res) => {
    if (!file) return res();
    if (!/^image\//.test(file.type)) { gagal('Berkas bukan gambar', 'Pilih berkas JPG atau PNG.'); return res(); }
    if (PF.fotos.length >= 8) { gagal('Maksimal 8 foto', 'Hapus salah satu foto terlebih dahulu.'); return res(); }
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const mx = 2000, k = Math.min(1, mx / Math.max(im.naturalWidth, im.naturalHeight)), c = kanvas(im.naturalWidth * k, im.naturalHeight * k), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const f = fotoBaru(c, file.name), s2 = Math.min(1, 900 / Math.max(c.width, c.height)); f.srcP = skalaBertahap(c, c.width * s2, c.height * s2);
      const pertama = !PF.fotos.length; PF.fotos.push(f); PF.fi = PF.fotos.length - 1;
      if (!pertama) { const a = PF.items[Math.min(PF.aktif, PF.items.length - 1)]; if (PF.items.length < 6) { PF.items.push({ u: a.u, w: a.w, h: a.h, n: 4, f: PF.fi }); PF.aktif = PF.items.length - 1; } }
      else PF.items.forEach((it) => { it.f = 0; });
      ['pfCetak', 'pfUnduh', 'pfKasir'].forEach((i) => { $(i).disabled = false; }); $('pfHint').hidden = true;
      renderFotosPf(); renderItemsPf(); sinkronUi(); hitungLatar(f); gambarPf(); res();
    };
    im.onerror = () => { URL.revokeObjectURL(url); gagal('Foto tidak dapat dibuka', 'Coba berkas lain.'); res(); };
    im.src = url;
  });
}

/* ── Hapus latar (tanpa AI/server): model warna latar dari tepi foto + sebaran terbatas tepi + penghalusan guided-filter + dekontaminasi warna tepi ── */
function boxF(a, W, H, r) {
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const b = y * W; let s = 0; for (let i = 0; i <= Math.min(r, W - 1); i++) s += a[b + i];
    for (let x = 0; x < W; x++) { t[b + x] = s / (Math.min(W - 1, x + r) - Math.max(0, x - r) + 1); if (x + r + 1 < W) s += a[b + x + r + 1]; if (x - r >= 0) s -= a[b + x - r]; }
  }
  const cs = new Float64Array(W); for (let y = 0; y <= Math.min(r, H - 1); y++) for (let x = 0; x < W; x++) cs[x] += t[y * W + x];
  for (let y = 0; y < H; y++) {
    const c = Math.min(H - 1, y + r) - Math.max(0, y - r) + 1, b = y * W; for (let x = 0; x < W; x++) o[b + x] = cs[x] / c;
    if (y + r + 1 < H) { const q = (y + r + 1) * W; for (let x = 0; x < W; x++) cs[x] += t[q + x]; }
    if (y - r >= 0) { const q = (y - r) * W; for (let x = 0; x < W; x++) cs[x] -= t[q + x]; }
  }
  return o;
}
function guided(I, p, W, H, r, eps) {
  const N = W * H, mI = boxF(I, W, H, r), mp = boxF(p, W, H, r), Ip = new Float32Array(N), II = new Float32Array(N);
  for (let i = 0; i < N; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const cIp = boxF(Ip, W, H, r), cII = boxF(II, W, H, r), A = Ip, B = II;
  for (let i = 0; i < N; i++) { const v = cII[i] - mI[i] * mI[i], a = (cIp[i] - mI[i] * mp[i]) / (v + eps); A[i] = a; B[i] = mp[i] - a * mI[i]; }
  const mA = boxF(A, W, H, r), mB = boxF(B, W, H, r), q = new Float32Array(N);
  for (let i = 0; i < N; i++) q[i] = mA[i] * I[i] + mB[i];
  return q;
}
function heurDasar(ld, lw, lh, tol) {
  const N = lw * lh;
  // 1. Contoh warna latar dari tepi atas/samping, dikelompokkan (k-means) → beberapa warna latar (termasuk bercak terang)
  const S = [];
  for (let y = 0; y < lh; y += 2) { const yn = y / lh; for (let x = 0; x < lw; x += 2) { const xn = x / lw; if (yn < 0.28 || (yn < 0.85 && (xn < 0.1 || xn > 0.9)) || (yn < 0.6 && (xn < 0.2 || xn > 0.8))) { const i = (y * lw + x) * 4; S.push(ld[i], ld[i + 1], ld[i + 2]); } } }
  const n = S.length / 3; if (n < 20) return null;
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => (S[3 * a] + S[3 * a + 1] + S[3 * a + 2]) - (S[3 * b] + S[3 * b + 1] + S[3 * b + 2]));
  const K = 6; let cen = []; for (let j = 0; j < K; j++) { const s = idx[Math.floor((j + 0.5) / K * n)]; cen.push([S[3 * s], S[3 * s + 1], S[3 * s + 2]]); }
  let cnt = new Array(K).fill(0), sq = new Array(K).fill(0);
  for (let it = 0; it < 10; it++) {
    const sum = cen.map(() => [0, 0, 0]); cnt = new Array(K).fill(0); sq = new Array(K).fill(0);
    for (let i = 0; i < n; i++) { let bj = 0, bd = 1e9; for (let j = 0; j < K; j++) { const dr = S[3 * i] - cen[j][0], dg = S[3 * i + 1] - cen[j][1], db = S[3 * i + 2] - cen[j][2], d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; bj = j; } } cnt[bj]++; sq[bj] += bd; sum[bj][0] += S[3 * i]; sum[bj][1] += S[3 * i + 1]; sum[bj][2] += S[3 * i + 2]; }
    cen = cen.map((c, j) => (cnt[j] ? [sum[j][0] / cnt[j], sum[j][1] / cnt[j], sum[j][2] / cnt[j]] : c));
  }
  let dom = 0; for (let j = 1; j < K; j++) if (cnt[j] > cnt[dom]) dom = j;
  // buang kelompok kecil, hampir hitam (rambut/bayangan), atau jauh dari warna latar utama (kulit/rambut yang ikut tercontoh)
  let cl = []; for (let j = 0; j < K; j++) {
    if (j !== dom && (cnt[j] < 0.025 * n || (cen[j][0] + cen[j][1] + cen[j][2]) / 3 < 55 || Math.hypot(cen[j][0] - cen[dom][0], cen[j][1] - cen[dom][1], cen[j][2] - cen[dom][2]) > 175)) continue;
    cl.push({ c: cen[j], thr: tol * 0.9 + Math.sqrt(sq[j] / cnt[j]) * 1.2 });
  }
  // 2. Piksel mirip latar + zona terlindungi (wajah) agar tidak ikut terhapus
  const like = new Uint8Array(N), prot = new Uint8Array(N);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const p = y * lw + x, i = p * 4, ex = (x / lw - 0.5) / 0.1, ey = (y / lh - 0.48) / 0.15; if (ex * ex + ey * ey <= 1) prot[p] = 1;
    for (let j = 0; j < cl.length; j++) { const dr = ld[i] - cl[j].c[0], dg = ld[i + 1] - cl[j].c[1], db = ld[i + 2] - cl[j].c[2]; if (dr * dr + dg * dg + db * db <= cl[j].thr * cl[j].thr) { like[p] = 1; break; } }
  }
  // 3. Sebar dari tepi: lewati piksel mirip latar, atau perubahan warna halus (bercak/cahaya); berhenti di tepi tegas (rambut, baju, kulit)
  const bg = new Uint8Array(N), st = new Int32Array(N); let sp = 0; const stp2 = Math.pow(Math.max(5, tol * 0.3), 2), capJ = (i) => { let m = 1e9; for (let j = 0; j < cl.length; j++) { const dr = ld[i] - cl[j].c[0], dg = ld[i + 1] - cl[j].c[1], db = ld[i + 2] - cl[j].c[2], d = Math.sqrt(dr * dr + dg * dg + db * db) / cl[j].thr; if (d < m) m = d; } return m; };
  const seed = (x, y) => { const p = y * lw + x; if (!bg[p] && like[p] && !prot[p]) { bg[p] = 1; st[sp++] = p; } };
  for (let x = 0; x < lw; x++) { seed(x, 0); seed(x, lh - 1); } for (let y = 0; y < lh; y++) { seed(0, y); seed(lw - 1, y); }
  const lanjut = (p, q) => { if (bg[q] || prot[q]) return; let ok_ = like[q] === 1; if (!ok_) { const a = p * 4, b = q * 4, dr = ld[a] - ld[b], dg = ld[a + 1] - ld[b + 1], db = ld[a + 2] - ld[b + 2]; ok_ = dr * dr + dg * dg + db * db <= stp2 && capJ(b) <= 2.1; } if (ok_) { bg[q] = 1; st[sp++] = q; } };
  while (sp) { const p = st[--sp], x = p % lw, y = (p - x) / lw; if (x > 0) lanjut(p, p - 1); if (x < lw - 1) lanjut(p, p + 1); if (y > 0) lanjut(p, p - lw); if (y < lh - 1) lanjut(p, p + lw); }
  // 4. Pertahankan hanya satu gumpalan subjek (yang memuat pusat wajah); sisanya dianggap latar
  const lab = new Int32Array(N); let best = 0, bestN = 0, nl = 0, pusat = 0;
  const pc = Math.round(lh * 0.48) * lw + Math.round(lw * 0.5);
  for (let s0 = 0; s0 < N; s0++) {
    if (bg[s0] || lab[s0]) continue; nl++; let c = 0; sp = 0; st[sp++] = s0; lab[s0] = nl;
    while (sp) { const p = st[--sp], x = p % lw; c++; const nb = [x > 0 ? p - 1 : -1, x < lw - 1 ? p + 1 : -1, p >= lw ? p - lw : -1, p + lw < N ? p + lw : -1]; for (let t = 0; t < 4; t++) { const q = nb[t]; if (q >= 0 && !bg[q] && !lab[q]) { lab[q] = nl; st[sp++] = q; } } }
    if (c > bestN) { bestN = c; best = nl; }
  }
  pusat = lab[pc] || 0; const pilih = pusat || best;
  if (!pilih || bestN < N * 0.03) return null;
  const A0 = new Float32Array(N); for (let i = 0; i < N; i++) A0[i] = lab[i] === pilih ? 1 : 0;
  const A1 = boxF(A0, lw, lh, 1);
  return { A1, lab, pilih, bg };
}
function sampelAi(ai, lw, lh) {
  const o = new Float32Array(lw * lh), aw = ai.w, ah = ai.h, d = ai.data;
  for (let y = 0; y < lh; y++) {
    const fy = Math.max(0, Math.min(ah - 1, (y + 0.5) / lh * ah - 0.5)), y0 = Math.floor(fy), y1 = Math.min(ah - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < lw; x++) {
      const fx = Math.max(0, Math.min(aw - 1, (x + 0.5) / lw * aw - 0.5)), x0 = Math.floor(fx), x1 = Math.min(aw - 1, x0 + 1), wx = fx - x0;
      const v = (d[y0 * aw + x0] * (1 - wx) + d[y0 * aw + x1] * wx) * (1 - wy) + (d[y1 * aw + x0] * (1 - wx) + d[y1 * aw + x1] * wx) * wy;
      o[y * lw + x] = v < 0.2 ? 0 : v > 0.8 ? 1 : (v - 0.2) / 0.6;
    }
  }
  return o;
}
function potongLatar(src, tol, ai, tepi) {
  const W = src.width, H = src.height, k = Math.min(1, 480 / Math.max(W, H)), lw = Math.max(16, Math.round(W * k)), lh = Math.max(16, Math.round(H * k)), N = lw * lh;
  const lc = skalaBertahap(src, lw, lh), ld = lc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, lw, lh).data;
  let A1, R = new Float32Array(N), G = new Float32Array(N), Bc = new Float32Array(N), Wt = new Uint8Array(N);
  if (ai) {
    A1 = sampelAi(ai, lw, lh); let tot = 0;
    for (let i = 0; i < N; i++) { tot += A1[i]; if (A1[i] < 0.04) { R[i] = ld[i * 4]; G[i] = ld[i * 4 + 1]; Bc[i] = ld[i * 4 + 2]; Wt[i] = 1; } }
    if (tot < N * 0.02) return null;
  } else {
    const h = heurDasar(ld, lw, lh, tol); if (!h) return null; A1 = h.A1;
    for (let i = 0; i < N; i++) if (h.lab[i] !== h.pilih && h.bg[i]) { R[i] = ld[i * 4]; G[i] = ld[i * 4 + 1]; Bc[i] = ld[i * 4 + 2]; Wt[i] = 1; }
  }
  // 5. Peta warna latar lokal (isi area subjek dengan warna latar terdekat) untuk membersihkan warna di tepi
  for (let pass = 0; pass < 10; pass++) {
    const R2 = R.slice(), G2 = G.slice(), B2 = Bc.slice(), W2 = Wt.slice();
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { const p = y * lw + x; if (Wt[p]) continue; let c = 0, r = 0, g = 0, b = 0; const nb = [x > 0 ? p - 1 : -1, x < lw - 1 ? p + 1 : -1, y > 0 ? p - lw : -1, y < lh - 1 ? p + lw : -1]; for (let t = 0; t < 4; t++) { const q = nb[t]; if (q >= 0 && Wt[q]) { c++; r += R[q]; g += G[q]; b += Bc[q]; } } if (c) { R2[p] = r / c; G2[p] = g / c; B2[p] = b / c; W2[p] = 1; } }
    R = R2; G = G2; Bc = B2; Wt = W2;
  }
  // naikkan ke resolusi penuh (interpolasi halus)
  const naik = (fn) => { const lcv = kanvas(lw, lh), g = lcv.getContext('2d'), im = g.createImageData(lw, lh); for (let i = 0; i < N; i++) { const v = fn(i); im.data[i * 4] = v[0]; im.data[i * 4 + 1] = v[1]; im.data[i * 4 + 2] = v[2]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); const big = kanvas(W, H), bg2 = big.getContext('2d', { willReadFrequently: true }); bg2.imageSmoothingEnabled = true; bg2.imageSmoothingQuality = 'high'; bg2.drawImage(lcv, 0, 0, W, H); return bg2.getImageData(0, 0, W, H).data; };
  const aD = naik((i) => { const v = A1[i] * 255; return [v, v, v]; }), bD = naik((i) => [R[i], G[i], Bc[i]]);
  // 6. Haluskan tepi mengikuti tepi foto sebenarnya (guided filter)
  const sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, M = W * H, I = new Float32Array(M), P = new Float32Array(M);
  for (let i = 0; i < M; i++) { I[i] = (0.299 * sd[i * 4] + 0.587 * sd[i * 4 + 1] + 0.114 * sd[i * 4 + 2]) / 255; P[i] = aD[i * 4] / 255; }
  const q = guided(I, P, W, H, Math.max(2, Math.round(Math.max(W, H) / 300)), 0.0012);
  const lo = 0.12 - (tepi || 0) * 0.004;
  const out = kanvas(W, H), og = out.getContext('2d'), od = og.createImageData(W, H), o = od.data;
  for (let i = 0; i < M; i++) {
    let a = (q[i] - lo) / 0.76; a = a < 0 ? 0 : a > 1 ? 1 : a; if (P[i] > 0.985 && a > 0.9) a = 1; if (P[i] < 0.015) a = 0;
    let r = sd[i * 4], g = sd[i * 4 + 1], b = sd[i * 4 + 2];
    if (a > 0 && a < 0.995) { const ia = 1 - a; r = (r - ia * bD[i * 4]) / a; g = (g - ia * bD[i * 4 + 1]) / a; b = (b - ia * bD[i * 4 + 2]) / a; r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b; }
    o[i * 4] = r; o[i * 4 + 1] = g; o[i * 4 + 2] = b; o[i * 4 + 3] = Math.round(a * 255);
  }
  og.putImageData(od, 0, 0); return out;
}
/* ── Model AI siluet orang (MediaPipe, dimuat dari CDN saat pertama dipakai; bila gagal → pakai metode otomatis di atas) ── */
const AI = { p: null, gagalAt: 0 };
function muatAi() {
  if (AI.p) return AI.p;
  if (AI.gagalAt && Date.now() - AI.gagalAt < 60000) return Promise.resolve(null);
  AI.p = (async () => {
    if (window.__d4AiMock) return window.__d4AiMock;
    const V = '0.10.14', mod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + V + '/vision_bundle.mjs');
    const vision = await mod.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + V + '/wasm');
    const urls = ['https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite', 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/main/selfie_multiclass_256x256.tflite'];
    for (let u = 0; u < urls.length; u++) {
      try {
        const seg = await mod.ImageSegmenter.createFromOptions(vision, { baseOptions: { modelAssetPath: urls[u], delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
        return (cv) => new Promise((ok2) => {
          const pakai = (r) => { try { const ms = r.confidenceMasks, m = ms[ms.length >= 3 ? 0 : ms.length - 1], a = m.getAsFloat32Array(), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = ms.length >= 3 ? 1 - a[i] : a[i]; const hasil = { w: m.width, h: m.height, data: o }; if (ms.length >= 5) { hasil.cl = Float32Array.from(ms[4].getAsFloat32Array()); hasil.bs = Float32Array.from(ms[2].getAsFloat32Array()); hasil.fc = Float32Array.from(ms[3].getAsFloat32Array()); } ok2(hasil); } catch (e) { ok2(null); } };
          let sudah = false; const rr = seg.segment(cv, (r) => { sudah = true; pakai(r); }); if (!sudah && rr) pakai(rr);
        });
      } catch (e) { /* coba sumber model berikutnya */ }
    }
    throw new Error('model');
  })().catch(() => { AI.p = null; AI.gagalAt = Date.now(); return null; });
  return AI.p;
}
function statusLatar(f) {
  const el = $('pfLatarInfo'); if (!el) return; const a = FT();
  el.textContent = !a || !a.ganti ? '' : a.aiState === 'muat' ? 'Memuat model AI… (hasil sementara: otomatis)' : a.aiState === 'ai' ? 'Latar: AI siluet orang ✓' : a.aiState === 'gagal' ? 'Latar: otomatis (model AI tak terjangkau — cek internet). Rapikan dengan kuas.' : '';
  $('pfTolBox').hidden = !a || !a.ganti || a.aiState === 'ai';
}
function hasilLatar(f) {
  f.cache = {};
  try {
    const h = potongLatar(f.src, f.tol, f.ai, f.tepi);
    if (!h) { f.keyed = null; f.keyedP = null; return false; }
    f.keyed = h; const s = Math.min(1, 900 / Math.max(h.width, h.height)); f.keyedP = skalaBertahap(h, h.width * s, h.height * s); return true;
  } catch (e) { f.keyed = null; f.keyedP = null; return false; }
}
function hitungLatar(f, tanpaAi) {
  f = f || FT(); if (!f) return; f.cache = {};
  if (!f.ganti) { f.keyed = null; f.keyedP = null; statusLatar(); return; }
  const ok_ = hasilLatar(f);
  if (!ok_ && !f.ai && f.aiState !== 'muat') toast('Latar belum terdeteksi', 'Mencoba model AI / atur kepekaan / rapikan dengan kuas.', 'warn');
  if (!tanpaAi && !f.ai && f.aiState !== 'muat' && f.aiState !== 'gagal') {
    f.aiState = 'muat'; statusLatar();
    muatAi().then(async (seg) => {
      if (!seg) { f.aiState = 'gagal'; statusLatar(); return; }
      const k = Math.min(1, 640 / Math.max(f.src.width, f.src.height)), c = skalaBertahap(f.src, f.src.width * k, f.src.height * k);
      const m = await seg(c); if (!m) { f.aiState = 'gagal'; statusLatar(); return; }
      f.ai = m; f.pl = null; f.pm = null; f.aiState = 'ai'; if (PF.fotos.indexOf(f) < 0) return; await new Promise((r) => setTimeout(r, 20)); hasilLatar(f); statusLatar(); gambarPf();
    });
  }
  statusLatar();
}
// Ketajaman (unsharp mask) pada foto akhir
function pertajam(cv, jumlah, r) {
  if (!(jumlah > 0)) return; const w = cv.width, h = cv.height, g = cv.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data, M = w * h;
  for (let c = 0; c < 3; c++) {
    const a = new Float32Array(M); for (let i = 0; i < M; i++) a[i] = d[i * 4 + c];
    const bl = boxF(boxF(a, w, h, r), w, h, r);
    for (let i = 0; i < M; i++) { const v = a[i] + jumlah * (a[i] - bl[i]); d[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v; }
  }
  g.putImageData(im, 0, 0);
}
function gambarSubjek(f, hq) {
  const k = hq ? 'h' : 'p'; if (f.cache[k]) return f.cache[k];
  const base = hq ? f.src : f.srcP; let im = f.ganti ? ((hq ? f.keyed : f.keyedP) || base) : base;
  if (f.ganti && f.strokes.length) {
    const c = kanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const o = kanvas(im.width, im.height); o.getContext('2d').drawImage(base, 0, 0, o.width, o.height);
    const pat = g.createPattern(o, 'no-repeat'); g.lineCap = 'round'; g.lineJoin = 'round';
    f.strokes.forEach((st) => {
      g.globalCompositeOperation = st.m === 'h' ? 'destination-out' : 'source-over'; g.strokeStyle = st.m === 'h' ? '#000' : pat; g.lineWidth = Math.max(1, st.r * c.width * 2); g.beginPath();
      st.p.forEach((q, i) => { const x = q[0] * c.width, y = q[1] * c.height; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (st.p.length === 1) g.lineTo(st.p[0][0] * c.width + 0.01, st.p[0][1] * c.height); g.stroke();
    });
    g.globalCompositeOperation = 'source-over'; im = c;
  }
  f.cache[k] = im; return im;
}
// Percantik: haluskan kulit (guided filter terbatas pada area warna kulit), cerahkan kulit, kehangatan warna
function percantik(L, f) {
  if (!(f.halus > 0 || f.cerah > 0 || f.hangat !== 0)) return;
  const w = L.width, h = L.height, g = L.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data, M = w * h;
  const Y = new Float32Array(M), mk = new Float32Array(M);
  for (let i = 0; i < M; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], y = (0.299 * r + 0.587 * gg + 0.114 * b); Y[i] = y / 255;
    const cb = 128 - 0.168736 * r - 0.331264 * gg + 0.5 * b, cr = 128 + 0.5 * r - 0.418688 * gg - 0.081312 * b;
    mk[i] = d[i * 4 + 3] > 230 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && y > 45 && r > b ? 1 : 0;
  }
  const m2 = boxF(boxF(mk, w, h, Math.max(1, Math.round(w / 140))), w, h, Math.max(1, Math.round(w / 200)));
  for (let i = 0; i < M; i++) { const v = m2[i] * 1.25; m2[i] = v > 1 ? 1 : v; }
  if (f.halus > 0) {
    const t = f.halus / 100, r = Math.max(2, Math.round(w / 85)), eps = 0.0006 + t * 0.011, kuat = 0.3 + 0.5 * t;
    for (let c = 0; c < 3; c++) {
      const p = new Float32Array(M); for (let i = 0; i < M; i++) p[i] = d[i * 4 + c] / 255;
      const q = guided(Y, p, w, h, r, eps);
      for (let i = 0; i < M; i++) { const a = m2[i] * kuat; if (a > 0) { const v = (p[i] + (q[i] - p[i]) * a) * 255; d[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v; } }
    }
  }
  const tc = f.cerah / 100, hg = f.hangat * 0.22;
  if (tc > 0 || hg !== 0) {
    for (let i = 0; i < M; i++) {
      if (!d[i * 4 + 3]) continue; const a = m2[i] * tc, k = 1 + 0.16 * a, add = 9 * a;
      let r = d[i * 4] * k + add + hg, gg = d[i * 4 + 1] * k + add + hg * 0.25, b = d[i * 4 + 2] * k + add - hg;
      d[i * 4] = r < 0 ? 0 : r > 255 ? 255 : r; d[i * 4 + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg; d[i * 4 + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
  }
  g.putImageData(im, 0, 0);
}
/* ── Template pakaian asli (PNG jas/seragam berlatar transparan, diunggah pemilik toko; disimpan di perangkat) ── */
const PF_TPL = [];
function simpanTpl() { try { localStorage.setItem('d4_tpl_busana', JSON.stringify(PF_TPL.map((t) => ({ id: t.id, nama: t.nama, url: t.url })))); } catch (e) { toast('Template tersimpan sementara', 'Penyimpanan perangkat penuh; template hilang saat halaman ditutup.', 'warn'); } }
function siapkanTpl(t) {
  return new Promise((res) => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, 1100 / im.naturalWidth), c = kanvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k)), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height);
    let d = g.getImageData(0, 0, c.width, c.height), a = d.data, W = c.width, H = c.height, adaAlpha = false; for (let i = 3; i < a.length; i += 4) if (a[i] < 250) { adaAlpha = true; break; }
    if (!adaAlpha) { // berkas tanpa transparansi → buang latar polos dari tepi (flood fill)
      const m = (x, y) => (y * W + x) * 4, cs = [m(0, 0), m(W - 1, 0), m(0, H - 1), m(W - 1, H - 1)], br = cs.reduce((q, i) => q + a[i], 0) / 4, bg_ = cs.reduce((q, i) => q + a[i + 1], 0) / 4, bb = cs.reduce((q, i) => q + a[i + 2], 0) / 4, st = [], vis = new Uint8Array(W * H);
      for (let x = 0; x < W; x++) { st.push(x, 0, x, H - 1); } for (let y = 0; y < H; y++) { st.push(0, y, W - 1, y); }
      while (st.length) { const y = st.pop(), x = st.pop(); if (x < 0 || y < 0 || x >= W || y >= H || vis[y * W + x]) continue; const i = m(x, y); if (Math.hypot(a[i] - br, a[i + 1] - bg_, a[i + 2] - bb) > 34) continue; vis[y * W + x] = 1; a[i + 3] = 0; st.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1); }
      g.putImageData(d, 0, 0);
    }
    let x0 = W, x1 = 0, y0 = H, y1 = 0; d = g.getImageData(0, 0, W, H); a = d.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    t.cv = c; t.bx = x0; t.by = y0; t.bw = Math.max(1, x1 - x0); t.bh = Math.max(1, y1 - y0); res(t);
  }; im.onerror = () => res(null); im.src = t.url; });
}
async function muatTplTersimpan() { try { const arr = JSON.parse(localStorage.getItem('d4_tpl_busana') || '[]'); for (const t of arr) { const r = await siapkanTpl(t); if (r) PF_TPL.push(r); } } catch (e) { } renderTplPf(); }
function tambahTplDariFile(file) {
  return new Promise((res) => { if (!file || !/^image\//.test(file.type)) return res(); const url = URL.createObjectURL(file), im = new Image();
    im.onload = async () => { const k = Math.min(1, 1100 / im.naturalWidth), c = kanvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const t = { id: 't' + Date.now().toString(36), nama: file.name.replace(/\.[^.]+$/, '').slice(0, 24), url: c.toDataURL('image/png') }; const r = await siapkanTpl(t); if (r) { PF_TPL.push(r); simpanTpl(); renderTplPf(); const f = FT(); if (f) { f.bus = 'tpl:' + r.id; f.busDy = 0; f.busS = 100; sinkronUi(); gambarPf(); } } res(); };
    im.onerror = () => { URL.revokeObjectURL(url); gagal('Template tidak dapat dibuka', 'Gunakan berkas PNG/JPG.'); res(); }; im.src = url; });
}
function renderTplPf() {
  const b = $('pfTplList'); if (!b) return; const f = FT();
  b.innerHTML = PF_TPL.map((t) => '<button type="button" data-tpl="' + t.id + '" class="' + (f && f.bus === 'tpl:' + t.id ? 'on' : '') + '">' + esc(t.nama) + ' <span class="pf-tx" data-deltpl="' + t.id + '" aria-label="Hapus template">×</span></button>').join('');
}
function pakaianTpl(g, pw, ph, f, tf) {
  const t = PF_TPL.find((x) => 'tpl:' + x.id === f.bus); if (!t || !t.cv) return;
  const pl = tataPakaian(f), u = pl.w * tf.dw * f.busS / 100, cx = tf.ox + pl.cx * tf.dw, y0 = tf.oy + pl.y0 * tf.dh + f.busDy / 100 * ph;
  // hapus baju asli (hanya area baju, kulit leher/dada tetap) lalu tempel template
  if (f.ai && f.ai.cl) { const m = maskBusana(f, pl, true); g.globalCompositeOperation = 'destination-out'; g.imageSmoothingEnabled = true; g.drawImage(m, tf.ox, tf.oy, tf.dw, tf.dh); }
  const k = (u * 1.14) / t.bw, dx = cx - (t.bx + t.bw / 2) * k, dy = y0 - u * 0.05 - t.by * k;
  g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t.cv, dx, dy, t.cv.width * k, t.cv.height * k);
}

/* ── Ganti pakaian: busana digambar (vektor) menutupi baju asli, dipotong oleh topeng "baju" dari AI (atau area di bawah leher bila AI tak ada) ── */
function tataPakaian(f) {
  if (f.pl) return f.pl;
  let pl = { cx: 0.5, y0: 0.66, w: 0.78, kulit: '#D9A47E' }; const a = f.ai;
  if (a && a.cl && a.fc) {
    const w = a.w, h = a.h, rows = (m, th) => { const o = []; for (let y = 0; y < h; y++) { let c = 0, x0 = w, x1 = -1; for (let x = 0; x < w; x++) if (m[y * w + x] > th) { c++; if (x < x0) x0 = x; if (x > x1) x1 = x; } o.push([c, x0, x1]); } return o; };
    const fr = rows(a.fc, 0.5), cr = rows(a.cl, 0.5); let chin = -1, top = -1, sx = 0, sn = 0;
    for (let y = 0; y < h; y++) { if (fr[y][0] >= Math.max(2, w * 0.01)) chin = y; if (top < 0 && cr[y][0] >= w * 0.04) top = y; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a.fc[y * w + x]; if (v > 0.5) { sx += x * v; sn += v; } }
    const yb = Math.min(h - 1, h - 3), eb = cr[yb]; let cx = sn ? sx / sn / w : 0.5, W = 0.78;
    if (eb[0] > w * 0.3) { W = (eb[2] - eb[1]) / w * 1.04; cx = (eb[1] + eb[2]) / 2 / w * 0.6 + cx * 0.4; }
    let y0 = top >= 0 ? top / h : (chin >= 0 ? chin / h + 0.12 : 0.66); if (chin >= 0) y0 = Math.max(y0, chin / h + 0.03);
    pl = { cx, y0: Math.min(0.92, y0), w: Math.max(0.4, Math.min(1.3, W)), kulit: pl.kulit };
    // warna kulit rata-rata dari area wajah
    try { const c = kanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(f.srcP, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < w * h; i++) if (a.fc[i] > 0.7) { r += d[i * 4]; gg += d[i * 4 + 1]; b += d[i * 4 + 2]; n++; } if (n > 20) pl.kulit = 'rgb(' + Math.round(r / n) + ',' + Math.round(gg / n) + ',' + Math.round(b / n) + ')'; } catch (e) { }
  }
  f.pl = pl; return pl;
}
function maskBusana(f, pl, hanyaBaju) {
  const key = pl.y0.toFixed(3) + (hanyaBaju ? 'b' : ''); if (f.pm && f.pm.k === key) return f.pm.c; const a = f.ai;
  let c;
  if (a && a.cl && a.bs) {
    const w = a.w, h = a.h; c = kanvas(w, h); const g = c.getContext('2d'), im = g.createImageData(w, h), yc = Math.floor((pl.y0 - 0.02) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = a.cl[i]; if (!hanyaBaju && y >= yc && a.bs[i] > v) v = a.bs[i]; v = hanyaBaju ? (v < 0.15 ? 0 : v > 0.4 ? 1 : (v - 0.15) / 0.25) : (v < 0.3 ? 0 : v > 0.6 ? 1 : (v - 0.3) / 0.3); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = Math.round(v * 255); }
    g.putImageData(im, 0, 0);
  } else { c = kanvas(64, 64); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, Math.round(pl.y0 * 64), 64, 64); }
  f.pm = { k: key, c }; return c;
}
const warnaGelap = (hex, k) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, m = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')'; };
let _tekstur = null;
function teksturKain() { // butiran kain halus (twill) yang dipakai ulang
  if (_tekstur) return _tekstur; const c = kanvas(128, 128), g = c.getContext('2d'), im = g.createImageData(128, 128); let sd = 7;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const tw = ((x + y) % 4 < 2 ? 10 : -10), v = 128 + tw + (rnd() - 0.5) * 46, i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); _tekstur = c; return c;
}
function gambarBusana(g, f, cx, y0, u, pw, ph, kulit) {
  const def = PF_BUSANA[f.bus], col = f.busWarna || def.c, gel = warnaGelap(col, 0.7), gel2 = warnaGelap(col, 0.86), ter = warnaGelap(col, 1.18), H = ph + u * 2, putih = def.t !== 'jas';
  const lw = Math.max(1, u * 0.011);
  const poly = (pts, fill, line, lwid) => { g.beginPath(); pts.forEach((q, i) => { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lwid || lw; g.lineJoin = 'round'; g.stroke(); } };
  const P = (a, b) => [cx + a * u, y0 + b * u];
  const lin = (x0, y0_, x1, y1, st) => { const gr = g.createLinearGradient(x0, y0_, x1, y1); st.forEach((q) => gr.addColorStop(q[0], q[1])); return gr; };
  // 1) kain dasar: menutup seluruh area baju asli (bahu miring mengikuti siluet), dengan pencahayaan dan butiran kain
  const X0 = cx - 1.4 * u, W2 = 2.8 * u, Y0 = y0 - 1.1 * u;
  g.fillStyle = lin(X0, 0, X0 + W2, 0, [[0, gel], [0.22, gel2], [0.5, col], [0.78, gel2], [1, gel]]); g.fillRect(X0, Y0, W2, H - Y0);
  g.fillStyle = lin(0, y0 - 0.2 * u, 0, y0 + 1.4 * u, [[0, 'rgba(255,255,255,' + (putih ? 0.1 : 0.12) + ')'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.18)']]); g.fillRect(X0, Y0, W2, H - Y0);
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = putih ? 0.1 : 0.22; const tk = Math.max(0.25, u / 420), pat = g.createPattern(teksturKain(), 'repeat'); g.save(); g.translate(X0, Y0); g.scale(tk, tk); g.fillStyle = pat; g.fillRect(0, 0, W2 / tk, (H - Y0) / tk); g.restore(); g.restore();
  // lipatan & bayangan lengan di kiri-kanan dada
  [-1, 1].forEach((sg) => { const gr = g.createRadialGradient(cx + sg * 0.62 * u, y0 + 0.95 * u, u * 0.05, cx + sg * 0.62 * u, y0 + 0.95 * u, u * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0.20)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx + sg * 0.62 * u - 0.7 * u, y0 + 0.2 * u, 1.4 * u, 1.6 * u); });
  // jahitan bahu & lubang lengan
  g.strokeStyle = putih ? 'rgba(120,130,150,0.45)' : 'rgba(255,255,255,0.08)'; g.lineWidth = lw; [-1, 1].forEach((sg) => { g.beginPath(); g.moveTo(cx + sg * 0.2 * u, y0 - 0.08 * u); g.quadraticCurveTo(cx + sg * 0.42 * u, y0 + 0.02 * u, cx + sg * 0.56 * u, y0 + 0.2 * u); g.quadraticCurveTo(cx + sg * 0.66 * u, y0 + 0.6 * u, cx + sg * 0.62 * u, y0 + 1.1 * u); g.stroke(); });
  const bayangDagu = () => { const gr = g.createRadialGradient(cx, y0 - 0.1 * u, 0, cx, y0 - 0.1 * u, 0.26 * u); gr.addColorStop(0, 'rgba(0,0,0,0.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx - 0.34 * u, y0 - 0.4 * u, 0.68 * u, 0.7 * u); };
  const dasi = (yk) => {
    if (!f.dasi) return; const tc = f.busDasiW || def.tie, td = warnaGelap(tc, 0.6), tt = warnaGelap(tc, 1.25), by = y0 + yk * u;
    // bayangan dasi pada kemeja
    g.fillStyle = 'rgba(0,0,0,0.16)'; poly([P(-0.06, yk + 0.08), P(0.09, yk + 0.08), P(0.1, 1.2), P(0.01, 1.26), P(-0.05, 1.2)]);
    // bilah dasi
    poly([[cx - 0.04 * u, by + 0.05 * u], [cx + 0.04 * u, by + 0.05 * u], [cx + 0.082 * u, y0 + 1.12 * u], [cx, y0 + 1.19 * u], [cx - 0.082 * u, y0 + 1.12 * u]], lin(cx - 0.08 * u, 0, cx + 0.08 * u, 0, [[0, td], [0.35, tt], [0.6, tc], [1, td]]), warnaGelap(tc, 0.5));
    g.save(); g.globalAlpha = 0.18; g.strokeStyle = '#fff'; g.lineWidth = lw; for (let k = 0; k < 14; k++) { const yy = by + (0.18 + k * 0.07) * u; g.beginPath(); g.moveTo(cx - 0.07 * u, yy + 0.04 * u); g.lineTo(cx + 0.07 * u, yy - 0.03 * u); g.stroke(); } g.restore();
    // simpul
    poly([[cx - 0.052 * u, by - 0.03 * u], [cx + 0.052 * u, by - 0.03 * u], [cx + 0.066 * u, by + 0.08 * u], [cx + 0.03 * u, by + 0.115 * u], [cx - 0.03 * u, by + 0.115 * u], [cx - 0.066 * u, by + 0.08 * u]], lin(cx - 0.07 * u, 0, cx + 0.07 * u, 0, [[0, td], [0.4, tt], [1, td]]), warnaGelap(tc, 0.5));
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - 0.03 * u, by + 0.05 * u); g.quadraticCurveTo(cx, by + 0.09 * u, cx + 0.03 * u, by + 0.05 * u); g.stroke();
  };
  const kerahKemeja = (yk, lebar) => { // sayap kerah kemeja dengan ketebalan & bayangan
    [-1, 1].forEach((sg) => {
      const q = (a, b) => [cx + sg * a * u, y0 + b * u];
      g.save(); g.shadowColor = 'rgba(0,0,0,0.30)'; g.shadowBlur = u * 0.03; g.shadowOffsetY = u * 0.015;
      poly([q(0.1, -0.16), q(0.15, -0.16), q(lebar, yk - 0.02), q(0.035, yk + 0.075), q(0.0, yk)], lin(cx, y0 - 0.1 * u, cx + sg * 0.2 * u, y0 + 0.2 * u, [[0, putih ? '#ffffff' : '#fbfbfd'], [1, '#e3e8ef']]), 'rgba(110,120,140,0.55)'); g.restore();
      g.strokeStyle = 'rgba(120,130,150,0.35)'; g.lineWidth = lw; g.beginPath(); const a = q(0.13, -0.12), b = q(lebar - 0.02, yk - 0.04); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    });
  };
  if (def.t === 'jas') {
    // leher & kemeja dalam
    poly([P(-0.2, -0.1), P(0.2, -0.1), P(0.02, 0.86), P(-0.02, 0.86)], lin(cx - 0.2 * u, 0, cx + 0.2 * u, 0, [[0, '#d9dee7'], [0.3, '#ffffff'], [0.7, '#ffffff'], [1, '#d9dee7']]));
    poly([P(-0.115, -0.05), P(0.115, -0.05), P(0.02, 0.2), P(-0.02, 0.2)], kulit); bayangDagu();
    // bayangan kerah jas di atas kemeja
    g.fillStyle = 'rgba(0,0,0,0.20)'; poly([P(-0.21, -0.1), P(-0.02, 0.84), P(-0.09, 0.86), P(-0.26, 0.1)]); poly([P(0.21, -0.1), P(0.02, 0.84), P(0.09, 0.86), P(0.26, 0.1)]);
    kerahKemeja(0.2, 0.25);
    dasi(0.2);
    // kerah jas (lapel) dengan takik
    [-1, 1].forEach((sg) => {
      const q = (a, b) => [cx + sg * a * u, y0 + b * u];
      const lap = [q(0.19, -0.16), q(0.3, -0.1), q(0.33, 0.12), q(0.41, 0.2), q(0.37, 0.34), q(0.4, 0.56), q(0.03, 0.9), q(0.012, 0.88), q(0.17, 0.46), q(0.2, 0.06)];
      g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = u * 0.035; g.shadowOffsetX = sg * u * 0.012; g.shadowOffsetY = u * 0.02;
      poly(lap, lin(cx, y0, cx + sg * 0.42 * u, y0 + 0.7 * u, [[0, ter], [0.55, col], [1, gel2]]), warnaGelap(col, 0.55)); g.restore();
      g.save(); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = lw; g.setLineDash([u * 0.014, u * 0.012]); g.beginPath(); const s0 = q(0.205, -0.07), s1 = q(0.3, 0.12), s2 = q(0.375, 0.33), s3 = q(0.39, 0.54), s4 = q(0.04, 0.88); g.moveTo(s0[0], s0[1]); g.lineTo(s1[0], s1[1]); g.lineTo(s2[0], s2[1]); g.lineTo(s3[0], s3[1]); g.lineTo(s4[0], s4[1]); g.stroke(); g.restore();
    });
    // kancing & tepi depan jas
    g.strokeStyle = gel; g.lineWidth = lw * 1.4; [-1, 1].forEach((sg) => { g.beginPath(); g.moveTo(cx + sg * 0.02 * u, y0 + 0.88 * u); g.lineTo(cx + sg * 0.1 * u, H); g.stroke(); });
    [0.98, 1.22].forEach((b) => { const gr = g.createRadialGradient(cx - 0.012 * u, y0 + (b - 0.012) * u, 0, cx, y0 + b * u, u * 0.032); gr.addColorStop(0, '#6b7280'); gr.addColorStop(1, warnaGelap(col, 0.45)); g.fillStyle = gr; g.beginPath(); g.arc(cx + 0.03 * u, y0 + b * u, u * 0.03, 0, 6.283); g.fill(); });
    // saku dada (pocket square)
    g.fillStyle = '#ffffff'; poly([P(0.36, 0.7), P(0.5, 0.68), P(0.49, 0.74), P(0.37, 0.76)], '#f3f4f6', 'rgba(0,0,0,0.25)');
  } else {
    poly([P(-0.12, -0.05), P(0.12, -0.05), P(0.02, 0.18), P(-0.02, 0.18)], kulit); bayangDagu();
    kerahKemeja(0.2, 0.3);
    // plaket & kancing
    const kr = putih ? 'rgba(110,120,140,0.55)' : gel; g.strokeStyle = kr; g.lineWidth = lw; g.beginPath(); g.moveTo(cx, y0 + 0.2 * u); g.lineTo(cx, H); g.stroke(); g.beginPath(); g.moveTo(cx + 0.055 * u, y0 + 0.2 * u); g.lineTo(cx + 0.055 * u, H); g.stroke();
    [0.42, 0.7, 0.98, 1.26].forEach((b) => { const gr = g.createRadialGradient(cx + 0.024 * u, y0 + (b - 0.01) * u, 0, cx + 0.028 * u, y0 + b * u, u * 0.02); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b8c0cc'); g.fillStyle = gr; g.beginPath(); g.arc(cx + 0.028 * u, y0 + b * u, u * 0.017, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = lw * 0.7; g.stroke(); });
    dasi(0.2);
    if (def.t === 'seragam') { const bx = cx + 0.33 * u, by = y0 + 0.66 * u, bc = f.busDasiW || def.tie; poly([[bx - 0.1 * u, by - 0.05 * u], [bx + 0.1 * u, by - 0.05 * u], [bx + 0.1 * u, by + 0.2 * u], [bx, by + 0.25 * u], [bx - 0.1 * u, by + 0.2 * u]], 'rgba(255,255,255,0.15)', 'rgba(110,120,140,0.55)'); const gr = g.createRadialGradient(bx, by + 0.08 * u, 0, bx, by + 0.08 * u, u * 0.06); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, bc); gr.addColorStop(1, warnaGelap(bc, 0.7)); g.fillStyle = gr; g.beginPath(); g.arc(bx, by + 0.08 * u, u * 0.06, 0, 6.283); g.fill(); }
  }
  // butiran halus agar menyatu dengan foto
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.07; const p2 = g.createPattern(teksturKain(), 'repeat'); g.fillStyle = p2; g.fillRect(0, 0, pw, ph); g.restore();
}
function pakaian(g, pw, ph, f, tf) {
  if (f.bus.indexOf('tpl:') === 0) return pakaianTpl(g, pw, ph, f, tf);
  const pl = tataPakaian(f), u = pl.w * tf.dw * f.busS / 100, cx = tf.ox + pl.cx * tf.dw, y0 = tf.oy + pl.y0 * tf.dh + f.busDy / 100 * ph;
  const G = kanvas(pw, ph), gg = G.getContext('2d'); gambarBusana(gg, f, cx, y0, u, pw, ph, pl.kulit);
  gg.globalCompositeOperation = 'destination-in'; gg.imageSmoothingEnabled = true; gg.imageSmoothingQuality = 'high'; gg.drawImage(maskBusana(f, pl), tf.ox, tf.oy, tf.dw, tf.dh);
  g.globalCompositeOperation = 'source-atop'; g.drawImage(G, 0, 0); g.globalCompositeOperation = 'source-over';
}
function gambarFotoKe(cv, pw, ph, hq, f, asli) {
  cv.width = pw; cv.height = ph; const g = cv.getContext('2d');
  g.fillStyle = PF.warna; g.fillRect(0, 0, pw, ph);
  if (!f) return;
  const im = gambarSubjek(f, hq), s0 = Math.max(pw / im.width, ph / im.height) * f.zoom, dw = im.width * s0, dh = im.height * s0;
  // foto selalu menutup penuh bingkai (tidak ada celah kosong); geser hanya sebatas kelebihan foto
  const ox = (pw - dw) / 2 + f.x / 100 * Math.max(0, (dw - pw) / 2), oy = (ph - dh) / 2 + f.y / 100 * Math.max(0, (dh - ph) / 2);
  if (cv.id === 'pfCrop') f.tf = { ox, oy, dw, dh, pw, ph };
  const sc = s0 < 1 ? skalaBertahap(im, dw, dh) : im, L = kanvas(pw, ph), lg = L.getContext('2d', { willReadFrequently: true });
  let T = sc, ox2 = ox, oy2 = oy, dw2 = dw, dh2 = dh;
  if (f.bus !== 'asli' && (PF_BUSANA[f.bus] || f.bus.indexOf('tpl:') === 0)) { T = kanvas(pw, ph); const tg = T.getContext('2d'); tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high'; tg.drawImage(sc, ox, oy, dw, dh); pakaian(tg, pw, ph, f, { ox, oy, dw, dh }); ox2 = 0; oy2 = 0; dw2 = pw; dh2 = ph; }
  let flt = 'brightness(' + f.terang + '%) contrast(' + f.kontras + '%)'; if (!asli) flt += ' saturate(' + f.sat + '%)' + (f.bw ? ' grayscale(100%)' : '');
  try { lg.filter = flt; } catch (e) { }
  lg.imageSmoothingEnabled = true; lg.imageSmoothingQuality = 'high'; lg.drawImage(T, ox2, oy2, dw2, dh2); lg.filter = 'none';
  if (!asli) percantik(L, f);
  g.drawImage(L, 0, 0);
  pertajam(cv, PF.tajam / 100 * 0.9, pw > 700 ? 2 : 1);
}
const ukuranItem = (it) => [Math.max(1, Math.min(20, num(String(it.w).replace(',', '.')) || 1)), Math.max(1, Math.min(25, num(String(it.h).replace(',', '.')) || 1))];
const cmAktif = () => ukuranItem(PF.items[Math.min(PF.aktif, PF.items.length - 1)] || { w: 3, h: 4 });
// Susun campuran ukuran (shelf packing). Jumlah kosong/0 = isi sisa kertas. Dicoba portrait & landscape, dipilih yang paling banyak muat.
function packLembar(W, H) {
  const m = 4, gap = 3.5, maxW = W - 2 * m, maxH = H - 2 * m, rows = []; let cur = null, used = 0, kurang = 0;
  const taruh = (it) => {
    const [w, h] = it.mm;
    if (w > maxW + 1e-6 || h > maxH + 1e-6) return false;
    if (cur && cur.w + gap + w <= maxW + 1e-6 && used - cur.h + Math.max(cur.h, h) <= maxH + 1e-6) { cur.items.push(it); cur.w += gap + w; used += Math.max(cur.h, h) - cur.h; cur.h = Math.max(cur.h, h); return true; }
    const add = (cur ? gap : 0) + h; if (used + add > maxH + 1e-6) return false;
    cur = { items: [it], w: w, h: h }; rows.push(cur); used += add; return true;
  };
  const tetap = [], isi = [];
  PF.items.forEach((it, k) => { const [a, b] = ukuranItem(it), mm = [a * 10, b * 10], n = Math.round(num(it.n)); if (n > 0) for (let q = 0; q < n; q++) tetap.push({ k, mm }); else isi.push({ k, mm }); });
  tetap.sort((a, b) => b.mm[1] - a.mm[1] || b.mm[0] - a.mm[0]);
  tetap.forEach((it) => { if (!taruh(it)) kurang++; });
  isi.forEach((f) => { let g = 0; while (g < 500 && taruh({ k: f.k, mm: f.mm })) g++; });
  const placed = []; let y = m; // mulai dari pojok kiri atas
  rows.forEach((r) => { let x = m; r.items.forEach((it) => { placed.push({ k: it.k, x, y, w: it.mm[0], h: it.mm[1] }); x += it.mm[0] + gap; }); y += r.h + gap; });
  return { W, H, placed, kurang };
}
function aturanLembar() {
  const kr = KERTAS_MM[PF.kertas], a = packLembar(kr[0], kr[1]), b = packLembar(kr[1], kr[0]);
  return b.placed.length > a.placed.length ? b : a;
}
function gambarLembar(dpi) {
  const a = aturanLembar(); while (mmPx(a.W, dpi) * mmPx(a.H, dpi) > 42e6 && dpi > 150) dpi -= 50;
  const hq = dpi >= 200, cv = document.createElement('canvas'); cv.width = mmPx(a.W, dpi); cv.height = mmPx(a.H, dpi);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  const cache = {}; a.dpiPakai = dpi; const tick = mmPx(1.8, dpi); g.strokeStyle = '#6B7280'; g.lineWidth = Math.max(1, dpi / 150);
  a.placed.forEach((q) => {
    const w = mmPx(q.w, dpi), h = mmPx(q.h, dpi), x = mmPx(q.x, dpi), y = mmPx(q.y, dpi), key = w + 'x' + h;
    const ft = PF.fotos[(PF.items[q.k] || {}).f] || PF.fotos[0] || null, ck = (ft ? ft.id : 0) + '_' + key;
    if (!cache[ck]) { cache[ck] = document.createElement('canvas'); gambarFotoKe(cache[ck], w, h, hq, ft); }
    g.drawImage(cache[ck], x, y);
    if (PF.garis) {
      g.beginPath();
      [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]].forEach((c) => { g.moveTo(c[0] + c[2] * 2, c[1]); g.lineTo(c[0] + c[2] * (2 + tick), c[1]); g.moveTo(c[0], c[1] + c[3] * 2); g.lineTo(c[0], c[1] + c[3] * (2 + tick)); });
      g.stroke();
    }
  });
  return { cv, a, n: a.placed.length };
}
function gambarPf() {
  if (PF.raf) return;
  PF.raf = requestAnimationFrame(() => {
    PF.raf = 0;
    const cv = $('pfCrop'); if (!cv) return; const c = cmAktif(), f = FT();
    gambarFotoKe(cv, Math.round(c[0] * 100), Math.round(c[1] * 100), false, f, PF.banding);
    if (PF.mode && PF.cur && f && f.tf) { const g = cv.getContext('2d'), r = (0.004 + PF.brush / 100 * 0.05) * f.tf.dw; g.beginPath(); g.arc(PF.cur.x, PF.cur.y, r, 0, 6.283); g.lineWidth = 2; g.strokeStyle = PF.mode === 'h' ? '#ef4444' : '#22c55e'; g.stroke(); g.lineWidth = 1; g.strokeStyle = '#fff'; g.beginPath(); g.arc(PF.cur.x, PF.cur.y, r + 2, 0, 6.283); g.stroke(); }
    const r = gambarLembar(80), tgt = $('pfSheet'); tgt.width = r.cv.width; tgt.height = r.cv.height; tgt.getContext('2d').drawImage(r.cv, 0, 0);
    $('pfInfo').textContent = 'Pratinjau ' + c[0] + ' × ' + c[1] + ' cm' + (f ? ' · Foto ' + (PF.fi + 1) : '');
    const minta = PF.items.reduce((a, it) => a + (Math.round(num(it.n)) > 0 ? Math.round(num(it.n)) : 0), 0);
    $('pfSusunInfo').textContent = r.n ? 'Kertas ' + PF.kertas + (r.a.W > r.a.H ? ' (landscape)' : '') + ' · ' + r.n + ' foto' + (r.a.kurang ? ' · ' + r.a.kurang + ' dari ' + minta + ' permintaan tidak muat' : '') : 'Ukuran tidak muat di kertas ini';
  });
}
const PF_UKURAN = [['2x3', '2×3 cm'], ['2.5x3', '2,5×3 cm'], ['3x4', '3×4 cm'], ['4x5', '4×5 cm'], ['4x6', '4×6 cm'], ['3.5x4.5', '3,5×4,5 cm (paspor/visa)'], ['k', 'Ukuran lain…']];
function renderItemsPf() {
  $('pfItems').innerHTML = PF.items.map((it, i) => '<div class="pf-item' + (i === PF.aktif ? ' on' : '') + '" data-i="' + i + '"><select class="select" data-f="u" aria-label="Ukuran">' + PF_UKURAN.map((u) => '<option value="' + u[0] + '"' + (u[0] === it.u ? ' selected' : '') + '>' + u[1] + '</option>').join('') + '</select>' +
    '<input class="input" type="number" min="0" max="200" data-f="n" value="' + (it.n > 0 ? it.n : '') + '" placeholder="Penuh" aria-label="Jumlah lembar">' +
    '<button class="btn btn-outline btn-icon btn-sm" data-f="del" aria-label="Hapus ukuran"' + (PF.items.length < 2 ? ' disabled' : '') + '>' + ic('trash', 'sm') + '</button>' +
    (PF.fotos.length > 1 ? '<div class="pf-foto"><span class="small muted">Foto:</span><select class="select" data-f="f" aria-label="Foto yang dicetak">' + PF.fotos.map((ft, j) => '<option value="' + j + '"' + (j === (it.f || 0) ? ' selected' : '') + '>Foto ' + (j + 1) + ' — ' + esc(ft.nama.slice(0, 20)) + '</option>').join('') + '</select></div>' : '') +
    (it.u === 'k' ? '<div class="pf-k"><input class="input" inputmode="decimal" data-f="w" value="' + esc(it.w) + '" aria-label="Lebar cm"><span>×</span><input class="input" inputmode="decimal" data-f="h" value="' + esc(it.h) + '" aria-label="Tinggi cm"><span class="muted small">cm (lebar × tinggi)</span></div>' : '') + '</div>').join('');
}
function renderFotosPf() {
  const b = $('pfFotos'); b.innerHTML = PF.fotos.map((f, i) => '<div class="pf-fch' + (i === PF.fi ? ' on' : '') + '" data-i="' + i + '" tabindex="0" role="button" aria-label="Edit foto ' + (i + 1) + '"><canvas width="44" height="56"></canvas><span>Foto ' + (i + 1) + '</span><button type="button" class="pf-x" data-del="' + i + '" aria-label="Hapus foto ' + (i + 1) + '">×</button></div>').join('');
  qsa('canvas', b).forEach((c, i) => { const im = PF.fotos[i].srcP, g = c.getContext('2d'), k = Math.max(44 / im.width, 56 / im.height); g.drawImage(im, (44 - im.width * k) / 2, (56 - im.height * k) / 2, im.width * k, im.height * k); });
  $('pfNamaFile').textContent = PF.fotos.length ? PF.fotos.length + ' foto (maks. 8)' : 'Belum ada foto';
}
function hapusFoto(i) {
  PF.fotos.splice(i, 1); PF.items.forEach((it) => { if (it.f === i) it.f = 0; else if (it.f > i) it.f--; });
  if (i < PF.fi) PF.fi--; PF.fi = Math.max(0, Math.min(PF.fi, PF.fotos.length - 1));
  if (!PF.fotos.length) { ['pfCetak', 'pfUnduh', 'pfKasir'].forEach((x) => { $(x).disabled = true; }); $('pfHint').hidden = false; PF.mode = null; }
  renderFotosPf(); renderItemsPf(); sinkronUi(); gambarPf();
}
function sinkronUi() {
  const f = FT(), ids = ['pfBusDy', 'pfBusS', 'pfWarnaBusana', 'pfWarnaDasi', 'pfZoom', 'pfX', 'pfY', 'pfTerang', 'pfKontras', 'pfHalus', 'pfCerah', 'pfSat', 'pfHangat', 'pfTol', 'pfTepi'];
  ids.forEach((id) => { $(id).disabled = !f; });
  if (f) {
    const v = { pfZoom: f.zoom * 100, pfX: f.x, pfY: f.y, pfTerang: f.terang, pfKontras: f.kontras, pfHalus: f.halus, pfCerah: f.cerah, pfSat: f.sat, pfHangat: f.hangat, pfTol: f.tol, pfTepi: f.tepi };
    Object.keys(v).forEach((id) => { $(id).value = v[id]; }); $('pfTolN').textContent = f.tol; $('pfGanti').classList.toggle('on', f.ganti);
    qsa('#pfPreset button').forEach((b) => b.classList.toggle('on', b.dataset.p === f.preset));
    qsa('#pfBusana button').forEach((b) => b.classList.toggle('on', b.dataset.b === f.bus)); renderTplPf(); $('pfWarnaBusana').value = f.busWarna; $('pfWarnaDasi').value = f.busDasiW; $('pfDasi').classList.toggle('on', !!f.dasi); $('pfBusDy').value = f.busDy; $('pfBusS').value = f.busS;
  }
  const asli = qs('#pfLatar .pf-asli'); if (asli) asli.classList.toggle('on', !!f && !f.ganti);
  if (f) qsa('#pfLatar button[data-c]').forEach((b) => { if (!f.ganti) b.classList.remove('on'); else b.classList.toggle('on', b.dataset.c.toLowerCase() === PF.warna.toLowerCase()); });
  qsa('#pfFotos .pf-fch').forEach((e, i) => e.classList.toggle('on', i === PF.fi));
  qsa('#pfModeHapus,#pfModePulih').forEach((b) => b.classList.toggle('on', (b.id === 'pfModeHapus' && PF.mode === 'h') || (b.id === 'pfModePulih' && PF.mode === 'p')));
  $('pfStage').classList.toggle('pf-brush', !!PF.mode); statusLatar();
}
RENDER.pasfoto = function () { gambarPf(); };
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// Sisipkan chunk pHYs agar program cetak membaca ukuran fisik yang benar (dpi)
async function pngDenganDpi(blob, dpi) {
  try {
    const buf = new Uint8Array(await blob.arrayBuffer()), ppm = Math.round(dpi / 0.0254), ch = new Uint8Array(21), dv = new DataView(ch.buffer);
    dv.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, crc32(ch.subarray(4, 17)));
    const at = 8 + 25, out = new Uint8Array(buf.length + 21); out.set(buf.subarray(0, at), 0); out.set(ch, at); out.set(buf.subarray(at), at + 21);
    return new Blob([out], { type: 'image/png' });
  } catch (e) { return blob; }
}
function buatBlobLembar() {
  const r = gambarLembar(PF.dpi);
  return new Promise((res) => r.cv.toBlob(async (b) => res(b ? { blob: await pngDenganDpi(b, r.a.dpiPakai), a: r.a } : null), 'image/png'));
}
async function unduhLembar() {
  if (!PF.fotos.length) return; const btn = $('pfUnduh'); setBtn(btn, true, 'Memproses…'); await new Promise((r) => setTimeout(r, 30));
  try {
    const r = await buatBlobLembar(); if (!r) { gagal('Gagal membuat gambar', 'Turunkan kualitas atau pilih kertas lebih kecil.'); return; }
    const u = URL.createObjectURL(r.blob), a = document.createElement('a'); a.href = u; a.download = 'pas-foto-' + PF.items.map((it) => ukuranItem(it).join('x')).join('_') + '-' + PF.kertas + '-' + r.a.dpiPakai + 'dpi.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 8000); ok('Gambar diunduh', 'Resolusi ' + r.a.dpiPakai + ' dpi, siap cetak.');
  } finally { setBtn(btn, false); }
}
async function cetakLembar() {
  if (!PF.fotos.length) return; const btn = $('pfCetak'); setBtn(btn, true, 'Memproses…'); await new Promise((r) => setTimeout(r, 30));
  try {
    const r = await buatBlobLembar(); if (!r) { gagal('Gagal membuat gambar', 'Turunkan kualitas.'); return; } const W = r.a.W, H = r.a.H, u = URL.createObjectURL(r.blob); let f = $('printFrame'); if (f) f.remove();
    f = document.createElement('iframe'); f.id = 'printFrame'; f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'; document.body.appendChild(f);
    const d = f.contentWindow.document; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:' + W + 'mm ' + H + 'mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:' + W + 'mm;height:' + H + 'mm}</style></head><body><img id="g"></body></html>'); d.close();
    const im = d.getElementById('g'); im.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Cetak tidak tersedia', 'Gunakan Unduh PNG lalu cetak dari file tersebut.', 'warn'); } setTimeout(() => URL.revokeObjectURL(u), 60000); }, 100);
    im.src = u;
  } finally { setBtn(btn, false); }
}
function pfKeKasir() {
  const l = S.layanan.find((x) => x.Status_Aktif === 'Aktif' && /pas\s*foto/i.test(x.Nama_Layanan));
  if (!l) { gagal('Layanan pas foto belum ada', 'Admin dapat menambahkannya di Kelola Layanan.'); return; }
  tambahKeranjang(l.ID_Layanan, 1); navigateTo('kasir'); ok('Ditambahkan ke keranjang', l.Nama_Layanan);
}
function ikatPasFoto() {
  $('pfPilih').addEventListener('click', () => $('pfFile').click());
  $('pfFile').addEventListener('change', async (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; for (let k = 0; k < fs.length; k++) await muatFoto(fs[k]); });
  renderItemsPf(); renderFotosPf(); sinkronUi();
  const fb = $('pfFotos');
  fb.addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { hapusFoto(Number(d.dataset.del)); return; } const c = e.target.closest('.pf-fch'); if (c) { PF.fi = Number(c.dataset.i); sinkronUi(); gambarPf(); } });
  fb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('.pf-fch'); if (c && e.target === c) { e.preventDefault(); PF.fi = Number(c.dataset.i); sinkronUi(); gambarPf(); } } });
  const box = $('pfItems'), idx = (e) => { const r = e.target.closest('.pf-item'); return r ? Number(r.dataset.i) : -1; };
  box.addEventListener('focusin', (e) => { const i = idx(e); if (i >= 0 && i !== PF.aktif) { PF.aktif = i; const ft = PF.items[i].f; if (PF.fotos[ft]) PF.fi = ft; qsa('.pf-item', box).forEach((r) => r.classList.toggle('on', Number(r.dataset.i) === i)); sinkronUi(); gambarPf(); } });
  box.addEventListener('change', (e) => {
    const i = idx(e), f = e.target.dataset.f; if (i < 0) return; const it = PF.items[i];
    if (f === 'f') { it.f = Number(e.target.value) || 0; PF.fi = it.f; PF.aktif = i; renderItemsPf(); sinkronUi(); gambarPf(); return; }
    if (f !== 'u') return; it.u = e.target.value; if (it.u !== 'k') { const p = it.u.split('x').map(Number); it.w = p[0]; it.h = p[1]; } PF.aktif = i; renderItemsPf(); gambarPf();
  });
  box.addEventListener('input', (e) => { const i = idx(e), f = e.target.dataset.f; if (i < 0 || !f || f === 'u' || f === 'del' || f === 'f') return; PF.items[i][f] = f === 'n' ? Math.max(0, Math.min(200, Math.round(Number(e.target.value) || 0))) : e.target.value; gambarPf(); });
  box.addEventListener('click', (e) => { const d = e.target.closest('[data-f=del]'); if (!d) return; const i = idx(e); if (PF.items.length < 2) return; PF.items.splice(i, 1); PF.aktif = Math.min(PF.aktif, PF.items.length - 1); renderItemsPf(); gambarPf(); });
  $('pfTambahUkuran').addEventListener('click', () => { if (PF.items.length >= 6) return; const urut = ['2x3', '3x4', '4x6'], pakai = PF.items.map((x) => x.u), u = urut.find((x) => pakai.indexOf(x) < 0) || '3x4', p = u.split('x').map(Number); PF.items.push({ u, w: p[0], h: p[1], n: 4, f: PF.fi }); PF.aktif = PF.items.length - 1; renderItemsPf(); gambarPf(); });
  const pakaiLatar = () => { const f = FT(); if (f && !f.ganti) { f.ganti = true; hitungLatar(f); } };
  const setWarna = (c) => { PF.warna = c; pakaiLatar(); sinkronUi(); gambarPf(); };
  $('pfLatar').addEventListener('click', (e) => {
    if (e.target.closest('.pf-asli')) { const f = FT(); if (!f) return; f.ganti = false; hitungLatar(f); sinkronUi(); gambarPf(); return; }
    const b = e.target.closest('button[data-c]'); if (b) { $('pfWarna').value = b.dataset.c; setWarna(b.dataset.c); }
  });
  $('pfWarna').addEventListener('input', (e) => setWarna(e.target.value));
  $('pfGantiRow').addEventListener('click', () => { const f = FT(); if (!f) return; f.ganti = !f.ganti; hitungLatar(f); sinkronUi(); gambarPf(); });
  // Pakaian
  $('pfBusana').addEventListener('click', (e) => { const b = e.target.closest('button[data-b]'), f = FT(); if (!b || !f) return; f.bus = b.dataset.b; const d = PF_BUSANA[f.bus]; if (d) { f.busWarna = d.c; f.busDasiW = d.tie; f.dasi = d.dasi; f.busDy = 0; f.busS = 100; } sinkronUi(); gambarPf(); });
  $('pfTplUnggah').addEventListener('click', () => { if (!FT()) { gagal('Belum ada foto', 'Tambahkan foto pelanggan lebih dulu.'); return; } $('pfTplFile').click(); });
  $('pfTplFile').addEventListener('change', async (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; for (const x of fs) await tambahTplDariFile(x); });
  $('pfTplList').addEventListener('click', (e) => { const d = e.target.closest('[data-deltpl]'), f = FT(); if (d) { const id = d.dataset.deltpl, i = PF_TPL.findIndex((t) => t.id === id); if (i >= 0) PF_TPL.splice(i, 1); PF.fotos.forEach((x) => { if (x.bus === 'tpl:' + id) x.bus = 'asli'; }); simpanTpl(); sinkronUi(); gambarPf(); return; } const b = e.target.closest('button[data-tpl]'); if (b && f) { f.bus = 'tpl:' + b.dataset.tpl; f.busDy = 0; f.busS = 100; sinkronUi(); gambarPf(); } });
  muatTplTersimpan();
  $('pfWarnaBusana').addEventListener('input', (e) => { const f = FT(); if (f) { f.busWarna = e.target.value; gambarPf(); } });
  $('pfWarnaDasi').addEventListener('input', (e) => { const f = FT(); if (f) { f.busDasiW = e.target.value; gambarPf(); } });
  $('pfDasiRow').addEventListener('click', () => { const f = FT(); if (f) { f.dasi = !f.dasi; sinkronUi(); gambarPf(); } });
  $('pfBusDy').addEventListener('input', (e) => { const f = FT(); if (f) { f.busDy = Number(e.target.value); gambarPf(); } });
  $('pfBusS').addEventListener('input', (e) => { const f = FT(); if (f) { f.busS = Number(e.target.value); gambarPf(); } });
  const tunda = debounce(() => { const f = FT(); if (f) { hitungLatar(f, true); gambarPf(); } }, 220);
  $('pfTol').addEventListener('input', (e) => { const f = FT(); if (!f) return; f.tol = Number(e.target.value); $('pfTolN').textContent = f.tol; tunda(); });
  $('pfTepi').addEventListener('input', (e) => { const f = FT(); if (!f) return; f.tepi = Number(e.target.value); tunda(); });
  const FILT = ['halus', 'cerah', 'sat', 'hangat'];
  [['pfZoom', 'zoom', (v) => v / 100], ['pfX', 'x'], ['pfY', 'y'], ['pfTerang', 'terang'], ['pfKontras', 'kontras'], ['pfHalus', 'halus'], ['pfCerah', 'cerah'], ['pfSat', 'sat'], ['pfHangat', 'hangat']].forEach((q) => $(q[0]).addEventListener('input', (e) => {
    const f = FT(); if (!f) return; f[q[1]] = q[2] ? q[2](Number(e.target.value)) : Number(e.target.value);
    if (FILT.indexOf(q[1]) >= 0) { f.preset = 'kustom'; qsa('#pfPreset button').forEach((b) => b.classList.remove('on')); }
    gambarPf();
  }));
  $('pfPreset').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'), f = FT(); if (!b || !f) return; const pr = PF_PRESET[b.dataset.p]; if (!pr) return; f.preset = b.dataset.p; FILT.forEach((k) => { f[k] = pr[k]; }); f.bw = pr.bw; sinkronUi(); gambarPf(); });
  const bd = $('pfBanding'); ['pointerdown'].forEach((n) => bd.addEventListener(n, () => { PF.banding = true; gambarPf(); })); ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => bd.addEventListener(n, () => { if (PF.banding) { PF.banding = false; gambarPf(); } }));
  $('pfTajam').addEventListener('input', (e) => { PF.tajam = Number(e.target.value); gambarPf(); }); $('pfDpi').addEventListener('change', (e) => { PF.dpi = Number(e.target.value); });
  $('pfKertas').addEventListener('change', (e) => { PF.kertas = e.target.value; gambarPf(); });
  $('pfGarisRow').addEventListener('click', () => { $('pfGaris').classList.toggle('on'); PF.garis = $('pfGaris').classList.contains('on'); gambarPf(); });
  $('pfUnduh').addEventListener('click', unduhLembar); $('pfCetak').addEventListener('click', cetakLembar); $('pfKasir').addEventListener('click', pfKeKasir);
  // Kuas manual
  const mode = (m) => { PF.mode = PF.mode === m ? null : m; sinkronUi(); gambarPf(); };
  $('pfModeHapus').addEventListener('click', () => mode('h')); $('pfModePulih').addEventListener('click', () => mode('p'));
  $('pfKuas').addEventListener('input', (e) => { PF.brush = Number(e.target.value); gambarPf(); });
  $('pfUndo').addEventListener('click', () => { const f = FT(); if (f && f.strokes.length) { f.strokes.pop(); f.cache = {}; gambarPf(); } });
  $('pfBersih').addEventListener('click', () => { const f = FT(); if (f && f.strokes.length) { f.strokes = []; f.cache = {}; gambarPf(); } });
  // Geser dengan pointer, zoom dengan roda; saat mode kuas: melukis
  const cv = $('pfCrop'), titik = (e) => { const f = FT(), r = cv.getBoundingClientRect(), cx = (e.clientX - r.left) * cv.width / r.width, cy = (e.clientY - r.top) * cv.height / r.height; return { cx, cy, n: f && f.tf ? [(cx - f.tf.ox) / f.tf.dw, (cy - f.tf.oy) / f.tf.dh] : [0, 0] }; };
  cv.addEventListener('pointerdown', (e) => {
    const f = FT(); if (!f) return; try { cv.setPointerCapture(e.pointerId); } catch (x) { }
    if (PF.mode && f.ganti && f.tf) { const t = titik(e), st = { m: PF.mode, r: 0.004 + PF.brush / 100 * 0.05, p: [t.n] }; f.strokes.push(st); PF.drag = { st }; PF.cur = { x: t.cx, y: t.cy }; f.cache = {}; gambarPf(); return; }
    PF.drag = { x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', (e) => {
    const f = FT(); if (!f) return;
    if (PF.mode) { const t = titik(e); PF.cur = { x: t.cx, y: t.cy }; if (PF.drag && PF.drag.st) { PF.drag.st.p.push(t.n); f.cache = {}; } gambarPf(); return; }
    if (!PF.drag) return; const r = cv.getBoundingClientRect(), k = cv.width / r.width, im = f.srcP;
    const s0 = Math.max(cv.width / im.width, cv.height / im.height) * f.zoom, rx = (im.width * s0 - cv.width) / 2, ry = (im.height * s0 - cv.height) / 2;
    if (rx > 0.5) f.x = Math.max(-100, Math.min(100, f.x + (e.clientX - PF.drag.x) * k / rx * 100)); if (ry > 0.5) f.y = Math.max(-100, Math.min(100, f.y + (e.clientY - PF.drag.y) * k / ry * 100));
    PF.drag = { x: e.clientX, y: e.clientY }; $('pfX').value = f.x; $('pfY').value = f.y; gambarPf();
  });
  ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, () => { PF.drag = null; }));
  cv.addEventListener('pointerleave', () => { if (PF.cur) { PF.cur = null; gambarPf(); } });
  cv.addEventListener('wheel', (e) => { const f = FT(); if (!f) return; e.preventDefault(); f.zoom = Math.max(1, Math.min(3, f.zoom + (e.deltaY < 0 ? 0.06 : -0.06))); $('pfZoom').value = Math.round(f.zoom * 100); gambarPf(); }, { passive: false });
}

/* ───────────── Input uang berformat ribuan ───────────── */
function pasangUang(el, cb) {
  el.addEventListener('input', () => { const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); el.value = d ? ribu(d) : ''; if (cb) cb(d); });
  el.addEventListener('focus', () => { setTimeout(() => { try { el.select(); } catch (e) { } }, 0); });
}
function toggle(el, cb) { el.addEventListener('click', () => { el.classList.toggle('on'); if (cb) cb(el.classList.contains('on')); }); }

/* ───────────── Pengikatan event ───────────── */
function ikat() {
  // Login
  $('loginForm').addEventListener('submit', doLogin);
  $('pinEye').addEventListener('click', () => { const p = $('loginPin'), s = p.type === 'password'; p.type = s ? 'text' : 'password'; $('pinEye').innerHTML = ic(s ? 'eye-off' : 'eye'); p.focus(); });
  $('loginPin').addEventListener('input', () => { const n = $('loginPin').value.length; qsa('#pinDots i').forEach((d, i) => d.classList.toggle('on', i < n)); });
  $('rememberRow').addEventListener('click', () => $('swRemember').classList.toggle('on'));
  $('swRemember').classList.toggle('on', lsGet('d4_ingat', 1) !== 0);

  // Navigasi global
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) {
      const v = g.dataset.go;
      if (v === 'more') { buka('mMore'); return; }
      if (v === '__akun') { tutup('mMore'); buka('mMenu'); return; }
      tutup('mMore'); navigateTo(v); return;
    }
    const c = e.target.closest('[data-close]'); if (c) { tutup(c.dataset.close); return; }
    if (e.target.classList && e.target.classList.contains('ov') && e.target.id !== 'mConfirm') { tutup(e.target.id); return; }
    const pg = e.target.closest('[data-pg]');
    if (pg) { const [k, n] = pg.dataset.pg.split(':'); S.hal[k] = Math.max(1, Number(n)); renderView(S.view); return; }
    const f = e.target.closest('[data-file]'); if (f) { pratinjauBerkas(f.dataset.file, f.dataset.fn); return; }
    const a = e.target.closest('[data-act]'); if (a) aksi(a);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { const ov = qsa('.ov.open'); if (ov.length) { const t = ov[ov.length - 1]; if (t.id === 'mConfirm') $('cfBatal').click(); else tutup(t.id); } else if ($('drawer').classList.contains('open')) tutupDrawer(); else tutupKeranjang(); return; }
    const mengetik = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || ''));
    if (!S.me) return;
    if (e.key === 'F2') { e.preventDefault(); transaksiBaru(); }
    else if (e.key === 'F9') { e.preventDefault(); if (S.view === 'kasir' && S.cart.items.length) simpanTransaksi(); }
    else if (e.key === '/' && !mengetik && S.view === 'kasir') { e.preventDefault(); $('kSearch').focus(); }
    else if (e.key === 'Enter' && e.target.id === 'kSearch') { const l = $('kGrid').querySelector('.svc,.svr'); if (l) { tambahKeranjang(l.dataset.id); $('kSearch').select(); } }
  });

  // Topbar & menu
  $('btnTheme').addEventListener('click', () => setTema(temaSekarang() === 'dark' ? 'light' : 'dark', true));
  $('mmTema').addEventListener('click', () => setTema(temaSekarang() === 'dark' ? 'light' : 'dark', true));
  $('btnOrderBaru').addEventListener('click', transaksiBaru);
  $('btnCetakCepat').addEventListener('click', () => { navigateTo('kasir'); S.kat = 'Fotokopi & Print'; renderChipsKasir(); renderGrid(); });
  $('btnUser').addEventListener('click', () => buka('mMenu')); $('sbMenu').addEventListener('click', () => buka('mMenu'));
  $('mmSync').addEventListener('click', () => { tutup('mMenu'); alirkanAntrean(); sinkron(true); });
  $('mmPin').addEventListener('click', () => { tutup('mMenu'); ['pnLama', 'pnBaru', 'pnBaru2'].forEach((i) => { $(i).value = ''; }); $('pnErr').textContent = ''; buka('mPin'); });
  $('mmKeluar').addEventListener('click', async () => { tutup('mMenu'); if (S.antrean.length && !(await konfirmasi('Ada transaksi belum terkirim', S.antrean.length + ' transaksi masih menunggu koneksi. Jika keluar sekarang, transaksi tersebut tetap tersimpan di perangkat ini dan terkirim saat Anda masuk kembali.', 'Tetap keluar', true))) return; keluar(false); });
  $('mmSemua').addEventListener('click', async () => { tutup('mMenu'); if (await konfirmasi('Keluar dari semua perangkat?', 'Semua sesi akun Anda di perangkat lain akan diakhiri.', 'Keluar semua', true)) keluar(true); });
  $('pnOk').addEventListener('click', async () => {
    const l = $('pnLama').value, b = $('pnBaru').value, b2 = $('pnBaru2').value, er = $('pnErr');
    if (!l) { er.textContent = 'Isi PIN lama.'; return; } if (!/^\d{6}$/.test(b)) { er.textContent = 'PIN baru harus 6 digit angka.'; return; } if (b !== b2) { er.textContent = 'Ulangi PIN baru dengan benar.'; return; }
    const btn = $('pnOk'); setBtn(btn, true, 'Menyimpan…');
    try { const r = await rpc('apiGantiPin', S.token, l, b); if (!r.success) { er.textContent = r.message; return; } S.token = r.data.token; simpanSesi(); tutup('mPin'); ok('PIN berhasil diganti', 'Perangkat lain perlu masuk kembali.'); }
    catch (e) { er.textContent = 'Tidak dapat terhubung ke server.'; } finally { setBtn(btn, false); }
  });

  // Kasir
  $('kSearch').addEventListener('input', debounce(() => { S.cariK = $('kSearch').value; renderGrid(); }, 90));
  $('kChips').addEventListener('click', (e) => { const b = e.target.closest('[data-kat]'); if (!b) return; S.kat = b.dataset.kat; renderChipsKasir(); renderGrid(); });
  $('kGrid').addEventListener('click', (ev) => {
    const r = ev.target.closest('[data-rq]'); if (r) { const id = r.closest('[data-id]').dataset.id, it = S.cart.items.find((i) => i.id === id); if (it) ubahQty(id, it.j + Number(r.dataset.rq)); return; }
    if (ev.target.closest('.stepper')) return;
    const b = ev.target.closest('.svc,.svr'); if (b) tambahKeranjang(b.dataset.id);
  });
  $('lyFotoPilih').addEventListener('click', () => $('lyFotoFile').click());
  $('lyFotoFile').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { const k = await kecilkanFoto(f, 640); FOTO_LY = { baru: k, hapus: false }; tampilFotoLy(k.url); } catch (x) { $('lyErr').textContent = x.message; } });
  $('lyFotoHapus').addEventListener('click', () => { FOTO_LY = { baru: null, hapus: true }; tampilFotoLy(null); });
  $('kUrut').addEventListener('change', (e) => { S.urut = e.target.value; lsSet('d4_urut', S.urut); renderGrid(); });
  $('kGrid').addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('svc')) { ev.preventDefault(); tambahKeranjang(ev.target.dataset.id); } });
  $('kView').addEventListener('click', (ev) => { const b = ev.target.closest('[data-view]'); if (b) { S.tampil = b.dataset.view; lsSet('d4_view', S.tampil); renderGrid(); } });
  $('cartItems').addEventListener('click', (e) => {
    const row = e.target.closest('.ci'); if (!row) return; const id = row.dataset.id, it = S.cart.items.find((i) => i.id === id); if (!it) return;
    const q = e.target.closest('[data-q]'); if (q) { ubahQty(id, it.j + Number(q.dataset.q)); return; } if (e.target.closest('[data-del]')) ubahQty(id, 0);
  });
  $('cartItems').addEventListener('change', (e) => { if (e.target.matches('[data-qty]')) ubahQty(e.target.closest('.ci').dataset.id, Number(e.target.value) || 1); });
  [['cNama', 'nama'], ['cHp', 'hp'], ['cCatatan', 'catatan'], ['cDeadline', 'deadline']].forEach((p) => $(p[0]).addEventListener('input', () => { S.cart[p[1]] = $(p[0]).value; simpanKeranjang(); }));
  pasangUang($('cDiskon'), (d) => { S.cart.diskon = Number(d) || 0; renderCart(); simpanKeranjang(); });
  pasangUang($('cDibayar'), (d) => { S.cart.dibayar = d; renderCart(); simpanKeranjang(); });
  $('segMetode').addEventListener('click', (e) => { const b = e.target.closest('[data-metode]'); if (b) { S.cart.metode = b.dataset.metode; renderCart(); simpanKeranjang(); } });
  $('segStatus').addEventListener('click', (e) => { const b = e.target.closest('[data-status]'); if (b) { S.cart.status = b.dataset.status; S.cart.dibayar = ''; $('cDibayar').value = ''; renderCart(); simpanKeranjang(); } });
  $('quickPay').addEventListener('click', (e) => { const b = e.target.closest('[data-pay]'); if (b) { S.cart.dibayar = b.dataset.pay; $('cDibayar').value = ribu(b.dataset.pay); renderCart(); simpanKeranjang(); } });
  $('cLangsung').addEventListener('click', () => { S.cart.langsung = !S.cart.langsung; renderCart(); simpanKeranjang(); });
  $('btnSimpan').addEventListener('click', simpanTransaksi);
  $('btnReset').addEventListener('click', () => resetKeranjang(true));
  $('cartBar').addEventListener('click', bukaKeranjang); $('cartClose').addEventListener('click', tutupKeranjang);

  // Nota
  $('nCetak').addEventListener('click', () => { const t = trxNota(); if (t) cetakNota(t); });
  $('nPdf').addEventListener('click', () => S.nota && unduhPdfNota(S.nota.id, $('nPdf')));
  $('nFile').addEventListener('click', () => $('fileInput').click());
  $('nDetail').addEventListener('click', () => { if (S.nota) { tutup('mNota'); bukaDetail(S.nota.id); } });
  $('nBaru').addEventListener('click', transaksiBaru);
  $('fileInput').addEventListener('change', (e) => { const f = e.target.files[0]; const id = S.nota && $('mNota').classList.contains('open') ? S.nota.id : S.detailId; e.target.value = ''; if (f) unggahBerkas(id, f); });
  $('pvUnduh').addEventListener('click', () => { if (pvBlob) unduhBlob(pvBlob, pvNama || 'berkas'); });
  $('dtClose').addEventListener('click', tutupDrawer); $('dov').addEventListener('click', tutupDrawer);

  // Pesanan & riwayat
  $('pTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { S.tabP = b.dataset.tab; S.hal.pesanan = 1; renderView('pesanan'); } });
  $('pSearch').addEventListener('input', debounce(() => { S.hal.pesanan = 1; renderView('pesanan'); }, 150));
  ['pBayar', 'pTanggal'].forEach((i) => $(i).addEventListener('change', () => { S.hal.pesanan = 1; renderView('pesanan'); }));
  $('btnRefresh').addEventListener('click', () => { alirkanAntrean(); sinkron(true); });
  $('rSearch').addEventListener('input', debounce(() => { S.hal.riwayat = 1; renderView('riwayat'); }, 150));
  ['rPeriode', 'rStatus', 'rMetode', 'rKasir'].forEach((i) => $(i).addEventListener('change', () => { S.hal.riwayat = 1; renderView('riwayat'); }));
  $('rMuat').addEventListener('click', () => muatLama($('rMuat')));
  $('rExpX').addEventListener('click', () => ekspor('x', 'Riwayat Transaksi', headRiwayat, barisRiwayat()));
  $('rExpP').addEventListener('click', () => ekspor('p', 'Riwayat Transaksi', headRiwayat, barisRiwayat()));

  // Pelunasan, batal
  pasangUang($('yaNominal')); $('yaOk').addEventListener('click', simpanBayar);
  $('yaQuick').addEventListener('click', (e) => { const b = e.target.closest('[data-pay]'); if (b) $('yaNominal').value = ribu(b.dataset.pay); });
  $('bOk').addEventListener('click', simpanBatal);

  // Pengeluaran
  $('eTambah').addEventListener('click', () => bukaExp('')); pasangUang($('exNominal')); $('exOk').addEventListener('click', simpanExp);
  ['eBulan', 'eKat'].forEach((i) => $(i).addEventListener('change', () => renderView('pengeluaran')));

  // Dashboard & laporan
  $('dSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-dp]'); if (b) { S.dPeriode = b.dataset.dp; renderView('dashboard'); } });
  $('lTerapkan').addEventListener('click', () => renderView('laporan'));
  $('lTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { S.lTab = b.dataset.tab; renderView('laporan'); } });
  ['lKat', 'lMetode', 'lKasir', 'lDari', 'lSampai'].forEach((i) => $(i).addEventListener('change', () => renderView('laporan')));
  $('lMuat').addEventListener('click', async () => { const d = $('lDari').value; if (await muatRentang(d, tambahHari(S.sejak, -1), $('lMuat'))) ok('Data periode dimuat'); });
  $('lExpX').addEventListener('click', () => S.lap && ekspor('x', S.lap.judul, S.lap.head, S.lap.rows, S.lap.foot));
  $('lExpP').addEventListener('click', () => S.lap && ekspor('p', S.lap.judul, S.lap.head, S.lap.rows, S.lap.foot));

  ikatStok(); ikatPasFoto();
  // Layanan, pengguna, pengaturan
  $('yTambah').addEventListener('click', () => bukaLayanan('')); $('lyOk').addEventListener('click', simpanLayanan); pasangUang($('lyHarga')); $('lyAktifRow').addEventListener('click', () => $('lyAktif').classList.toggle('on'));
  $('yCari').addEventListener('input', debounce(() => renderView('layanan'), 120)); ['yKat', 'yStatus'].forEach((i) => $(i).addEventListener('change', () => renderView('layanan')));
  $('uTambah').addEventListener('click', () => bukaUser('')); $('usOk').addEventListener('click', simpanUser); $('usAktifRow').addEventListener('click', () => $('usAktif').classList.toggle('on')); $('uLogRefresh').addEventListener('click', muatLog);
  $('usPin').addEventListener('input', () => { $('usPin').value = $('usPin').value.replace(/\D/g, '').slice(0, 6); });
  $('cfgArsip').addEventListener('click', () => $('swArsip').classList.toggle('on'));
  $('cfgQrisPilih').addEventListener('click', () => $('cfgQrisFile').click());
  $('cfgQrisFile').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    if (f.size > 3.6 * 1024 * 1024) { gagal('Gambar terlalu besar', 'Maksimal ±3,5 MB.'); return; }
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(f); });
    try { const r = await rpc('apiQrisSimpan', S.token, f.name, f.type, b64); if (!r.success) { gagal('Gagal menyimpan QRIS', r.message); return; } S.konfig = r.data; lsDel('d4_qris'); ok('QRIS tersimpan'); simpanSnap(); renderQrisPengaturan(); pastikanQris(); renderCart(); }
    catch (x) { gagal('Tidak terkirim', 'Periksa koneksi.'); }
  });
  $('cfgQrisHapus').addEventListener('click', async () => {
    try { const r = await rpc('apiPengaturanSimpan', S.token, { QRIS_FILE_ID: '' }); if (r.success) { S.konfig = r.data; lsDel('d4_qris'); renderQrisPengaturan(); renderCart(); ok('QRIS dihapus'); } else gagal('Gagal', r.message); } catch (x) { gagal('Tidak terkirim', 'Periksa koneksi.'); }
  });
  $('cfgSimpan').addEventListener('click', simpanPengaturan);
  $('cfgTrigger').addEventListener('click', async () => { const b = $('cfgTrigger'); setBtn(b, true, 'Menjadwalkan…'); try { const r = await rpc('apiPasangTrigger', S.token); r.success ? ok('Terjadwal', r.data === null ? r.message : '') : gagal('Gagal', r.message); } catch (e) { gagal('Tidak terkirim', 'Periksa koneksi.'); } finally { setBtn(b, false); } });

  // Jaringan & visibilitas
  window.addEventListener('online', () => { S.online = true; perbaruiStatusSync(); toast('Kembali online', S.antrean.length ? 'Mengirim ' + S.antrean.length + ' transaksi tertunda…' : '', 'ok'); alirkanAntrean().then(() => sinkron(false)); });
  window.addEventListener('offline', () => { S.online = false; perbaruiStatusSync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token) { alirkanAntrean(); if (Date.now() - (S._sync0 || 0) > 20000) { S._sync0 = Date.now(); sinkron(false); } } });
  window.addEventListener('beforeunload', (e) => { if (S.antrean.length) { e.preventDefault(); e.returnValue = ''; } });
  setInterval(perbaruiChipWaktu, 30000);
}

/* ───────────── Aksi delegasi (tombol dinamis) ───────────── */
function aksi(a) {
  const id = a.dataset.id;
  switch (a.dataset.act) {
    case 'detail': bukaDetail(id); break;
    case 'maju': ubahKerja(id, a.dataset.v); break;
    case 'kerja': ubahKerja(id, a.dataset.v); break;
    case 'bayar': bukaBayar(id); break;
    case 'batal': bukaBatal(id); break;
    case 'cetak': { const t = S.trx.get(id); if (t) cetakNota(t); break; }
    case 'pdf': unduhPdfNota(id, a); break;
    case 'upload': S.detailId = id; $('fileInput').click(); break;
    case 'edit-exp': bukaExp(id); break;
    case 'hapus-exp': hapusExp(id); break;
    case 'edit-lay': bukaLayanan(id); break;
    case 'edit-brg': bukaBarang(id); break;
    case 'hapus-lay': hapusLayanan(id, a); break;
    case 'hapus-brg': hapusBarang(id, a); break;
    case 'stok-in': bukaStokIn(id, 'Masuk'); break;
    case 'stok-opname': bukaStokIn(id, 'Koreksi'); break;
    case 'edit-resep': bukaResep(id); break;
    case 'edit-user': bukaUser(id); break;
    case 'muat-lama': { const bln = $('eBulan').value; muatRentang(bln + '-01', tambahHari(S.sejak, -1), a).then((b) => b && ok('Data dimuat')); break; }
  }
}
function transaksiBaru() {
  tutup('mNota'); tutupDrawer(); navigateTo('kasir'); S.cariK = ''; $('kSearch').value = ''; renderGrid();
  if (window.innerWidth > 767) setTimeout(() => $('kSearch').focus(), 60);
}

/* ───────────── Mulai ───────────── */
function init() {
  bangunSegKasir(); ikat(); sinkronFormKeranjang();
  setTema(temaSekarang(), false);
  perbaruiChipWaktu(); perbaruiStatusSync();
  mulaiDariSnapshot();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();