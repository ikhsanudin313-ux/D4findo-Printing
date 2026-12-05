# Panduan Migrasi D4FINDO PRINTING — Backend GAS + Frontend GitHub Pages (PWA)

Data Anda (Spreadsheet & Drive) **tidak berubah**. Yang diganti: cara aplikasi dibuka. Sebelumnya dibuka langsung dari Apps Script; sekarang tampilan ada di GitHub Pages dan Apps Script hanya melayani data (JSON).

## A. Backend (Google Apps Script)
1. Buka proyek Apps Script D4FINDO yang sudah ada.
2. Buka `Kode.gs` → hapus isinya → tempel seluruh `Kode.gs` baru → Simpan.
3. Anda boleh **menghapus** file `Index`, `Stylesheet`, `JavaScript` (HTML) di proyek — sudah tidak dipakai. `appsscript.json` tidak berubah.
4. **Deploy → Manage deployments → ikon pensil (Edit) → Version: New version → Deploy.** (Pakai deployment yang sama agar URL `/exec` tetap.)
   Pastikan: *Execute as: Me*, *Who has access: Anyone*.
5. Salin URL Web App (`https://script.google.com/macros/s/.../exec`).
6. Uji: tempel URL itu di browser → harus tampil `{"success":true,"app":"D4FINDO PRINTING",...}`.

## B. Frontend
1. Ekstrak `d4findo-frontend.zip` ke satu folder (mis. `C:\d4findo`). **Folder inilah yang di-`git init`.** Di dalamnya langsung terlihat `index.html`, `css`, `js`.
2. Buka `js/config.js`, ganti `GANTI_DENGAN_URL_WEB_APP_ANDA/exec` dengan URL dari langkah A.5.
3. Ikuti langkah GitHub (Git, repo Public, push, Settings → Pages → main / root).
4. Buka `https://USERNAME.github.io/NAMA-REPO/` dan masuk dengan PIN seperti biasa.

## C. Pasang di HP
- Android (Chrome): buka alamat situs → tombol **Pasang** atau menu ⋮ → Instal aplikasi.
- iPhone (Safari): Bagikan → Tambah ke Layar Utama.

## D. Update berikutnya
- Ubah backend: tempel Kode.gs baru → Deploy → Manage deployments → Edit → New version.
- Ubah frontend: `git add .` → `git commit -m "update"` → `git push` (tunggu 1–2 menit, Ctrl+Shift+R).

## Catatan keamanan
URL `/exec` bukan rahasia. Semua data dilindungi login PIN dan pemeriksaan peran di server; frontend tidak menyimpan kunci apa pun.

## E. Pembaruan frontend (cara cepat)
1. Ekstrak `d4findo-frontend-update.zip` **ke dalam folder repo yang sama** (pilih *Replace/Timpa semua*). Paket ini sengaja **tanpa** `js/config.js`, jadi URL Web App Anda tidak tertimpa.
2. Buka PowerShell di folder itu, lalu jalankan:
   `git add .` → `git commit -m "update"` → `git push`
3. Tunggu 1–2 menit, buka situs, tekan Ctrl+Shift+R. Di HP: tutup aplikasi lalu buka lagi (jika belum berubah, buka sekali di browser).

## F. Fitur baru: barang dagangan, stok otomatis, laba rugi harian
**Wajib (sekali):** ganti isi `Kode.gs` di Apps Script dengan versi terbaru → **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy** (URL tidak berubah). Lalu update frontend seperti bagian E.

1. **Jual pena/buku/ATK:** menu *Stok & Modal* → *Tambah Barang* → isi nama, stok awal, harga beli → isi kolom **"Harga jual per satuan"**. Barang muncul di Kasir (kategori "Barang & ATK"); setiap terjual stok berkurang otomatis dan labanya tercatat.
2. **Fotokopi mengurangi kertas:** otomatis jika layanan fotokopi punya "resep" bahan kertas (menu *Stok & Modal → tab Modal & Margin → Atur modal*; mis. 1 lembar fotokopi = 1 lembar Kertas HVS). Layanan yang belum terhubung ke stok diberi tanda kuning **"Belum terhubung ke stok"** dan dihitung di kartu ringkasan.
3. **Laba rugi harian tercatat:** menu *Laporan* → kotak "Pencatatan laba rugi harian" → **Aktifkan otomatis** (pertama kali Google akan meminta izin pemicu waktu; setujui). Setiap jam, rekap hari ini & kemarin ditulis ke sheet **Laporan_Harian** (omzet, modal, laba kotor, biaya, laba bersih). Tombol *Catat rentang tanggal ini* mengisi riwayat hari-hari sebelumnya.

## G. Sambungkan kertas otomatis
Menu *Stok & Modal* → tombol **Sambungkan kertas otomatis**. Aplikasi mencocokkan layanan (fotokopi/print/cetak foto) dengan kertas yang ukurannya sama (A4, F4, A3, 4R, dll), lalu menampilkan daftar untuk Anda setujui. Hasilnya: 1 lembar terjual = 1 lembar kertas berkurang. Hanya layanan yang belum punya resep yang disentuh.
