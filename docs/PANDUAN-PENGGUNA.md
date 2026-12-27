# Panduan pengguna ZISWAF Digital Office 2.0

Buka [Vercel Preview](https://ziswaf-digital-office-v20-git-stage-02-foundation-ziswafctarsa.vercel.app/) dan masuk dengan akun staging yang diberikan administrator. Untuk latihan, gunakan surat, lampiran, dan kontak berlabel **DEMO**. Nomor yang terbit di staging memakai awalan `DEMO-`.

## Alur harian menurut peran

| Peran | Pekerjaan di aplikasi |
| --- | --- |
| Staf | Membuat, memperbaiki, dan mengajukan draf milik sendiri. Mengerjakan disposisi dan tugas yang diterima. |
| Sekretariat | Mengelola draf dalam cakupan akses, mengajukan ulang setelah revisi, serta mengirim disposisi dan memantau tindak lanjut. |
| Pimpinan | Menilai dokumen dalam cakupan akses, menyetujui atau menolak dengan catatan, serta memberi disposisi. |
| Pemeriksa | Membaca dokumen dan audit dalam cakupan akses. Buka **Audit Log** untuk melihat peristiwa dan mengekspor CSV bila diperlukan. |
| Administrator | Mengelola akses, memeriksa audit, mengatur penyimpanan Drive, menjalankan dry-run migrasi, dan memverifikasi cadangan metadata. |

Surat **Terbatas** hanya muncul bagi pihak yang menerima akses sesuai kewenangan, termasuk pembuat dan penerima disposisi. Jika surat yang dibutuhkan tidak muncul, minta pengelola memeriksa lingkup akses dokumen.

## Membuat dan menyetujui surat

1. Buka register **Surat Masuk**, **Surat Keluar**, **Surat Direktur**, **Surat Kontraktual**, atau **Proposal Bantuan**. Pilih **+ Buat dokumen**, lalu isi perihal, pihak, tanggal, jenis, dan klasifikasi.
2. Pilih template yang sesuai jika tersedia, lalu klik **Simpan draf**. Untuk template yang dapat diedit, buka **Edit → Buka editor surat A4**. Blok teks untuk mengatur font dan ukuran. Atur spasi, indentasi dan tab stop pada paragraf yang dipilih. Periksa kop, perihal, isian template, dan tanda tangan sebelum mengunduh Word atau PDF.
3. Tambahkan lampiran dari **Lampiran & versi → Pilih lampiran → Unggah ke Drive**. Maksimum 50 MB per file. Gunakan **Pratinjau** untuk memeriksa berkas dan **Versi baru** untuk mengganti berkas sambil menyimpan riwayat. Pilih **Pulihkan** untuk mengaktifkan versi arsip yang diperlukan.
4. Klik **Ajukan persetujuan** pada draf. Pimpinan atau administrator membuka surat dari **Notifikasi** atau register, lalu memilih **Setujui & terbitkan nomor DEMO** atau **Tolak** dan mengisi alasan. Jika ditolak, perbaiki draf dan ajukan kembali.
5. Temukan dokumen dengan mencari nomor, perihal, atau pihak dan gunakan filter status. Dokumen disetujui dapat diunduh dari detail apabila memakai template.

## Menindaklanjuti disposisi

1. Pengirim membuka dokumen, memilih penerima di panel **Disposisi**, mengisi instruksi, lalu memilih **Kirim disposisi**.
2. Penerima membuka notifikasi dan memeriksa instruksi. Jika ada pelaksana lain yang berwenang, pilih **Teruskan disposisi**, pilih penerima, dan klik **Kirim terusan**.
3. Penerima terusan memilih **Tandai selesai** setelah tindak lanjut selesai. Setelah semua terusan selesai, penerima induk dapat menutup disposisi induk. Periksa status setiap tingkat pada detail surat.

## Modul pendukung

| Menu | Cara memakai |
| --- | --- |
| **Tugas** | Buat tugas, pilih penanggung jawab dan tenggat WIB, lalu jalankan **Mulai kerjakan** dan **Tandai selesai**. |
| **Agenda** | Pilih minggu yang benar, isi jam WIB dan akses agenda. Dari agenda, buka **Rapat & notulen**, simpan draf, lalu finalisasi saat selesai diperiksa. |
| **Kontak** | Gunakan pencarian nama atau organisasi. Pilih akses pribadi atau divisi jika sesuai. Kontak yang diarsipkan dapat dicari lewat filter **Arsip** dan dipulihkan. |
| **Monitoring Kontrak & Proposal** | Pilih register, buka **Edit monitoring**, dan catat status serta tanggal tindak lanjut. Gunakan filter lewat tenggat untuk menentukan prioritas. |
| **Laporan**, **Audit Log**, **Arsip Historis** | Gunakan filter untuk menentukan cakupan sebelum mengekspor atau membuka detail sumber. |
| **OCR Dokumen** dan **Sat-set PDF** | Baca teks dari scan atau jalankan operasi PDF di browser. Periksa teks hasil OCR, terutama nama, angka dan tanggal. |
| **TTE DEMO** dan **Pemberitahuan DEMO** | Gunakan dokumen dan pesan fiktif untuk simulasi keputusan TTE serta kotak uji internal. WhatsApp eksternal ditunda. |
| **Bukti Setor Zakat** | Administrator mengisi identitas, menambah baris setoran bila perlu, lalu memeriksa pratinjau. Nomor diberikan saat bukti diterbitkan. Buka bukti tersimpan untuk mengunduh Word atau PDF. |

## Pemeriksaan administrator

- **Google Drive** menampilkan status koneksi dan **Uji koneksi dan folder**. Bila unggahan terputus, pilih ulang file yang sama untuk melanjutkan.
- **Migrasi & UAT** menerima CSV untuk dry-run. Tinjau baris siap, duplikat dan exception. **Rollback simulasi** mengembalikan proyeksi lokal.
- **Backup & Restore → Buat snapshot → Uji restore** menguji cadangan metadata di tabel sementara. Cadangan ini mencakup metadata, sementara berkas asli berada di Drive. Periksa stempel **Restore terverifikasi**.
- Jika muncul banner **Freeze — operasional baca saja**, lanjutkan pemeriksaan yang bersifat baca dan hubungi administrator bila operasi tulis diperlukan.

[Hasil latihan operasional dan prosedur rollback](STAGE-11.md)
