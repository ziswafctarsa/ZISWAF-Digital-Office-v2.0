# Tahap 11 — Latihan operasional staging

[Panduan pengguna](PANDUAN-PENGGUNA.md) · [Vercel Preview](https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/)

## Hasil latihan lintas peran

Simulasi menjalankan fungsi database yang dipanggil aplikasi pada proyek Supabase staging. Lima profil fiktif dibuat dalam subtransaksi. Latihan ini menguji kewenangan di database. Uji melalui antarmuka Vercel Preview mencakup migrasi dan cadangan dengan sesi administrator yang aktif.

| Peran | Hasil |
| --- | --- |
| Staf | Membuat draf dan mengajukan surat. Percobaan menyetujui ditolak. Staf menyelesaikan disposisi yang ditugaskan. |
| Sekretariat | Memperbaiki pihak penerima pada surat yang ditolak, mengajukan ulang, dan menugaskan disposisi. |
| Pimpinan | Menolak pengajuan awal dengan alasan, lalu menyetujui versi revisi dan menerbitkan nomor berawalan `DEMO-03.`. |
| Pemeriksa | Membaca empat peristiwa pengajuan/persetujuan dan dua peristiwa disposisi. Pembuatan snapshot sebagai pemeriksa ditolak. |
| Administrator | Membuat dan memverifikasi snapshot. Saat freeze disimulasikan, dokumen tetap dapat dibaca dan tindakan arsip ditolak. |

## Hasil latihan rollback

| Latihan | Bukti |
| --- | --- |
| Database staging | Rollback menghapus perubahan transaksi uji pada akun, profil, dokumen, persetujuan, disposisi, audit dan snapshot uji. Penghitung nomor 03 cocok dengan nilai awal dan staging kembali mengizinkan perubahan. |
| Proyeksi migrasi di Preview | Dua workbook DEMO menghasilkan lima baris siap. Proyeksi berubah dari 11 ke 16 dokumen. **Rollback simulasi** mengembalikan proyeksi ke 11 dan jumlah dokumen aktif staging tetap 11. |
| Restore metadata di Preview | Snapshot **224 baris** berhasil diverifikasi melalui **Uji restore**. Daftar cadangan menampilkan waktu verifikasi. |
| Production | Pemeriksaan baca saja mengembalikan `environment=production` dan `writes_enabled=false`. |

## Prosedur untuk latihan berikutnya

1. Pastikan halaman Vercel berlabel **Preview** dan database terhubung ke proyek staging. Catat commit Preview, jumlah dokumen, nomor DEMO terakhir, dan status operasi sebelum latihan.
2. Buat snapshot dan jalankan **Uji restore**. Untuk migrasi, jalankan simulasi dari dua CSV fiktif dan bandingkan proyeksi sebelum serta sesudah **Rollback simulasi**.
3. Untuk latihan perubahan database, gunakan transaksi terisolasi. Jalankan fungsi aplikasi dengan profil DEMO tiap peran. Uji pembacaan dan penolakan penulisan saat freeze, lalu rollback dan cocokkan jejak, data, serta penghitung dengan keadaan awal.
4. Untuk insiden aplikasi yang memerlukan pemulihan deployment, identifikasi Preview terakhir yang sudah lulus dan periksa kompatibilitasnya terhadap skema staging saat ini. Jika diperlukan untuk latihan, gunakan URL Preview lama sebelum mempertimbangkan perubahan alias bersama. Catat deployment yang dipakai, lalu verifikasi login, register dan pembukaan dokumen.
5. Simpan bukti dan catat batas pemulihan. Snapshot di sini memverifikasi metadata. Pemulihan byte Drive, pemulihan lintas proyek, dan perpindahan alias deployment berada di luar latihan ini.
