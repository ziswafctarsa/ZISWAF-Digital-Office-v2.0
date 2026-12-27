# Roadmap Produksi — ZISWAF Digital Office 2.0

**Acuan:** PRD-ZISWAF-Digital-Office-v2.0.md, revisi 1.4.  
**Metode:** bertahap bersama pemilik produk; setiap tahap memiliki hasil yang dapat direview, pengujian, dan persetujuan sebelum lanjut.  
**Status awal:** roadmap siap direview; kode versi 2.0, database, migrasi dan deployment belum dimulai.

## Prinsip kerja

- Aplikasi lama tetap aktif selama pengembangan. Staging terpisah dari production.
- Gunakan data sintetis untuk UI/UX awal; jangan tampilkan arsip riil pada preview publik.
- Supabase/PostgreSQL sebagai penyimpanan metadata; Google Drive privat untuk dokumen; Google Sheets hanya sumber migrasi. Mulai dari paket gratis jika memadai.
- Setiap tahap berakhir dengan demo, daftar tes dan temuan, keputusan pengguna, serta checkpoint kode. Fitur belum lulus tidak diklaim selesai.
- Nomor 02.512 hanyalah contoh. Nomor 02/03/04 ditetapkan setelah rekonsiliasi dua workbook dan aturan SOP; nomor historis tidak diubah.
- Lima folder induk Drive, subfolder YYYY otomatis setiap awal tahun WIB dengan fallback saat unggah, maksimum 50 MB/file, tanpa duplikasi folder atau penghapusan arsip lama.
- Tidak melakukan pembayaran, perubahan akses Drive, upload arsip produksi, deployment menggantikan situs lama, atau migrasi production tanpa persetujuan sesuai tahap.

## Tahap dan gerbang persetujuan

| Tahap | Fokus dan hasil konkret | Gerbang sebelum lanjut | Status |
|---|---|---|---|
| 0 | Kickoff: validasi PRD, scope P0, brand, repo & lingkungan, identitas admin, authorisasi data | Scope dan arah proyek disepakati | Siap mulai |
| 1 | UI/UX: design tokens, dashboard, sidebar, register surat, detail, editor preview A4, login dan mobile | UI disetujui dari prototype interaktif berdata dummy | Belum mulai |
| 2 | Fondasi: React/TypeScript, Vite/hosting target, Git, CI, Supabase schema, Auth, RLS, master data, staging | Build lulus; role test negatif, auth dan data scope aman | Belum mulai |
| 3 | Persuratan inti: 5 tampilan register (Masuk, Keluar SK/SIP, Direktur, Kontraktual, Proposal); CRUD, disposisi dasar, pencarian, draft & approval, penomoran atomik | Semua alur CRUD/status teruji; format resmi & high-water mark disetujui; uji konkurensi lulus | Belum mulai |
| 4 | Dokumen: Google Drive 5 jalur, folder tahun WIB, multiple-file 50 MB, retry/resume, versi/arsip privat, 9 template resmi, editor dan PDF, Sat-set PDF | Uji folder tahun paralel, hak akses, 50 MB, PDF dan restore lampiran lulus | Belum mulai |
| 5 | Operasional: dashboard real, notifikasi dasar, laporan/ekspor, audit log, backup/restore, pengujian integrasi | Data rekap cocok; audit tidak bisa diubah user biasa; restore staging berhasil | Belum mulai |
| 6 | Migrasi & UAT: dua spreadsheet, dry-run, mapping, dedup dan exception, verifikasi Drive, pelatihan | Rekonsiliasi seluruh kategori, record/nomor/attachment; UAT dan rollback disetujui | Belum mulai |
| 7 | Production: freeze/delta final, deploy, smoke test, monitoring, go-live | Go-live disetujui pemilik, login & operasi kritis teruji, rollback siap | Belum mulai |
| 8 | Sekretariat terpadu P1: disposisi bertingkat, tugas, agenda, rapat/notulen, kontak, monitoring kontrak dan proposal | Review modul per modul; fitur diaktifkan setelah tes | Belum mulai |
| 9 | Advanced P2: OCR, TTE, integrasi email/WA, AI drafting | Business case, kebijakan privasi, biaya dan vendor disetujui | Opsional |
| 10 | Uji ulang alur utama dan perbaiki regresi dengan data DEMO | Tes dan build lulus, Vercel Preview terverifikasi, production tetap freeze | [Hasil uji](STAGE-10.md) |
| 11 | Persiapan operasional di staging, panduan pengguna, latihan lintas peran dan rollback | Panduan tersedia, lima peran dan rollback terverifikasi, production tetap freeze | [Hasil latihan](STAGE-11.md) |

Tahap 3 dibangun dengan nomor sintetis di staging sampai aturan resmi disahkan; jangan menerbitkan nomor riil sebelum tahap 6–7. Fondasi antarmuka dan data model dapat disiapkan secara modular, tetapi urutan gerbang tetap dijaga. Tahap 4 termasuk paritas fitur Sat-set PDF sebelum cutover.

## Tahap 0 — kickoff checklist

- [ ] Tetapkan nama kerja **ZISWAF Digital Office 2.0** (usulan repo: `ziswaf-digital-office`).
- [ ] Tentukan repository baru privat atau kode lokal/aset dahulu; jangan menimpa repo lama.
- [ ] Konfirmasi tampilan enterprise SaaS biru, hijau, putih; gunakan kop/logo asli dari aplikasi lama.
- [ ] Konfirmasi target hosting awal Netlify (sesuai PRD), atau pilih alternatif secara eksplisit; pastikan kuota & izin organisasi sebelum go-live.
- [ ] Catat role dan pemilik workflow yang harus diverifikasi: admin, sekretariat, staf, pimpinan, pemeriksa.
- [ ] Catat 2 spreadsheet sumber dan 5 folder Drive dari PRD; validasi akses melalui metode resmi saat dibutuhkan.
- [ ] Tentukan area rahasia, kebijakan penomoran, draft/backdate, approval, retensi dan klasifikasi; workflow yang belum disetujui diberi status usulan.
- [ ] Mulai prototype dengan data contoh fiktif, tanpa secret atau data produksi.

## Tahap 1 — target demo pertama

1. Dashboard desktop: navigasi, ringkasan register, agenda dan status.
2. Halaman Surat Masuk dan Surat Keluar dengan tabel, filter, pencarian, pagination, form baru/detail.
3. Register Direktur, Kontraktual, Proposal; modal unggah dan preview PDF placeholder yang jelas berlabel prototype.
4. Editor surat, template resmi, preview A4 dan tampilan approval.
5. Login mock untuk demo peran; **bukan autentikasi production**.
6. Tampilan mobile/tablet, light mode, status kosong/loading/error; dark mode setelah komponen utama stabil.
7. Review desain bersama: identitas, navigasi, kepadatan tabel, form dan konsistensi.

## Pengujian wajib untuk production

- Pengguna yang belum login/dilarang tidak dapat mengakses metadata, pencarian, export atau file privat melalui URL.
- Penomoran 02/03/04 atomik dan independen sesuai SOP; request paralel atau retry tidak menggandakan nomor resmi.
- Folder tahunan lima kategori idempoten, timezone WIB, uji pergantian 31 Desember ke 1 Januari. File ≤50 MB sesuai policy dapat diunggah; file >50 MB ditolak.
- Dokumen final terkunci, template dapat berubah tanpa mengubah final lama; hasil PDF A4 dan Sat-set tidak merusak file asli.
- Dry-run migrasi dua workbook, dedup lintas sumber, verifikasi nomor historis dan Drive; password lama tidak dimigrasikan.
- Backup staging dan restore, smoke test production, rollback dan SOP operasional.

## Cara kolaborasi per sesi

1. Pengguna memilih tahap/menyetujui demo sebelumnya.
2. Aku mengerjakan output tahap itu dan mencatat keputusan yang belum dikonfirmasi.
3. Kita review hasil, perbaiki bila diperlukan, dan uji sesuai kriteria.
4. Setelah persetujuan, buat checkpoint/changelog dan lanjut tahap berikutnya.

**Usulan urutan langsung:** kickoff singkat → prototype UI/UX yang dapat dicoba → foundation Supabase. Tidak perlu meminta password/credential production pada tahap desain. Ketika akses resmi dibutuhkan, gunakan connector/account authorization dan konfigurasi secret di lingkungan yang sesuai, bukan menaruh kredensial di chat atau repo.

Estimasi waktu mengikuti kompleksitas dan jumlah revisi; tidak menjanjikan tenggat sebelum scope, akses, dan kapasitas tim terkonfirmasi. Rilis P0 tidak menunggu seluruh P1/P2, tetapi tidak go-live sebelum seluruh fungsi kritis lama dan keamanan lulus.
