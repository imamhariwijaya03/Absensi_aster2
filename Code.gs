/**
 * Backend Absensi Aster (Google Apps Script)
 * Menulis ke Google Sheet dan menyimpan foto ke Google Drive.
 * Cara pasang ada di PANDUAN.md.
 */

const CFG = {
  // Isi dengan ID spreadsheet (bagian di antara /d/ dan /edit pada alamat Google Sheet).
  // Wajib jika skrip dibuat dari script.google.com. Boleh kosong jika skrip dibuat
  // lewat Ekstensi > Apps Script dari dalam spreadsheet.
  SPREADSHEET_ID: '',
  SHEET_NAME: 'Absensi',
  FOLDER_NAME: 'Foto Absensi Aster',   // dibuat otomatis di Drive jika belum ada
  LAT: -6.9789984811900165,
  LNG: 107.67441391478938,
  RADIUS_M: 500,
  MAX_AKURASI_M: 150,
  TZ: 'Asia/Jakarta',

  // Security: menit sejak 00:00. Siang = 06:30 s/d 18:29, selain itu Malam.
  // (Toleransi 30 menit sebelum pergantian shift.)
  SIANG_MULAI: 6 * 60 + 30,
  MALAM_MULAI: 18 * 60 + 30,

  // Kebersihan: Senin-Sabtu. Masuk boleh mulai 07:30 sampai 12:00.
  KEBERSIHAN_HARI: [1, 2, 3, 4, 5, 6],
  KEBERSIHAN_MASUK_DARI: 7 * 60 + 30,
  KEBERSIHAN_MASUK_SAMPAI: 12 * 60,
};

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HEADER = ['No', 'Tanggal', 'Hari', 'Nama', 'Jam Masuk', 'Jam Keluar', 'Shift',
                'Jabatan', 'Foto Masuk', 'Foto Keluar', 'Waktu Masuk (ms)'];

function doGet() {
  return out({ ok: true, msg: 'API absensi aktif.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    return out(proses(d));
  } catch (err) {
    return out({ ok: false, msg: 'Terjadi kesalahan: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function norm(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function jarakMeter(lat1, lng1, lat2, lng2) {
  const R = 6371000, t = x => x * Math.PI / 180;
  const a = Math.sin(t(lat2 - lat1) / 2) ** 2 +
            Math.cos(t(lat1)) * Math.cos(t(lat2)) * Math.sin(t(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function getSheet() {
  const ss = CFG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CFG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Spreadsheet tidak ditemukan. Isi SPREADSHEET_ID di Code.gs.');
  let sh = ss.getSheetByName(CFG.SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CFG.SHEET_NAME);
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold').setBackground('#0f4c5c').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange('B:G').setNumberFormat('@'); // simpan sebagai teks agar tidak diubah otomatis
    sh.getRange('H:H').setNumberFormat('@');
    sh.hideColumns(11);
  }
  return sh;
}

function getFolder() {
  const it = DriveApp.getFoldersByName(CFG.FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CFG.FOLDER_NAME);
}

function simpanFoto(dataUrl, namaFile) {
  const b64 = String(dataUrl).split(',')[1];
  if (!b64) throw new Error('Foto tidak valid.');
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', namaFile);
  const file = getFolder().createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return file.getUrl();
}

function proses(d) {
  const jenis = d.jenis;
  const jabatan = d.jabatan === 'kebersihan' ? 'Kebersihan' : 'Security';
  const nama = String(d.nama || '').trim().replace(/\s+/g, ' ');

  if (jenis !== 'masuk' && jenis !== 'keluar') return { ok: false, msg: 'Jenis absen tidak dikenal.' };
  if (nama.length < 2) return { ok: false, msg: 'Nama harus diisi.' };
  if (!d.foto) return { ok: false, msg: 'Foto wajib diambil.' };

  // Validasi lokasi di server (tidak hanya di aplikasi)
  const lat = Number(d.lat), lng = Number(d.lng), akurasi = Number(d.akurasi);
  if (!isFinite(lat) || !isFinite(lng)) return { ok: false, msg: 'Lokasi tidak terbaca.' };
  if (akurasi > CFG.MAX_AKURASI_M) return { ok: false, msg: 'Sinyal GPS terlalu lemah. Coba di tempat terbuka.' };
  const jarak = jarakMeter(lat, lng, CFG.LAT, CFG.LNG);
  if (jarak > CFG.RADIUS_M) {
    return { ok: false, msg: 'Anda berada ' + Math.round(jarak) + ' m dari Aster. Absen hanya bisa dalam radius ' + CFG.RADIUS_M + ' m.' };
  }

  // Waktu memakai jam server (WIB), bukan jam HP
  const now = new Date();
  const tanggal = Utilities.formatDate(now, CFG.TZ, 'dd/MM/yyyy');
  const jam = Utilities.formatDate(now, CFG.TZ, 'HH:mm:ss');
  const hari = HARI[Number(Utilities.formatDate(now, CFG.TZ, 'u')) % 7]; // u: 1=Senin..7=Minggu
  const menit = Number(Utilities.formatDate(now, CFG.TZ, 'H')) * 60 + Number(Utilities.formatDate(now, CFG.TZ, 'm'));
  const idxHari = Number(Utilities.formatDate(now, CFG.TZ, 'u')) % 7; // 0=Minggu

  const sh = getSheet();
  const last = sh.getLastRow();
  const data = last > 1 ? sh.getRange(2, 1, last - 1, HEADER.length).getValues() : [];

  // cari baris yang masih terbuka (belum keluar) untuk nama + jabatan yang sama
  let barisTerbuka = -1;
  for (let i = data.length - 1; i >= 0; i--) {
    if (norm(data[i][3]) === norm(nama) && data[i][7] === jabatan && data[i][4] && !data[i][5]) {
      barisTerbuka = i; break;
    }
  }

  if (jenis === 'masuk') {
    let shift = '-';
    if (jabatan === 'Kebersihan') {
      if (CFG.KEBERSIHAN_HARI.indexOf(idxHari) < 0) return { ok: false, msg: 'Petugas kebersihan tidak bertugas hari ' + hari + '.' };
      if (menit < CFG.KEBERSIHAN_MASUK_DARI) return { ok: false, msg: 'Absen masuk kebersihan dibuka mulai 07.30.' };
      if (menit > CFG.KEBERSIHAN_MASUK_SAMPAI) return { ok: false, msg: 'Jam kerja kebersihan sudah selesai (sampai 12.00).' };
      shift = 'Siang';
    } else {
      shift = (menit >= CFG.SIANG_MULAI && menit < CFG.MALAM_MULAI) ? 'Siang' : 'Malam';
    }

    if (barisTerbuka >= 0) {
      const umurJam = (now.getTime() - Number(data[barisTerbuka][10])) / 3600000;
      if (umurJam < 16) {
        return { ok: false, msg: nama + ' sudah absen masuk pukul ' + data[barisTerbuka][4] + ' dan belum absen keluar.' };
      }
      // lebih dari 16 jam: dianggap lupa absen keluar, baris lama dibiarkan kosong
    }

    const url = simpanFoto(d.foto, 'masuk_' + nama + '_' + tanggal.replace(/\//g, '-') + '_' + jam.replace(/:/g, '.') + '.jpg');
    const no = last; // header di baris 1 -> nomor = jumlah baris data + 1
    sh.appendRow([no, tanggal, hari, nama, jam, '', shift, jabatan, url, '', now.getTime()]);
    return { ok: true, msg: 'Absen masuk berhasil, ' + nama + '. ' + hari + ' ' + tanggal + ' pukul ' + jam + (jabatan === 'Security' ? ' (shift ' + shift.toLowerCase() + ')' : '') + '.' };
  }

  // keluar
  if (barisTerbuka < 0) return { ok: false, msg: 'Belum ada absen masuk atas nama ' + nama + '. Pastikan nama sama persis dengan saat absen masuk.' };
  const rowNum = barisTerbuka + 2;
  const url = simpanFoto(d.foto, 'keluar_' + nama + '_' + tanggal.replace(/\//g, '-') + '_' + jam.replace(/:/g, '.') + '.jpg');
  sh.getRange(rowNum, 6).setValue(jam);
  sh.getRange(rowNum, 10).setValue(url);
  return { ok: true, msg: 'Absen keluar berhasil, ' + nama + '. ' + hari + ' ' + tanggal + ' pukul ' + jam + '. Terima kasih.' };
}
