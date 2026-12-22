# Tahap 04 — Arsip Drive dan Sat-set PDF

## Hasil implementasi
- Gateway server-side Vercel menggunakan Supabase Auth, pengecekan akses dokumen dan OAuth Google Drive scope drive.file. Token refresh dienkripsi AES-256-GCM di skema privat; kunci server tidak dikirim ke browser.
- Setelah pemilik memberikan consent Google, aplikasi membuat satu folder ZISWAF Digital Office - STAGING, lima folder kategori, dan subfolder tahun WIB. ID folder diambil dari Drive generateIds dan dipilih atomik oleh PostgreSQL; semua retry menggunakan ID yang sama.
- Tahun otomatis dipersiapkan saat administrator login pertama kali tiap tahun, dan fallback selalu tersedia saat unggah. Endpoint ensure dengan CRON_SECRET tersedia untuk penjadwalan masa depan; jadwal tahunan preview belum diaktifkan.
- Lampiran jamak maksimal 50.000.000 byte per file, transfer potongan 2 MiB dengan status resumable dan retry. Metadata/versi di Supabase, byte file di Drive; arsip dan restore mempertahankan file sebelumnya. Draft/pending/approved dibatasi sesuai workflow; unggahan belum selesai menghalangi pengajuan sampai selesai, dibatalkan, atau kedaluwarsa.
- Sat-set PDF memproses penggabungan, ekstrak halaman, optimasi/kompres visual, putar halaman dan gambar menjadi PDF secara lokal di browser. Editor A4 18 template dan Word/PDF terdahulu tetap tersedia.

## Aktivasi Google Drive staging
1. Masuk Google Cloud Console dengan akun resmi ZISWAF CTARSA, buat/pilih proyek khusus staging, aktifkan Google Drive API. Siapkan OAuth consent untuk organisasi internal bila tersedia. Jika External gunakan test user akun pemilik; token testing dapat kedaluwarsa.
2. Buat OAuth Client ID jenis Web application. Authorized redirect URI persis:
   https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/api/drive
3. Pada Vercel Settings > Environment Variables, khusus Preview branch stage-02-foundation, isi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_DRIVE_REDIRECT_URI (URI di atas), GOOGLE_DRIVE_OWNER_EMAIL (akun pemilik Drive yang disetujui), dan SUPABASE_SECRET_KEY (secret key server dari proyek Supabase staging). Jangan menaruh key pada variabel VITE_ atau repository.
4. Redeploy preview. Dari akun administrator, buka dokumen dan pilih Hubungkan Google Drive; pemilik menyetujui consent Google. Aplikasi akan membuat struktur folder staging otomatis. Tidak ada perubahan sharing/publik.
5. Uji unggah dua file DEMO, batas 50 MB, retry, preview, versi baru, archive/restore dan akses akun tanpa hak. Audit dan verifikasi folder aktual wajib dilakukan sebelum gerbang Tahap 04 dinyatakan selesai.

## Status
- Migrasi Tahap 04 diterapkan pada proyek ZISWAF CTARSA staging melalui SQL Editor. Privilege cloud memastikan pengguna biasa tidak dapat membaca token dan service role dapat mengakses RPC gateway; RLS skema privat aktif.
- Uji metadata PostgreSQL, versi, restore, batas 50 MB, lock workflow dan klaim ID folder paralel lulus secara lokal. Uji PDF lokal memverifikasi urutan halaman, ekstraksi, rotasi dan dokumen asli.
- OAuth internal pada proyek Google Cloud ZISWAF Digital Office Staging telah diaktifkan memakai akun kantor. Preview Vercel commit 125d8e3 berhasil redeploy dan akun administrator memberikan consent Drive scope drive.file. Lima variabel gateway server tersedia khusus branch Preview staging; salinan SUPABASE_SECRET_KEY Production yang tidak diperlukan dihapus dengan izin eksplisit pemilik.

## Hasil verifikasi cloud — 22 Desember 2026
- Google Drive terhubung. Folder induk ZISWAF Digital Office - STAGING memiliki lima kategori, masing-masing dengan subfolder 2026; database menghitung 11 ID folder berbeda, termasuk 5 folder tahunan. Pembuatan ulang melalui tombol ensure tidak menggandakan folder. Isi Surat Keluar/2026 dibaca langsung di Drive dan cocok dengan UI aplikasi.
- Unggah jamak DEMO-A.pdf dan DEMO-B.pdf berhasil. Pratinjau DEMO-A.pdf menampilkan dua halaman dari Drive privat. Versi baru DEMO-Gambar.png menjadi versi 2, versi 1 diarsipkan; restore versi 1 mengarsipkan versi 2. Archive dan restore DEMO-B.pdf juga berhasil.
- File 50.000.001 byte ditolak UI. File sintetis tepat 50.000.000 byte diunggah dengan potongan 2 MiB. Reload dilakukan setelah potongan pertama selesai; UI mendeteksi unggahan tertunda, memilih ulang file identik melanjutkan sesi dari offset yang sudah tersimpan. Upload selesai dengan satu metadata berukuran tepat 50.000.000 byte dan satu grup versi. File DEMO besar diarsipkan.
- Transaksi pengujian role authenticated menggunakan akun tanpa profil menunjukkan 0 lampiran terlihat dan privilege EXECUTE RPC provider ID false. RLS dan token server privat sebelumnya juga telah diverifikasi.
- Sat-set PDF: UI browser menggabungkan dua PDF, menghasilkan PDF dari PNG, mengoptimalkan PDF dan menyediakan unduhan hasil. Uji otomatis ekstrak, rotasi, penggabungan, urutan halaman, ukuran serta preservasi asli lulus.
- Total 27 tes otomatis lulus pada pengujian ulang. Kesiapan fitur Tahap 04 staging telah terverifikasi. Folder tahun dibuat otomatis pada login admin pertama tiap tahun dan ketika unggah; job kalender khusus staging belum dijadwalkan. Review pemilik dan gerbang produksi tetap mengikuti roadmap.
