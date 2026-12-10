# Panduan Pemasangan Absensi Aster

Ada dua bagian: **backend** (Google Sheet + Google Drive lewat Apps Script) dan **aplikasi** (index.html yang dibungkus jadi APK).

## Bagian 1. Backend (Google Sheet dan Drive)

1. Buka Google Sheets, buat spreadsheet baru, beri nama misalnya "Absensi Aster".
2. Menu **Ekstensi > Apps Script**.
3. Hapus isi file `Code.gs` bawaan, lalu tempel seluruh isi file `Code.gs` dari folder ini. Simpan.
4. Klik **Terapkan (Deploy) > Deployment baru**.
   - Jenis: **Aplikasi web**
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
5. Klik Terapkan, lalu izinkan akses saat diminta (Sheet dan Drive). Jika muncul peringatan "Google belum memverifikasi aplikasi ini", pilih Lanjutan > Buka (tidak aman). Itu normal karena skrip dibuat sendiri.
6. Salin **URL aplikasi web** (berakhiran `/exec`).

Sheet "Absensi" dan folder Drive "Foto Absensi Aster" dibuat otomatis saat absen pertama masuk.

Kolom di sheet: No, Tanggal, Hari, Nama, Jam Masuk, Jam Keluar, Shift. Ditambah Jabatan, Foto Masuk, Foto Keluar (link foto), dan satu kolom tersembunyi untuk perhitungan.

## Bagian 2. Aplikasi

1. Buka `index.html` dengan text editor. Ganti baris:
   `const API_URL = 'GANTI_DENGAN_URL_WEB_APP_APPS_SCRIPT';`
   dengan URL `/exec` dari langkah 6 di atas.
2. Unggah seluruh isi folder (index.html, manifest.json, sw.js, icon-192.png, icon-512.png) ke hosting HTTPS gratis, misalnya:
   - GitHub Pages, atau
   - Netlify (drag and drop folder di app.netlify.com/drop)
3. Buka alamat hosting di Chrome HP untuk uji coba. Izinkan lokasi dan kamera.

## Bagian 3. Jadi APK

Cara paling mudah:

1. Buka **pwabuilder.com**, masukkan alamat hosting dari Bagian 2.
2. Klik **Package for stores > Android**, pilih opsi APK (bukan hanya AAB), lalu unduh.
3. Kirim file APK ke HP security dan petugas kebersihan, lalu instal (izinkan "instal dari sumber tidak dikenal").
4. Saat pertama dibuka, pilih **Izinkan** untuk lokasi dan kamera.

Jika memakai versi yang ditandatangani untuk Play Store, simpan file keystore baik-baik.

## Aturan yang dipakai

- Lokasi: -6.9789984811900165, 107.67441391478938, radius 500 m. Dicek di aplikasi **dan** di server.
- Akurasi GPS lebih buruk dari 150 m ditolak.
- Waktu diambil dari server (WIB), bukan jam HP, jadi tidak bisa diubah dari HP.
- Security: masuk 06.30 sampai 18.29 dicatat shift **Siang**, selain itu **Malam**. Shift malam yang masuk pukul 19.00 dan keluar pukul 07.00 esok harinya tetap tercatat di baris yang sama.
- Kebersihan: Senin sampai Sabtu, absen masuk dibuka 07.30 sampai 12.00.
- Absen keluar dicocokkan dengan nama yang sama persis (huruf besar/kecil diabaikan). Satu orang tidak bisa absen masuk dua kali sebelum absen keluar.

Semua jam dan toleransi bisa diubah di bagian `CFG` pada `Code.gs`. Setelah mengubah `Code.gs`, buat **Deployment baru** (atau Kelola deployment > Edit > Versi baru) agar perubahan berlaku.

## Catatan

- GPS palsu (fake GPS) tidak bisa dicegah 100% oleh aplikasi berbasis web. Foto selfie berstempel waktu dan koordinat membantu pemeriksaan manual.
- Perlu koneksi internet saat absen. Jika sinyal buruk, pesan gagal akan muncul dan petugas bisa mencoba lagi.
- Karena nama diketik manual, minta petugas menulis nama dengan ejaan yang sama setiap kali. Nama tersimpan otomatis di HP setelah pertama kali diisi.
