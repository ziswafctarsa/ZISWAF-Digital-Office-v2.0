# Tahap 05 — Operasional
- Dashboard menghitung lima status dan lima register dari dokumen yang terlihat melalui RLS; pengambilan per halaman 1000 baris menghindari pemotongan.
- Notifikasi dalam aplikasi menampilkan persetujuan yang relevan, disposisi terbuka untuk penerima, dan dokumen disetujui yang berakhir dalam 30 hari WIB.
- Laporan dapat difilter menurut register, status, dan tanggal; CSV kompatibel Excel dengan escaping tanda kutip dan formula injection.
- Audit terbaru dapat dibaca dan diekspor oleh administrator/pemeriksa dalam cakupan RLS. Pengguna biasa tidak dapat mengubah audit.
- Snapshot metadata 17 tabel dibuat dengan satu statement konsisten, skema privat, akses administrator saja. Restore drill memuat snapshot ke tabel sementara dengan checks dan indexes, membandingkan seluruh nilai baris, mencatat hasil tanpa menimpa database aktif.
- Snapshot menyimpan metadata dan pemetaan Drive, bukan byte file, token OAuth, sesi unggah, atau kredensial Auth. Ini merupakan cadangan metadata dalam database yang sama; disaster recovery lintas proyek dan backup file eksternal belum tercakup.
- Migrasi Tahap 05 diterapkan pada Supabase staging. 27 tes otomatis dan build Vite lulus, termasuk backup/restore PostgreSQL, larangan audit mutation, dan penolakan backup oleh staf.

## Hasil uji penerimaan staging — 22 Desember 2026
- Vercel Preview commit `2d2a2c3` Ready; administrator berhasil membuka dashboard dan seluruh menu operasional.
- Dashboard dan laporan sama-sama menampilkan 8 dokumen; 2 Draft, 2 menunggu persetujuan, 1 disetujui, 0 ditolak, 3 diarsipkan. Lima register berjumlah 1/4/1/1/1. Filter Surat Keluar + Diarsipkan menghasilkan 3 baris dan CSV berhasil diunduh.
- Notifikasi menunggu persetujuan berhasil membuka dialog dokumen. Audit menampilkan peristiwa arsip, restore dan upload.
- Snapshot metadata cloud berisi 113 baris pada 17 tabel; restore drill terisolasi berhasil pada 21:41 WIB. Pembatasan role dan integritas snapshot juga diuji melalui PGlite.
- Arsip Google Drive Tahap 04 tetap dapat dibuka; pratinjau DEMO-A.pdf menunjukkan halaman 1 dari 2. Kelima alat Sat-set PDF tersedia.
- Preview: https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/
