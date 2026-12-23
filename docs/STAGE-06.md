# Tahap 06 — Dry-run migrasi dan UAT

- Administrator dapat memetakan kolom CSV UTF-8 atau tabel yang ditempel langsung dari Google Sheets, termasuk register dan jenis default per tab. Header legacy seperti `tglSurat`, `dari`, `kepada`, `berkasUrl` dipetakan. Nomor asli dipertahankan, konflik dan tanggal invalid menjadi exception; duplikat identik dilaporkan. Rekap dan high-water mark 02/03/04 merupakan usulan, tidak mengubah counter. File Users dan kredensial dikecualikan.
- Verifikasi ID tautan file dilakukan read-only melalui OAuth `drive.file`; file yang tidak tercakup izin dicatat belum terverifikasi. Folder sumber asli disimpan dalam tabel privat dan hanya dapat dibaca/diubah administrator melalui RPC. Folder unggahan staging tidak diarahkan ke arsip asli.
- Owner menyetujui batas 50 MB/file, kode Surat Direktur 02, dan workbook persuratan lama ditambah folder Surat Keputusan Direktur. Empat folder referensi disediakan secara privat; ID produksi tidak masuk repo.
- Dry-run berlangsung di memori browser. Simulasi rollback menghapus proyeksi lokal, tanpa menyentuh data database. Ekspor rekonsiliasi dan checklist UAT tersedia untuk review. Backup baru mencakup 18 tabel; snapshot Tahap 05 tetap dapat diverifikasi.
- Uji lokal: 31 tes lulus, termasuk parsing, dedup, konflik, pemetaan header asli, pembatasan RPC, kompatibilitas backup dan build Vite. Migrasi Supabase staging berhasil.

## Pelatihan dan penerimaan
1. Masuk menggunakan administrator, buka Migrasi & UAT. Pastikan referensi folder sesuai register dan kode 02/03/04.
2. Muat CSV tiap tab atau tempel data dengan header. Tetapkan register/jenis default bila sumber tidak memiliki kolom tersebut. Gunakan DEMO untuk latihan.
3. Tinjau rekap kategori, duplikat, exception, nomor tertinggi, dan hasil cek tautan Drive. Ekspor laporan untuk rekonsiliasi pembanding dan selesaikan exception berdasarkan sumber asli.
4. Simulasikan impor, lakukan rollback dan cocokkan jumlah register database. Jalankan checklist UAT sesuai peran; ekspor hasil pengujian untuk persetujuan pemilik.
5. Persetujuan final hasil rekonsiliasi dan SOP nomor diperlukan sebelum cutover tahap 07. Jangan mengimpor password lama atau mengubah sharing folder sumber.

## Inventaris sumber aktual — 22 Desember 2026
- Workbook persuratan lama terkonfirmasi oleh pemilik. Empat tab berisi 472 Surat Keluar, 145 Surat Kontraktual, 540 Proposal Bantuan, dan 196 Surat Masuk (1.353 baris). Tab Users tidak dibaca.
- Folder Surat Keputusan Direktur berisi 43 PDF dengan kode 02; nomor tertinggi yang tampak 02.051 dan tujuh prefix nomor berulang. Nama file belum membuktikan tanggal surat atau pihak penerima. Inventaris terpisah sebagai exception review.
- Nomor tertinggi teramati dari workbook 2026: 03.468 dan 04.145. Angka ini bukan counter resmi; ditemukan nomor berulang dan tanggal sumber anomali 1905. PKS historis dipetakan ke PPP sesuai keputusan pemilik; 24 MoU historis harus dipertahankan dalam exception sampai keputusan arsip. Kategori proposal dan data pihak/tanggal yang kosong perlu review.
- Empat referensi folder (Masuk, Keluar, Direktur, Kontraktual) berhasil dibuka melalui akun kantor dan disimpan melalui formulir RPC administrator di Vercel Preview. Folder Proposal belum diberikan; tautannya diperiksa dari workbook. Tidak ada perubahan ACL, sumber atau folder arsip asli.
- Uji staging DEMO: 7 baris dari dua sumber menghasilkan 5 siap, 1 duplikat, 1 exception; proyeksi 13 dokumen kembali ke 8 dengan rollback; ekspor laporan dan UAT berhasil diunduh.
- Gerbang penerimaan masih membutuhkan penyelesaian exception, konfirmasi data yang belum terverifikasi, SOP nomor, dan persetujuan UAT oleh pemilik.
- Hasil dry-run aktual preview commit a1ca320: 1.396 baris (1.353 spreadsheet + 43 inventaris PDF Direktur), 269 siap, 1.127 exception, 0 duplikat identik. Rekap per register: Surat Masuk 0/196, Keluar 237/235, Direktur 0/43, Kontraktual 32/113, Proposal 0/540 (siap/exception). Nomor ganda dengan perbedaan isi termasuk exception.
- Sebanyak 156 tautan Drive unik diperiksa; 0 dapat dipastikan lewat scope OAuth `drive.file` staging. Folder sumber dapat dibuka secara manual di akun kantor. Verifikasi seluruh file historis masih memerlukan izin sumber yang sesuai; data tidak dipindahkan.
- Uji aktual simulasi 269 baris menghasilkan proyeksi 277 dokumen dan rollback kembali ke 8 dokumen staging. CSV rekonsiliasi aktual terunduh privat dengan 1.396 baris. Menu mobile berhasil membuka migrasi, empat referensi folder terbukti bertahan setelah reload, dan Vercel Preview a1ca320 Ready.

## Verifikasi tambahan — 23 Desember 2026
- Konektor Google Drive read-only mengonfirmasi 154 dari 156 tautan unik. Pemeriksaan akun kantor langsung mengonfirmasi satu PDF tambahan; satu tautan mengembalikan halaman file tidak ditemukan. Total 155/156 terverifikasi melalui sumber berizin. Ini dibedakan dari scope `drive.file` aplikasi staging.
- CSV rekonsiliasi privat diperbarui (1.396 baris, 269 siap, 1.127 exception, 155 tautan terverifikasi, satu tidak ditemukan, 1.240 tanpa tautan). Data sumber dan ID Drive tidak masuk GitHub.
- Commit 84573cf Vercel Preview Ready. Smoke test salin-tempel TSV dengan kutip literal menghasilkan satu baris siap tanpa error. Snapshot database staging 123 baris pada 18 tabel berhasil di-restore terisolasi pada 10:17 WIB.
- Status: fitur Tahap 06 selesai di staging, data historis menunggu keputusan pemetaan dan penyelesaian exception; persetujuan UAT dan penomoran diperlukan sebelum Tahap 07/cutover.
