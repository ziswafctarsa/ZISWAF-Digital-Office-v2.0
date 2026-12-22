# Tahap 02 — implementasi foundation

Acuan: ROADMAP.md dan STAGE-02-PLAN.md. Checkpoint UI Tahap 01.5 telah dipublikasikan dan pemilik melaporkan deployment Vercel telah dilakukan. Proyek Supabase staging terpisah dibuat pada organisasi ZISWAF CTARSA (Free, Singapore), berstatus Healthy. Konektor Codex masih menunjuk akun pribadi; pengelolaan cloud dilakukan melalui dashboard akun organisasi yang benar. Migrasi cloud berhasil melalui SQL Editor dashboard organisasi ZISWAF. Proyek memiliki 14 dari 14 tabel public dengan RLS aktif, 5 kategori dan 18 template. Administrator pertama diprovisikan melalui Supabase Auth; 5 dokumen sintetis dan 5 audit tersimpan; akses signup publik dan anonymous dinonaktifkan.

## Hasil lokal
- Supabase JS 2.120.1, PGlite 0.6.3, migration PostgreSQL reproducible yang dibuat menggunakan Supabase CLI. RLS aktif pada 14 tabel public, eksplisit GRANT SELECT hanya kepada authenticated, dan provider object metadata dalam schema privat. Anon dan profil nonaktif tidak dapat membaca data. Penomoran staging hanya menerima DEMO.
- Master katalog 5 register, 15 tipe, 18 template, 5 peran dan 2 divisi contoh. Metadata dokumen, template/draf, lampiran, approval, disposisi, audit, bukti zakat dan baris zakat tersedia pada schema. Penyimpanan file, perubahan status, dan penerbitan resmi masuk tahap persuratan/dokumen berikutnya.
- Mode staging menggunakan login Supabase, sesi, lupa kata sandi, pemulihan kata sandi, profil aktif dari database, pembacaan master data dan register sesuai RLS. Build `npm run build:staging` selalu masuk mode autentikasi. Prototype lokal masih dapat dibuka untuk review melalui build standar; `/?mode=staging` memilih mode staging pada build lokal. Jika konfigurasi belum lengkap, staging tertutup.

## Matriks akses staging (usulan konservatif)

| Peran | Baca dokumen internal | Baca dokumen terbatas | Baca bukti zakat | Mutasi langsung API |
| --- | --- | --- | --- | --- |
| Administrator | Seluruh divisi | Seluruh divisi | Semua | Ditolak |
| Sekretariat | Seluruh divisi | Pemilik / ditugaskan / diberikan akses | Milik sendiri | Ditolak |
| Staf, Pimpinan, Pemeriksa | Divisi sendiri, pemilik / ditugaskan / diberikan akses | Pemilik / ditugaskan / diberikan akses | Milik sendiri | Ditolak |
| Anon, tanpa profil aktif, divisi nonaktif | Ditolak | Ditolak | Ditolak | Ditolak |

Profil/role tidak dapat diedit sendiri. Pemeriksa dapat membaca jejak audit dokumen dalam cakupannya; admin dapat membaca semua audit. Disposisi hanya bagi admin, pengirim atau penerima dengan akses dokumen. Matriks dan divisi aktual perlu review pemilik sebelum aturan penulisan tahap 03.

## Uji verifikasi
- `npm run check`: 23 tes lulus, TypeScript dan Vite build lulus. PGlite menjalankan migration PostgreSQL dari kosong dan mengecek anon, tanpa profil, profil nonaktif, lintas divisi, akses eksplisit, metadata lampiran, proteksi peran/status/audit, batas 50 MB, nomor non-DEMO, dan receipt privat.
- `npm run build:staging`: lulus. Browser lokal menolak akses tanpa konfigurasi Supabase, dan prototype lokal dapat dibuka kembali.
- Uji staging cloud: migration, provisioning administrator, seed sintetis, RLS role dan larangan direct API lulus. Pembacaan anonim terhadap documents, profiles, document_categories dan zakat_receipts ditolak HTTP 401. Halaman login dan pengiriman permintaan reset kata sandi pada preview online terverifikasi. Login positif administrator menunggu pemilik menetapkan kata sandinya.

## Langkah penerapan setelah akses pulih
1. Verifikasi proyek dan organisasi sebelum menjalankan migration. Gunakan `supabase/migrations/*_stage02_foundation.sql` melalui CLI migration push atau mekanisme migration resmi. Jangan menjalankannya dua kali.
2. Nonaktifkan sign-up publik untuk staging. Buat akun admin yang disetujui melalui Auth (invite atau create user). Setelah pengguna dibuat, pasang profil administrator dengan UUID Auth yang sesuai dan divisi `secretariat` melalui akses admin database. Jangan menyimpan email personal/credential di repo publik.
3. Jalankan `supabase/seed/staging_demo.sql` setelah ada profil admin aktif. Nomor DEMO, repeatable, tidak berisi arsip.
4. Atur `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` pada lingkungan staging. Tidak menggunakan service role di browser. Untuk recovery, izinkan callback URL localhost/staging yang sesuai di Supabase Auth, dan konfigurasi Site URL ke URL deployment staging.
5. Vercel staging baru: command `npm run build:staging`, output `dist`, Vite, Node 24. Jangan mengganti deployment lama. Pemilik melakukan deploy melalui akun Vercel ZISWAF sendiri.
6. Uji login, logout, reset password, pengguna tanpa akses, API anon dan scope user nyata. Review sebelum Tahap 03.

## Verifikasi staging cloud
- Migration diterapkan melalui SQL Editor karena konektor masih menggunakan akun lama. Verifikasi langsung role dan privilege PostgreSQL dengan transaksi rollback berhasil: akses anon, tanpa profil, staf antar divisi, dokumen terbatas, profil sendiri, admin, proteksi update, dan audit. Data uji dalam transaksi dibersihkan dengan rollback.
- Callback lokal diizinkan sebagai Site URL dan Redirect URL staging sementara; publishable key hanya dikonfigurasi di lingkungan lokal/preview.
- Branch stage-02-foundation menyiapkan preview Vercel dengan build staging yang gagal tertutup bila konfigurasi tidak lengkap. Main/production Tahap 01.5 tidak dipromosikan otomatis.

## Preview Vercel 22 Desember 2026
- Preview branch stage-02-foundation berhasil redeploy dengan tiga environment variable scoped ke branch. Deployment preview Ready, commit foundation 3d3fc47. URL stabil: https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/.
- Site URL dan redirect untuk preview ditetapkan pada Supabase Auth; redirect localhost tetap tersedia. Form login terbuka tanpa pesan konfigurasi; reset password diminta dari preview.
- Production main tetap pada checkpoint Tahap 01.5. UAT login administrator masih menunggu password pemilik.

- Pemilik mengonfirmasi login administrator berhasil pada 22 Desember 2026 dan menyetujui mulai Tahap 03.
