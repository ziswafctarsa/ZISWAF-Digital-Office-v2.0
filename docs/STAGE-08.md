# Tahap 08 — Disposisi bertingkat

Modul pertama memperluas disposisi surat yang sudah ada. Pengirim awal tetap mengikuti peran yang berlaku. Penerima disposisi terbuka bisa meneruskan instruksi ke penerima aktif. Administrator, sekretariat, dan pimpinan dapat memilih lintas divisi. Peran lain memilih dari divisinya sendiri. Penerima yang sudah ada pada jalur yang sama dikecualikan. Aturan ini adalah rancangan awal untuk direview bersama pengguna.

- Riwayat surat menampilkan pengirim, penerima, instruksi, hubungan induk dan terusan, serta status. Disposisi induk bisa ditandai selesai setelah seluruh terusan langsung selesai.
- Akses baca tetap mengikuti lingkup sebelumnya. Administrator melihat rantai penuh, sementara peserta melihat disposisi yang dikirim atau diterima. Audit mencatat setiap penerusan yang berhasil.
- Uji database lokal meliputi izin dan penolakan akses, batas divisi, penerima berulang, percobaan ulang tanpa duplikasi, status selesai, freeze, serta verifikasi snapshot sebelum dan setelah migrasi.
- Migrasi `20261227100000_stage08_dispositions.sql` dapat diuji dengan data DEMO. UI masih membaca disposisi lama jika skema Tahap 08 belum terpasang. Production tetap dalam mode freeze selama review modul.

## Hasil uji disposisi di staging
Alur kirim, teruskan, selesaikan terusan, lalu selesaikan induk lulus melalui RPC yang dipakai aplikasi. Uji memastikan staf luar rantai ditolak dan induk belum bisa ditutup saat terusan masih terbuka. Empat kejadian disposisi masuk audit selama uji. Transaksi di-rollback dan pemeriksaan setelah uji menunjukkan nol akun serta nol dokumen fixture tersisa.

## Tugas dan agenda
- Tugas menyimpan judul, catatan, penanggung jawab, prioritas, tenggat WIB, dan status. Admin, sekretariat, dan pimpinan dapat menugaskan pengguna aktif. Peran lain membuat tugas untuk sendiri. Daftar dibatasi ke pembuat, penanggung jawab, dan admin. Penanggung jawab dapat memulai dan menuntaskan tugas. Pembuat atau admin dapat membuka kembali.
- Agenda mingguan memakai WIB dengan jam mulai/selesai, lokasi, catatan, dan visibilitas. Agenda pribadi dapat dibaca penyelenggara dan admin. Agenda divisi juga dapat dibaca rekan satu divisi. Penyelenggara atau admin dapat mengedit dan membatalkan agenda.
- Pemeriksaan revisi melindungi perubahan yang berbarengan. Skema dan cadangan mencakup kedua modul. Snapshot lama tetap dapat diverifikasi. Menu modul baru muncul di staging selama review. Integrasi kalender eksternal, pengingat, dan notulen berada di luar irisan ini.

## Hasil uji tugas dan agenda di Preview staging
Tugas DEMO prioritas tinggi tersimpan dan berpindah dari Terbuka ke Dikerjakan lalu Selesai melalui UI. Agenda DEMO pribadi tersimpan dengan waktu 09.00–10.00 WIB, lokasi berhasil diubah, dan agenda tampil pada minggu yang tepat. Setelah dibatalkan, agenda masih bisa dilihat melalui filter riwayat. Kedua contoh tetap tersedia di staging sebagai data DEMO. Database production terverifikasi masih frozen, dan skema Tugas serta Agenda hanya diterapkan di staging. Seluruh 35 tes dan build lulus.

## Rapat dan notulen
Agenda menjadi sumber jadwal, lokasi, dan visibilitas rapat. Panel Rapat & notulen mencatat peserta, pembahasan, keputusan, serta tindak lanjut. Penyelenggara atau admin dapat menyimpan draf, memfinalisasi, dan membuka kembali dengan konfirmasi. Notulen final mengikuti akses agenda. Draf hanya dapat dibaca oleh penyelenggara dan admin. Agenda yang dibatalkan tetap menyimpan riwayat notulen dalam mode baca saja. Modul mengikuti freeze dan menyertakan notulen di cadangan metadata. Tidak ada undangan eksternal yang dikirim.

Uji Preview staging menggunakan agenda **DEMO Tahap 08 - Rapat dan notulen**. Draf berhasil disimpan dan dimuat ulang, difinalisasi, dibuka kembali tanpa kehilangan isi, lalu difinalisasi lagi. Contoh final tersedia di staging. Seluruh 36 tes dan build lulus. Pemeriksaan production menunjukkan operasi masih dibekukan dan skema notulen belum terpasang.

## Direktori kontak
Menu Kontak di staging mendukung penyimpanan nama, organisasi, jabatan, kategori, email, telepon, dan catatan. Ada pencarian, filter kategori, serta arsip yang bisa dipulihkan. Akses awal bersifat pribadi untuk pemilik dan admin. Pemilik dapat berbagi ke divisinya, sementara perubahan tetap dibatasi ke pemilik atau admin. Direktori tidak mengirim email maupun pesan. Perubahan mengikuti freeze dan disertakan dalam audit serta cadangan metadata.

Uji pada Preview Vercel mencakup tambah kontak DEMO, pencarian organisasi, perubahan jabatan, arsip, dan kembali ke daftar aktif setelah pemulihan. Peralihan filter setelah perubahan diuji ulang setelah perbaikan pembaruan daftar. Kontak fiktif tetap tersedia di staging untuk review. Seluruh 37 tes dan build lulus. Production diperiksa dalam mode freeze dan skema kontak belum diterapkan di sana.

## Monitoring kontrak dan proposal
Menu monitoring di staging membaca surat kontraktual dan proposal yang sudah ada. Pengguna dapat mencatat progres, tanggal tindak lanjut WIB, dan catatan. Kontrak berstatus disetujui diberi penanda masa berlaku dalam 30 hari atau lewat. Perubahan monitoring tidak mengubah status persetujuan, nomor surat, atau tanggal kontrak. Hak baca mengikuti akses register dan perubahan dibatasi ke pengelola atau staf pemilik/penanggung jawab. Data disertakan dalam audit dan cadangan metadata. Pengingat ditampilkan dalam aplikasi.

Uji Preview Vercel mencakup menyimpan tindak lanjut pada kontrak contoh, menampilkannya melalui filter lewat tenggat, menuntaskan tindak lanjut proposal contoh, dan membuka dokumen asal. Perubahan DEMO tetap tersedia di staging. Seluruh 38 tes dan build lulus. Production terverifikasi freeze dan belum memakai skema monitoring.
