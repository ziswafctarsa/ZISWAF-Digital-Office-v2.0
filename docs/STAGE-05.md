# Tahap 05 — Operasional
- Dashboard menghitung lima status dan lima register dari dokumen yang terlihat melalui RLS; pengambilan per halaman 1000 baris menghindari pemotongan.
- Notifikasi dalam aplikasi menampilkan persetujuan yang relevan, disposisi terbuka untuk penerima, dan dokumen disetujui yang berakhir dalam 30 hari WIB.
- Laporan dapat difilter menurut register, status, dan tanggal; CSV kompatibel Excel dengan escaping tanda kutip dan formula injection.
- Audit terbaru dapat dibaca dan diekspor oleh administrator/pemeriksa dalam cakupan RLS. Pengguna biasa tidak dapat mengubah audit.
- Snapshot metadata 17 tabel dibuat dengan satu statement konsisten, skema privat, akses administrator saja. Restore drill memuat snapshot ke tabel sementara dengan checks dan indexes, membandingkan seluruh nilai baris, mencatat hasil tanpa menimpa database aktif.
- Snapshot menyimpan metadata dan pemetaan Drive, bukan byte file, token OAuth, sesi unggah, atau kredensial Auth. Ini merupakan cadangan metadata dalam database yang sama; disaster recovery lintas proyek dan backup file eksternal belum tercakup.
- Migrasi Tahap 05 diterapkan pada Supabase staging. 27 tes otomatis dan build Vite lulus, termasuk backup/restore PostgreSQL, larangan audit mutation, dan penolakan backup oleh staf.
