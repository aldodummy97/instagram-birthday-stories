# ![Instagram Birthday Stories via GAS](./header.png)

Jadwalkan ucapan ulang tahun dari Google Drive ke Instagram Story menggunakan Google Apps Script. Cukup siapkan satu gambar per orang. Tanggal di nama file berulang setiap tahun.

## Cara kerja

- Sekitar 06.00–06.30 WIB, skrip membaca folder gambar, memperbarui Google Sheets, dan mengirim ringkasan WhatsApp jika ada antrean.
- Mulai 10.00 WIB, setiap pemicu memproses satu Story. Pemicu berikutnya dibuat hanya jika masih ada antrean. Jeda minimum 10 menit setelah publikasi.
- Cloudinary menggabungkan gambar diam dengan satu dari sepuluh video bermusik. Urutan musik diacak per putaran. Jika pemrosesan video gagal sebelum publikasi atau pemakaian kredit mencapai 85%, skrip mencoba foto.
- LogStory mencatat hasil Instagram dan pengiriman WhatsApp secara terpisah. Kegagalan sebelum publikasi dapat dicoba ulang hingga dua kali. Status CEK menahan pengiriman ulang otomatis.

## Persiapan

1. Gunakan akun Instagram Business dengan akses publikasi Story melalui Meta Graph API. Kode memakai graph.facebook.com, ID akun Instagram dan token yang cocok dengan konfigurasi tersebut.
2. Siapkan akun Cloudinary dengan akses unggah, hapus, dan laporan penggunaan, serta perangkat Fonnte yang tersambung.
3. Buat folder gambar privat di Drive. Simpan gambar langsung di folder dengan format MMDD_Nama.png atau JPG, misalnya 0214_Contoh.png untuk 14 Februari. Gunakan rasio 9:16. Hasil konversi JPEG dibatasi 8.000.000 byte. Tanggal 29 Februari hanya diproses pada tahun kabisat.
4. Siapkan ZIP privat berisi track_1.mp4 hingga track_10.mp4 di tingkat teratas. Masing-masing berupa video latar 10 detik, 1080 × 1920, H.264 dengan audio AAC yang boleh dipublikasikan. Durasi mengikuti video sumber. Sesuaikan daftar MUSIC dalam kode jika judul musik berbeda.
5. Buat spreadsheet privat. Buka **Extensions → Apps Script** dan salin semua isi [Code.gs](Code.gs) ke editor. Gunakan runtime V8 dan zona waktu Asia/Jakarta. Tidak perlu deploy sebagai Web App.

## Script Properties

Buka **Project Settings → Script Properties → Add script property**. Simpan satu nilai per baris. Jangan menyertakan tanda kutip atau menuliskan nilai asli di repositori.

| Nama | Isi |
| --- | --- |
| FOLDER_ID | ID folder gambar Drive |
| MUSIC_ZIP_ID | ID file ZIP musik, bukan ID folder |
| MUSIC_PREFIX | Opsional. Awalan nama MP4, default track_ |
| TEST_MMDD | Empat digit tanggal yang memiliki gambar uji, misalnya 0214 |
| BRAND_NAME | Opsional. Judul menu, dashboard dan pesan |
| IG_ID | ID akun Instagram sebagai teks |
| IG_USERNAME | Username tanpa @ |
| IG_TOKEN | Token Meta tanpa awalan Bearer |
| CLOUD_NAME | Cloud name Cloudinary |
| CLOUD_KEY | API key Cloudinary |
| CLOUD_SECRET | API secret Cloudinary |
| FONNTE_TOKEN | Token perangkat pengirim |
| WA_TARGET | Nomor penerima dengan kode negara |
| LIVE | NO selama pengujian |
| MUSIC | NO selama pengujian |

Untuk migrasi, jalankan hentikan di versi lama dan simpan salinan kode privat. Pertahankan LogStory serta properti yang sudah ada. Isi properti baru, termasuk MUSIC_PREFIX jika nama file berbeda. Gunakan satu akun pemilik trigger.

## Uji dan aktifkan

Jalankan fungsi berikut dari editor secara berurutan. Periksa izin Google saat diminta.

| Fungsi | Hasil |
| --- | --- |
| setup | Membuat atau menyinkronkan DASHBOARD, DATABASE dan LogStory |
| simulasiTanggal | Mengecek konversi file untuk TEST_MMDD |
| cekAkun dan cekKuota | Memeriksa identitas akun dan pemakaian kredit |
| tesWA | Mengirim pesan uji sungguhan ke WA_TARGET |
| siapkanMusik | Mengekstrak ZIP ke My Drive, menyimpan ID file dan menguji satu video |
| pratinjau | Menghitung gambar yang cocok hari ini |
| aktifkanV42 | Mengaktifkan LIVE dan MUSIC serta memasang jadwal |

Periksa MP4 di My Drive dan tunggu FINISHED sebelum aktivasi. Uji video mengirim media ke Cloudinary dan Meta tanpa menerbitkannya. Jika diperlukan, ulangi dengan ujiVideo. Jalankan siapkanMusik kembali setelah mengganti ZIP.

**Aktivasi setelah 10.00 WIB dapat langsung menjadwalkan Story hari ini.** Matikan penjadwal lain terlebih dahulu. Gunakan hentikan untuk menghentikan otomatisasi. Jangan menjalankan kirim41 secara manual untuk pengujian.

## Operasional dan privasi

- Periksa Triggers untuk pemicu harian pagi. kirim41 dan ulangPagi41 bersifat sementara. Tidak ada polling per menit.
- TERBIT berarti API mengembalikan ID publikasi. Untuk CEK, periksa Instagram sebelum tindakan manual. Jangan mengganti nama gambar yang sudah terbit pada hari yang sama.
- Jika autentikasi gagal, cek izin serta masa berlaku token di Meta dan perbarui IG_TOKEN. Tidak ada penyegaran token otomatis.
- Spreadsheet memuat nama, tanggal dan ID Drive. Fonnte menerima detail pesan. Cloudinary menyediakan URL media sementara yang bisa diakses publik. Skrip mencoba menghapus aset sementara setelah pemrosesan. Preview dan salinan video di Drive tetap tersimpan.
- Batasi editor proyek karena mereka dapat membaca Script Properties. Jangan unggah kredensial, ekspor properti, log, media pribadi, atau file konfigurasi lokal. Cabut dan ganti kredensial yang pernah terbuka.
- Paket ini tidak menyertakan rekaman musik atau desain anggota. Penggunaan API dan kuota mengikuti masing-masing penyedia.

## Tes lokal

Jalankan `node tests/smoke.js` dari root repositori. Tes memakai data fiktif dan tidak melakukan permintaan jaringan. Pengujian akun, rendering, dan publikasi perlu dijalankan terpisah di Apps Script.
