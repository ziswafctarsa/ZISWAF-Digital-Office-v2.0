# Tahap 06 — Dry-run migrasi dan UAT

- Administrator dapat memetakan kolom CSV UTF-8 atau tabel yang ditempel langsung dari Google Sheets, termasuk register dan jenis default per tab. Header legacy seperti `tglSurat`, `dari`, `kepada`, `berkasUrl` dipetakan. Nomor asli dipertahankan, konflik dan tanggal invalid menjadi exception; duplikat identik dilaporkan. Rekap dan high-water mark 02/03/04 merupakan usulan, tidak mengubah counter. File Users dan kredensial dikecualikan.
- Verifikasi ID tautan file dilakukan read-only melalui OAuth `drive.file`; file yang tidak tercakup izin dicatat belum terverifikasi. Folder sumber asli disimpan dalam tabel privat dan hanya dapat dibaca/diubah administrator melalui RPC. Folder unggahan staging tidak diarahkan ke arsip asli.
- Owner menyetujui batas 50 MB/file, kode Surat Direktur 02, dan workbook persuratan lama ditambah folder Surat Keputusan Direktur. Empat folder referensi disediakan secara privat; ID produksi tidak masuk repo.
- Dry-run berlangsung di memori browser. Simulasi rollback menghapus proyeksi lokal, tanpa menyentuh data database. Ekspor rekonsiliasi dan checklist UAT tersedia untuk review. Backup baru mencakup 18 tabel; snapshot Tahap 05 tetap dapat diverifikasi.
- Uji lokal: 30 tes lulus, termasuk parsing, dedup, konflik, pemetaan header asli, pembatasan RPC, kompatibilitas backup dan build Vite. Migrasi Supabase staging berhasil.

## Pelatihan dan penerimaan
1. Masuk menggunakan administrator, buka Migrasi & UAT. Pastikan referensi folder sesuai register dan kode 02/03/04.
2. Muat CSV tiap tab atau tempel data dengan header. Tetapkan register/jenis default bila sumber tidak memiliki kolom tersebut. Gunakan DEMO untuk latihan.
3. Tinjau rekap kategori, duplikat, exception, nomor tertinggi, dan hasil cek tautan Drive. Ekspor laporan untuk rekonsiliasi pembanding dan selesaikan exception berdasarkan sumber asli.
4. Simulasikan impor, lakukan rollback dan cocokkan jumlah register database. Jalankan checklist UAT sesuai peran; ekspor hasil pengujian untuk persetujuan pemilik.
5. Persetujuan final hasil rekonsiliasi dan SOP nomor diperlukan sebelum cutover tahap 07. Jangan mengimpor password lama atau mengubah sharing folder sumber.
