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
- Akun Google Cloud yang sebelumnya aktif adalah akun pribadi. Akun kantor tersedia tetapi Google meminta verifikasi ulang password. Aktivasi OAuth, folder Drive nyata, upload/resume end-to-end dan gerbang Tahap 04 masih menunggu koneksi.
