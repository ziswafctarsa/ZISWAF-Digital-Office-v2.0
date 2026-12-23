# Status pengembangan dan gerbang persetujuan

Pembaruan: 21 Desember 2026. Acuan utama: [roadmap produksi yang diberikan pemilik](ROADMAP.md).

| Tahap | Status aktual | Bukti / syarat berikut |
| --- | --- | --- |
| 00 | Fondasi historis dipulihkan | Scope, PRD revisi 1.4, dan keputusan workflow akan divalidasi saat dibutuhkan. |
| 01–01.5 | Prototype disetujui pemilik untuk checkpoint GitHub | [Audit 01.5](STAGE-01.5.md), 22 tes lulus, build lulus, browser desktop/tablet/mobile terverifikasi. |
| 02 | Fondasi cloud terpasang; verifikasi akhir | 14 tabel public dengan RLS, master data, 5 dokumen DEMO, admin dan audit telah dibuat; pengujian role di cloud lulus. Preview Vercel Ready, akses anonim API ditolak, UI login terverifikasi; menunggu pemilik menyelesaikan login positif administrator. Lihat [Tahap 02](STAGE-02.md). |
| 03 | Belum dimulai | Lima register, CRUD, disposisi dasar, pencarian, approval, penomoran sintetis/atomik dan uji konkurensi. |
| 04 | Belum dimulai | Drive privat, folder tahunan WIB, upload 50 MB/file, template resmi, PDF A4 dan Sat-set PDF. |
| 05 | Implementasi dan uji staging selesai; siap review | [Tahap 05](STAGE-05.md): dashboard, notifikasi, CSV, audit dan restore drill metadata terverifikasi. |
| 06 | Dry-run dan UAT teknis selesai di Preview; review data | [Tahap 06](STAGE-06.md): 1.396 baris, 269 siap, 1.127 exception; 155/156 tautan terverifikasi. Persetujuan pemilik diperlukan. |
| 07 | Persiapan release dan arsip historis | [Tahap 07](STAGE-07.md), production terpisah dibuat; UAT staging dan otorisasi cutover. |
| 08 | Prototype sebagian di 01; backend belum dimulai | Disposisi bertingkat, tugas, agenda, rapat/notulen, kontak, kontrak dan proposal, dengan review per modul. |
| 09 | Opsional | Business case, privasi, biaya dan vendor disetujui dahulu. |

## Keputusan dari handover terbaru

- Repository tujuan: ziswafctarsa/ZISWAF-Digital-Office-v2.0, publik, akses WRITE terverifikasi. Hanya source aman serta data sintetis.
- Hosting yang dipilih: Vercel milik ZISWAF CTARSA. Ini memperbarui usulan Netlify di roadmap awal.
- Lima tampilan register tetap mengacu pada roadmap: Masuk, Keluar (SK/SIP), Direktur, Kontraktual, Proposal. Perlakuan Surat Tugas dan Surat Keputusan sebagai tipe/template atau register mandiri perlu penyelarasan dengan PRD sebelum implementasi data.
- Aplikasi lama tetap aktif. Nomor historis dipertahankan, nomor resmi baru mengikuti persetujuan SOP dan hasil rekonsiliasi dua workbook.
- Backend, data produksi, perubahan akses Drive, migrasi dan go-live mengikuti gerbang persetujuan di roadmap.

## Siklus kerja

1. Tentukan tahap aktif dan kriteria penerimaan berdasarkan roadmap.
2. Implementasikan scope, catat keputusan terbuka dan perbarui changelog.
3. Jalankan pengujian yang relevan dan demo hasil untuk pemilik.
4. Perbaiki temuan, minta keputusan review dan buat checkpoint kode setelah persetujuan.
5. Perbarui status tahap dan lanjut sesuai urutan.

## Berikutnya

Review prototype 01.5 di http://127.0.0.1:5173/. Setelah persetujuan, commit dan push checkpoint, lalu siapkan tahap 02. PRD revisi 1.4 dirujuk oleh roadmap dan masih dibutuhkan sebagai referensi rinci sebelum menetapkan schema dan workflow resmi.

### Pembaruan keputusan pemilik — klasifikasi surat
- Jenis direktur: SK Direktur; instruksi tidak menjadi jenis tersendiri.
- Jenis kontraktual aktif: PPP (Perjanjian Pelaksanaan Program) dan SPK. MoU dihapus dari pilihan baru.
- Memo Internal ditambahkan sebagai jenis Surat Keluar untuk prototype (perlu penyelarasan lokasi register final dengan pemilik saat validasi PRD).
- Format Surat Tugas, SK Direktur, PPP, SPK dan Memo Internal diselaraskan dengan contoh dokumen yang diberikan; 13 jenis lain masih format contoh sampai sumber resmi tersedia.

### Checkpoint persiapan Tahap 02
- Undangan Rapat disesuaikan dari referensi terbaru. Total enam jenis memiliki contoh historis; 12 template umum masih dapat diperhalus secara bertahap.
- Rencana kerja Tahap 02 berada di [STAGE-02-PLAN.md](STAGE-02-PLAN.md). Gerbang persetujuan frontend dan checkpoint GitHub tetap dicatat.

### Persetujuan checkpoint Tahap 01.5
- Pemilik menyetujui lanjut Tahap 02 dan meminta checkpoint GitHub terlebih dahulu. Deployment Vercel akan dilakukan oleh pemilik pada akun ZISWAF CTARSA.
- Build publik memakai nomor bukti setor DEMO. Urutan aktual berada dalam file konfigurasi lokal yang diabaikan Git.

### Tahap 03 — Persuratan inti
- Pemilik mengonfirmasi login administrator Tahap 02 berhasil dan menyetujui Tahap 03 pada 22 Desember 2026.
- Lima register kini mendukung pencarian, filter status, draf, edit, archive/restore, submit/approve/reject, disposisi, editor A4 dan ekspor Word/PDF berbasis draf template.
- Mutasi dijalankan melalui RPC PostgreSQL dengan pengecekan profil, cakupan dokumen, revisi dan status. Counter privat per keluarga/tahun menghasilkan nomor DEMO saat persetujuan.
- Migrasi dan smoke test transaksi rollback berhasil pada Supabase staging. Uji lokal mencakup akses tanpa izin, revisi basi, persetujuan berulang, sequence unik, disposisi dan restore.
- Preview staging commit ba799e1 aktif dan login berhasil. Uji UI membuat undangan A4, menyimpan draf, menerbitkan DEMO-03.001, menyelesaikan disposisi dan mengarsipkan dokumen. Dua sesi browser mengajukan persetujuan bersamaan dan menghasilkan DEMO-03.002 serta DEMO-03.003 tanpa duplikasi. Ketiga dokumen uji diarsipkan. Nomor resmi dan saldo awal register menunggu rekonsiliasi sumber serta persetujuan pemilik; review Tahap 03 masih diperlukan.


- Pemilik menyetujui Tahap 03 dan meminta Tahap 04 termasuk lima folder DEMO dan lima alat Sat-set PDF. Implementasi dan status aktivasi ada di [STAGE-04.md](STAGE-04.md).
 
### Tahap 04 — Dokumen dan Google Drive
- Google Drive akun kantor terhubung ke preview staging. Lima kategori dan subfolder 2026 ada; 11 ID unik tanpa duplikasi.
- Uji unggah jamak, PDF preview, versi, arsip dan restore berhasil. File 50.000.001 byte ditolak dan 50.000.000 byte berhasil diunggah termasuk reload/resume; metadata tidak duplikat. Pengujian otorisasi pengguna tanpa profil lulus, 27 tes otomatis lulus.
- Tahap 04 siap review staging; variabel server hanya pada Preview branch. Job kalender tahunan khusus staging masih belum disetel; folder tahun otomatis pada login admin pertama dan fallback unggah. Detail di [STAGE-04.md](STAGE-04.md).

### Tahap 05 — Operasional
- Dashboard, notifikasi, laporan CSV, audit dan backup metadata/restore drill tersedia. Migrasi staging sukses, 27 tes dan build lulus. Detail [STAGE-05.md](STAGE-05.md).




