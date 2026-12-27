# Tahap 09 — OCR dokumen

Modul pertama tersedia pada menu OCR Dokumen di Preview staging. Terima PNG, JPG, WebP, dan scan PDF hingga 50 MB. PDF diproses per halaman dengan batas 20 halaman per proses. Pilihan bahasa Indonesia, Inggris, dan gabungan. Hasil bisa diperiksa, diedit, disalin, atau diunduh sebagai TXT.

Worker, mesin OCR, dan model bahasa dimuat dari origin aplikasi yang sama. Pemrosesan berlangsung di browser. File dan teks hasil tidak dikirim ke backend, tidak dimasukkan ke log, dan tidak disimpan ke register. Skema Supabase tidak berubah. Production tetap freeze dan menu OCR belum diaktifkan di sana.

OCR menghasilkan teks biasa. Format tabel, tanda tangan, dan tata letak scan tidak dipertahankan. Periksa terutama angka, nama, dan teks dari gambar buram sebelum dipakai. Tahap 09 lainnya berada di luar perubahan ini.

## Uji staging
Uji pertama gagal pada cara library memuat model bahasa dari objek data. Perbaikan memakai kode bahasa dan model yang disajikan dari origin staging. Preview Vercel kemudian berhasil membaca gambar DEMO dalam bahasa Indonesia, scan PDF DEMO dengan Indonesia dan Inggris, menolak halaman di luar PDF, dan mengunduh hasil TXT. Seluruh 39 tes lulus dan build staging lulus setelah perbaikan. Status database production diperiksa dengan query baca saja dan tetap freeze.

## Simulasi TTE
Menu TTE DEMO menerima dokumen berstatus disetujui dengan nomor DEMO. Admin dan sekretariat dapat mengajukan kepada admin atau pimpinan aktif. Permintaan mencatat nomor dan revisi register. Hanya penandatangan yang dipilih yang dapat menyetujui atau menolak. Penolakan wajib beralasan. Pengaju atau admin dapat membatalkan. Keputusan dan pembatalan tercatat di audit. Untuk uji staging satu akun, admin dapat dipilih sebagai penandatangan permintaannya sendiri.

Modul hanya mensimulasikan alur keputusan. Sebelum TTE operasional, perlu keputusan mitra PSrE, persetujuan biaya dan privasi, penguncian berkas PDF yang akan ditandatangani, dan UAT pemrosesan serta verifikasi sertifikat. Data dan berkas tidak dikirim ke vendor. Sebagai langkah awal email dan WhatsApp, hasil simulasi dapat menjadi draf pemberitahuan yang bisa disunting dan disalin. Tidak ada koneksi vendor perpesanan atau pengiriman otomatis.

Uji Preview Vercel menggunakan DEMO-02-DIR-001. Permintaan dan persetujuan simulasi berhasil, dua kejadian audit tercatat, dan draf pemberitahuan muncul tanpa pengiriman. Seluruh 40 tes dan build lulus. Pemeriksaan baca saja memastikan production tetap freeze dan skema TTE DEMO hanya diterapkan di staging.

## Pemberitahuan email dan WhatsApp
Menu Pemberitahuan DEMO membawa draf dari simulasi TTE, memungkinkan penyuntingan, dan mengirim ke kotak uji internal dengan riwayat serta audit. Kotak uji tidak menghubungi alamat eksternal. Kanal eksternal hanya berjalan pada Vercel Preview dengan database staging aktif, admin terautentikasi, konfirmasi manual, serta akun dan tujuan tes yang dipasang server. Pesan eksternal memakai payload fiktif tetap. Status diterima penyedia berbeda dari bukti pesan tiba di akun tes. ID pengiriman tidak dijalankan ulang jika hasil belum diketahui.

Konfigurasi Preview saja: `OFFICE_EXTERNAL_TEST_ENABLED`, `SUPABASE_SECRET_KEY`, `OFFICE_TEST_SMTP_URL` (SMTPS kredensial akun pengirim), `OFFICE_TEST_EMAIL_FROM`, `OFFICE_TEST_EMAIL_TO`, dan untuk nomor tes Meta, `OFFICE_TEST_WA_PHONE_ID`, `OFFICE_TEST_WA_TOKEN`, `OFFICE_TEST_WA_API_VERSION`, `OFFICE_TEST_WA_TO`. Aktifkan setelah akun pengirim resmi dan tujuan tes diverifikasi. Jangan menyimpan nilai ini di GitHub atau variabel browser.

Asisten draf menyediakan template lokal. Opsi AI hanya memakai contoh fiktif tetap dengan `OFFICE_TEST_AI_ENABLED`, `OFFICE_TEST_AI_MODEL`, dan `OPENAI_API_KEY` yang perlu persetujuan akun dan biaya. Data arsip tidak masuk ke permintaan AI. TTE tersertifikasi tetap menunggu vendor yang disetujui.

## Uji pemberitahuan di staging
Draf hasil persetujuan TTE DEMO berhasil dibuka di Pemberitahuan DEMO. Pesan Email dari draf itu dan pesan WhatsApp dari template fiktif berhasil masuk kotak uji serta tampil di riwayat. Semua 41 tes dan build lulus pada tahap ini. Gmail SMTP kemudian dikonfigurasi khusus Preview. Satu email dengan subjek **[DEMO] Uji pengiriman Tahap 09** diterima penyedia dan terverifikasi masuk ke kotak masuk akun kantor. WhatsApp eksternal ditunda. Model AI berbayar dan TTE tersertifikasi menunggu keputusan penyedia. Production lokal tetap menampilkan mode freeze.
