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
