# Tahap 09 — OCR dokumen

Modul pertama tersedia pada menu OCR Dokumen di Preview staging. Terima PNG, JPG, WebP, dan scan PDF hingga 50 MB. PDF diproses per halaman dengan batas 20 halaman per proses. Pilihan bahasa Indonesia, Inggris, dan gabungan. Hasil bisa diperiksa, diedit, disalin, atau diunduh sebagai TXT.

Worker, mesin OCR, dan model bahasa dimuat dari origin aplikasi yang sama. Pemrosesan berlangsung di browser. File dan teks hasil tidak dikirim ke backend, tidak dimasukkan ke log, dan tidak disimpan ke register. Skema Supabase tidak berubah. Production tetap freeze dan menu OCR belum diaktifkan di sana.

OCR menghasilkan teks biasa. Format tabel, tanda tangan, dan tata letak scan tidak dipertahankan. Periksa terutama angka, nama, dan teks dari gambar buram sebelum dipakai. Tahap 09 lainnya berada di luar perubahan ini.
