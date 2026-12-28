# Go-live ZISWAF Digital Office

[ZISWAF Digital Office Production](https://ziswaf-digital-office-v20.vercel.app/) aktif untuk operasi resmi sejak **28 Desember 2026 pukul 11.20.14 WIB**. Rilis memakai commit `9ceead2` dari branch `main` dan deployment Vercel `8NTQ2dcyaPq1tG9R9BxAwAxMThnz`. Pembukaan production tercatat sebagai `release.go_live` di Audit Log.

| Pemeriksaan | Bukti dan tindak lanjut |
| --- | --- |
| Kandidat aplikasi | Vercel Preview dan pengujian regresi lulus. Build Vercel kini menolak mode aplikasi yang berbeda dari target deployment, alamat Supabase yang tidak valid, atau kunci frontend selain publishable key. |
| Arsip dan delta workbook | Empat tab workbook terbaru memiliki tiga record baru dibanding paket impor, dua Surat Keluar dan satu Surat Masuk. Uji impor terisolasi menambah tiga record dan pengulangan menambah nol. Ketiga record kemudian masuk Arsip Historis production dalam mode freeze. Total terverifikasi **1.849 arsip**. Paket privat berada di luar repo. |
| Penomoran | Pemilik mengonfirmasi penghentian penerbitan lama dan nomor Bukti Setor Zakat terakhir 05.273. Pencocokan arsip menghasilkan 02.051, 03.470, dan 04.145. Counter production disiapkan dalam keadaan freeze dengan urutan berikutnya **02.052, 03.471, 04.146, dan 05.274**. |
| Deployment dan koneksi | Konfigurasi Production terpisah dari Preview. Login administrator, penolakan akses anonim, dan pembacaan 1.849 arsip terverifikasi di domain Vercel. OAuth menggunakan callback HTTPS `https://ziswaf-digital-office-v20.vercel.app/api/drive`. Alur kembali ke aplikasi berhasil, lalu uji koneksi memverifikasi lima folder 2026. URL pemulihan Supabase Auth mengarah ke domain production. |
| Modul Tahap 08 | Disposisi bertingkat, tugas, agenda, notulen, kontak, dan monitoring lulus di staging. Skema enam modul diterapkan dalam satu transaksi production dengan pengaman freeze. Kesiapan skema terverifikasi melalui API production. |
| Bukti Setor Zakat | Vercel Preview menerbitkan `DEMO-05.001` dengan dua baris dan total Rp30.000. Bukti kembali dari arsip setelah reload dan ekspor Word/PDF lulus. Di production, tombol penerbitan terverifikasi terkunci saat freeze dan aktif setelah go-live. Tidak ada surat atau bukti setor resmi yang diterbitkan sebagai bagian dari uji. |
| Fitur opsional | OCR dan simulasi TTE lulus di Preview. Gmail SMTP menerima dan mengantarkan satu email DEMO. WhatsApp ditunda. TTE tersertifikasi dan model AI tetap bergantung pada keputusan penyedia dan biaya. |
| Rollback | Restore metadata, rollback database staging, dan rollback proyeksi migrasi lulus. Snapshot production sebelum perubahan terverifikasi. Snapshot setelah skema dan impor juga lulus dengan **1.959 baris metadata**. Deployment lama `ZXNvYRMRF4dcaXdoB1269bAy21Nr` (commit `e86eb13`) tercatat sebagai fallback aplikasi. Pemulihan berkas Drive memerlukan cadangan terpisah. |

## Urutan cutover

1. Catat penghentian penerbitan di sumber lama dalam WIB. Ulangi inventaris dan rekonsiliasi delta, termasuk tautan Drive dan nomor terakhir setiap keluarga. Tambahkan arsip dalam keadaan freeze dan pertahankan nomor sumber. Cocokkan jumlah serta perbarui counter tanpa mengurangi nilai sebelumnya. Verifikasi snapshot metadata terbaru.
2. Siapkan konfigurasi Vercel Production dan izin redirect yang sesuai. Terapkan skema production yang telah lulus, lalu uji login, akses dokumen dan lampiran, laporan, serta cadangan pada calon rilis. Pertahankan aplikasi production saat ini sebagai fallback sampai pengujian selesai.
3. Catat deployment lama dan kandidat yang lulus. Gunakan deployment production terpisah untuk smoke test bila domain publik saat ini merupakan URL bawaan `.vercel.app`. Vercel dapat mengarahkan URL bawaan itu ke deployment production terbaru meskipun penetapan domain khusus dilewati. [Dokumentasi promosi Vercel](https://vercel.com/docs/deployments/promoting-a-deployment)
4. Buka penerbitan resmi setelah penghentian sumber lama dan seluruh pemeriksaan production selesai. Verifikasi akses dan pantau audit serta kesalahan runtime setelah perpindahan. Jika gagal, freeze kembali sebelum mengembalikan deployment. Pertahankan data dan counter yang sudah terbit.
