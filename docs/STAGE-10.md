# Tahap 10 — Uji regresi staging

Uji ulang memakai data DEMO di Vercel Preview. Perbaikan aplikasi ada di commit `d772f5f` pada branch `stage-02-foundation`.

| Area | Hasil verifikasi |
| --- | --- |
| Akses dan register | Sesi administrator aktif, kelima register tampil, dan pencarian menemukan Surat Keluar DEMO yang baru diterbitkan. Tes database mencakup pembatasan peran dan akses tanpa login. |
| Persuratan dan editor | Draf undangan dibuat dari template, dibuka pada editor A4, disimpan ulang, dan berhasil diunduh sebagai Word serta PDF. Pengajuan dan persetujuan menerbitkan `DEMO-03.004/ZISWAF-CTARSA/XII/2026`. |
| Drive dan lampiran | Lima folder kategori tahun 2026 terverifikasi. PDF 50.000.000 byte tersimpan sebagai versi 1. Versi 2 dapat dipratinjau di aplikasi. Pemulihan mengaktifkan kembali versi 1 dan mengarsipkan versi 2. |
| Operasional dan migrasi | Filter laporan, ekspor CSV, jejak dan ekspor audit, snapshot 177 baris, dan restore terisolasi berhasil. Dry-run dua workbook DEMO menandai satu duplikat dan satu tanggal tidak valid. Arsip historis DEMO dapat dibuka. |
| Sekretariat | Disposisi bertingkat lulus di Vercel Preview dengan dua akun DEMO. Tugas dibuka, dikerjakan, dan selesai. Agenda tersimpan dalam WIB dan notulen difinalisasi. Kontak dibuat, diarsipkan, dan dipulihkan. Filter monitoring menampilkan kontrak lewat tenggat dan proposal selesai. |
| Alat dokumen dan pemberitahuan | OCR membaca gambar dan PDF DEMO. Lima operasi Sat-set PDF menghasilkan keluaran. Simulasi TTE disetujui dan drafnya masuk kotak uji internal. Status Gmail SMTP dan bukti pengiriman Tahap 09 tetap tampil. WhatsApp tetap ditunda. |
| Production | Aplikasi production lokal menampilkan banner **Freeze — operasional baca saja**. |

## Uji disposisi bertingkat dengan dua akun DEMO

Uji lanjutan di Vercel Preview menggunakan surat fiktif berklasifikasi **Terbatas** dan dua profil staf DEMO pada divisi yang sama.

1. Administrator mengirim disposisi awal ke DEMO A. Sebelum diteruskan, surat tidak muncul saat DEMO B mencarinya.
2. DEMO A membuka surat dari notifikasi dan meneruskan disposisi ke DEMO B. Tombol **Tandai selesai** untuk disposisi induk terkunci selama terusan masih terbuka.
3. DEMO B membuka notifikasi terusan, hanya melihat bagian yang ditugaskan kepadanya, dan menandai terusan selesai.
4. Setelah terusan selesai, DEMO A dapat menuntaskan induk. Riwayat menunjukkan status **Disposisi · Selesai** dan **Terusan · Selesai**.

Audit mencatat empat peristiwa sesuai urutan pengujian. Administrator mengirim, DEMO A meneruskan, DEMO B menyelesaikan terusan, lalu DEMO A menyelesaikan induk. Kedua profil DEMO dinonaktifkan setelah pengujian dan jejak audit dipertahankan. Tidak ditemukan bug pada alur ini. Pemeriksaan baca saja mengonfirmasi production tetap freeze dengan `writes_enabled=false`.

## Perbaikan

- Panel lampiran menampilkan status pemeriksaan selama respons Drive dimuat. Pengaturan Drive menampilkan kegagalan pemeriksaan dan menyediakan tombol untuk mencoba lagi.
- Kegagalan memuat modul OCR atau Sat-set PDF tidak lagi menjatuhkan seluruh halaman aplikasi. Panel alat menyediakan tindakan muat ulang. Kedua alat diuji pada deployment yang siap.

Seluruh 41 tes, build biasa, dan build staging lulus. GitHub Actions juga lulus pada commit perbaikan.

[Vercel Preview](https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/) · [GitHub Actions](https://github.com/ziswafctarsa/ZISWAF-Digital-Office-v2.0/actions/runs/52075920534)
