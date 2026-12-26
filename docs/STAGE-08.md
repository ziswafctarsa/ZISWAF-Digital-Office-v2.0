# Tahap 08 — Disposisi bertingkat

Modul pertama memperluas disposisi surat yang sudah ada. Pengirim awal tetap mengikuti peran yang berlaku. Penerima disposisi terbuka bisa meneruskan instruksi ke penerima aktif. Administrator, sekretariat, dan pimpinan dapat memilih lintas divisi. Peran lain memilih dari divisinya sendiri. Penerima yang sudah ada pada jalur yang sama dikecualikan. Aturan ini adalah rancangan awal untuk direview bersama pengguna.

- Riwayat surat menampilkan pengirim, penerima, instruksi, hubungan induk dan terusan, serta status. Disposisi induk bisa ditandai selesai setelah seluruh terusan langsung selesai.
- Akses baca tetap mengikuti lingkup sebelumnya. Administrator melihat rantai penuh, sementara peserta melihat disposisi yang dikirim atau diterima. Audit mencatat setiap penerusan yang berhasil.
- Uji database lokal meliputi izin dan penolakan akses, batas divisi, penerima berulang, percobaan ulang tanpa duplikasi, status selesai, freeze, serta verifikasi snapshot sebelum dan setelah migrasi.
- Migrasi `20261227100000_stage08_dispositions.sql` dapat diuji dengan data DEMO. UI masih membaca disposisi lama jika skema Tahap 08 belum terpasang. Production tetap dalam mode freeze selama review modul.
