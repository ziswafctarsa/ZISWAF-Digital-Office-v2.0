# Tahap 01.3 — Meja Kerja Sekretariat
Redesign prototype React pada checkpoint 157c8c3, sesuai prompt 18 Desember 2026. Checkpoint Dot 01.2 tidak ditimpa.
## Desain
- Sidebar putih, panel aktivitas di kanan, ruang kerja utama responsif; Plus Jakarta Sans lokal, palet biru #345FCB, navy #224B91, aksen hijau dan warna kategori pastel.
- Banner editorial orisinal dibuat dengan ImageGen, logo resmi dari aset proyek, ikon Lucide.
- Dashboard lima register, prioritas, dokumen terbaru, progress persetujuan, arsip; kalender minggu interaktif, tugas, disposisi, pengingat kontrak.
- Register kolom tambahan penanggung jawab/kategori, filter dan pengurutan, ekspor CSV. Form metadata lampiran sampai 50 MB, tujuan folder tahunan simulasi, alur status termasuk ditolak.
- Modul demo agenda, tugas, disposisi, rapat/notulen, arsip, laporan, pengguna; form tambah/edit yang relevan; editor surat dengan bold, italic, alignment, live A4, draft disimpan dalam register, browser print.
## Verifikasi
- Enam unit test, TypeScript dan bundle produksi lulus.
- Chromium smoke: dashboard, asset hero, tugas, agenda, notulen, disposisi, pencatatan dan lampiran, penolakan/persetujuan, arsip, CSV, editor draft, pengguna/laporan, mobile. Tidak ada JS exception. Data sesi saja.
## Batasan
- Semua data fiktif, perubahan hilang setelah refresh. Nomor DEMO bukan nomor administrasi resmi, lampiran hanya nama, preview PDF placeholder, browser print bukan layanan PDF resmi.
- Manajemen pengguna hanya daftar peran demo; tidak ada CRUD akun, login resmi, RLS, database, migrasi, integrasi Drive, Google Calendar, atau penjadwalan server. Kalender pekanan contoh dan tanggal demo tetap 18 Desember 2026. Tidak ada data produksi.
- Tidak ada perubahan deployment atau GitHub remote.
