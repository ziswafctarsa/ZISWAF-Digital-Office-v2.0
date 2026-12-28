# Kesiapan go-live ZISWAF Digital Office

Production masih freeze. Rilis mengecek persyaratan pada [Tahap 07](STAGE-07.md) dan memakai hasil latihan pada [Tahap 11](STAGE-11.md).

| Pemeriksaan | Bukti dan tindak lanjut |
| --- | --- |
| Kandidat aplikasi | Vercel Preview dan pengujian regresi lulus. Build Vercel kini menolak mode aplikasi yang berbeda dari target deployment, alamat Supabase yang tidak valid, atau kunci frontend selain publishable key. |
| Arsip dan delta workbook | Production berisi 1.846 arsip. Empat tab workbook terbaru memiliki tiga record baru dibanding paket impor, dua Surat Keluar dan satu Surat Masuk. Paket delta dapat dibaca oleh menu Arsip Historis. Uji impor terisolasi menambah tiga record dan pengulangan menambah nol. Paket privat berada di luar repo. |
| Penomoran | Counter production 02/03/04 tercatat 51/468/145. Nomor Surat Keluar tertinggi pada workbook terbaru adalah 03.470. SK Direktur pada folder sumber menunjukkan 02.051 dan workbook kontraktual menunjukkan 04.145. Angka tersebut masih memerlukan cek akhir dengan inventaris Drive dan waktu penghentian penerbitan lama sebelum counter resmi diperbarui. |
| Deployment dan koneksi | Variabel aplikasi, Supabase, dan Drive dipasang khusus pada lingkungan Production di Vercel. Domain production sudah ditambahkan ke daftar redirect Supabase Auth dan redirect lokal tetap tersedia. Callback HTTPS pada OAuth Google Drive masih menunggu verifikasi akun Google kantor. Deployment lama tetap melayani domain production. |
| Modul Tahap 08 | Disposisi bertingkat, tugas, agenda, notulen, kontak, dan monitoring lulus di staging. Skema enam modul ini belum ada di database production yang diperiksa. Kandidat rilis membuka menu P1 di production setelah database menandai skema lengkap melalui `office_release_status`. |
| Bukti Setor Zakat | Vercel Preview menerbitkan `DEMO-05.001` melalui database. Dua baris setoran dengan total Rp30.000 tampil kembali dari arsip setelah reload. Unduhan Word dan PDF lulus. Penerbitan dibatasi kepada administrator. Untuk production, pasang skema, cocokkan nomor terakhir sistem lama, dan uji penolakan penerbitan selama freeze sebelum membuka operasi. |
| Fitur opsional | OCR dan simulasi TTE lulus di Preview. Gmail SMTP menerima dan mengantarkan satu email DEMO. WhatsApp ditunda. TTE tersertifikasi dan model AI tetap bergantung pada keputusan penyedia dan biaya. |
| Rollback | Restore metadata, rollback database staging, dan rollback proyeksi migrasi lulus. Deployment production yang akan dipakai sebagai fallback harus dicatat dan diuji sebelum perpindahan. Pemulihan berkas Drive memerlukan cadangan terpisah. |

## Urutan cutover

1. Catat penghentian penerbitan di sumber lama dalam WIB. Ulangi inventaris dan rekonsiliasi delta, termasuk tautan Drive dan nomor terakhir setiap keluarga. Tambahkan arsip dalam keadaan freeze dan pertahankan nomor sumber. Cocokkan jumlah serta perbarui counter tanpa mengurangi nilai sebelumnya. Verifikasi snapshot metadata terbaru.
2. Siapkan konfigurasi Vercel Production dan izin redirect yang sesuai. Terapkan skema production yang telah lulus, lalu uji login, akses dokumen dan lampiran, laporan, serta cadangan pada calon rilis. Pertahankan aplikasi production saat ini sebagai fallback sampai pengujian selesai.
3. Catat deployment lama dan kandidat yang lulus. Gunakan deployment production terpisah untuk smoke test bila domain publik saat ini merupakan URL bawaan `.vercel.app`. Vercel dapat mengarahkan URL bawaan itu ke deployment production terbaru meskipun penetapan domain khusus dilewati. [Dokumentasi promosi Vercel](https://vercel.com/docs/deployments/promoting-a-deployment)
4. Buka penerbitan resmi setelah penghentian sumber lama dan seluruh pemeriksaan production selesai. Verifikasi akses dan pantau audit serta kesalahan runtime setelah perpindahan. Jika gagal, freeze kembali sebelum mengembalikan deployment. Pertahankan data dan counter yang sudah terbit.
