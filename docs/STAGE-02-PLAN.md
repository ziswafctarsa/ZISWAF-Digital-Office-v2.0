# Rencana Tahap 02 — fondasi backend dan staging

Acuan: ROADMAP.md, ARCHITECTURE.md, DEVELOPMENT-STATUS.md. Status: siap review dan persiapan lokal setelah Tahap 01.5. PRD revisi 1.4 belum ditemukan pada folder referensi yang diperiksa.

## Urutan kerja
1. Finalisasi review prototype, commit/push checkpoint yang disetujui ke repository ZISWAF CTARSA.
2. Validasi PRD revisi 1.4, otorisasi akun Supabase dan lingkungan staging ZISWAF CTARSA, serta pemilik peran administrator.
3. Susun migration schema lokal yang reproducible: profil pengguna, peran, divisi/scope, kategori dan jenis register, draft/template/format tanda tangan, metadata surat, status persetujuan, disposisi dan riwayat audit awal. Pisahkan metadata dari file Google Drive. Klasifikasi aktif: lima register, SK Direktur; PPP/SPK; Memo Internal sementara di Surat Keluar.
4. Implementasi autentikasi Supabase dan sesi, serta kebijakan Row Level Security deny-by-default sesuai peran dan data scope yang disetujui. Hindari akses anonim metadata internal.
5. Hubungkan aplikasi tahap 01 ke lapisan data staging dengan data sintetis. Penomoran tetap DEMO sampai rekonsiliasi SOP dan sumber historis tahap 3/6.
6. Siapkan build dan CI serta preview Vercel milik ZISWAF CTARSA. Gunakan staging terpisah dari aplikasi lama, environment variables untuk rahasia yang diperlukan, dan jangan memasukkan data internal ke repo publik.
7. Jalankan migrasi dari kondisi kosong, tes autentikasi, tes negatif akses antar peran/divisi dan direct API, validasi input, build dan smoke test UI, lalu demo dan review pemilik.

## Keputusan yang perlu dipastikan
- PRD revisi 1.4 dan matriks peran/scope.
- Identitas admin dan akun/team Supabase/Vercel ZISWAF CTARSA.
- Status dan kewenangan persetujuan, klasifikasi rahasia, penempatan register Memo Internal.
- Format penomoran resmi dan sumber data sejarah tetap mengikuti gerbang di roadmap. Penyimpanan fisik Google Drive dan migrasi produksi bukan scope tahap 02.

## Gerbang selesai
Schema dan RLS dapat direview, migrasi staging berhasil, akses terlarang terbukti gagal, login and UI smoke test lulus, build CI berhasil, dan pemilik menyetujui hasil sebelum tahap 03.
