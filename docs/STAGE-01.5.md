# Tahap 01.5 — Pemulihan source dan panel collapsible

Tanggal audit: 21 Desember 2026.

- Source utama: paket Tahap 01.4 (React, TypeScript, Vite). Paket Tahap 00 digunakan sebagai referensi fondasi; aset logo dan hero dipertahankan.
- Referensi terakhir: ZISWAF-01.5-Offline.html. Perubahan panel kiri/kanan direkonstruksi pada source, termasuk breakpoint 960/1060 px, drawer aktivitas, tombol akses, Escape, perubahan ukuran layar, dan preferensi reduced motion.
- Modul demo, data fiktif dan desain visual dipertahankan. Seluruh state aplikasi bersifat sementara.
- Repository tujuan terverifikasi publik, ukuran nol, branch default main, izin push melalui konektor GitHub. GitHub CLI ditemukan melalui path lengkap; pemeriksaan dengan akses jaringan mengonfirmasi login wgpgit-player dan izin WRITE. Commit dan push menunggu persetujuan review.
- npm ci berhasil. Enam pengujian unit lolos, pemeriksaan TypeScript dan build produksi berhasil.
- Tahap 02 menunggu persetujuan frontend. Supabase, autentikasi/RLS, Drive, audit trail, upload aktual, penomoran resmi dan penyimpanan data belum terhubung.

## Changelog
- 01.5: panel kiri dan kanan dapat ditutup secara independen; workspace melebar; drawer aktivitas untuk tablet/mobile; animasi dan label versi.
- 01.4: navigasi pencarian dan Buat Baru menyatu dengan workspace.
- 01.3: redesign dashboard tiga kolom.
- 00: project foundation.

## Deployment berikutnya
Setelah review dan push, impor repository ke akun Vercel ZISWAF CTARSA. Framework Vite, install command npm ci, build command npm run build, output directory dist, Node.js 24. Pastikan akun/team benar sebelum membuat atau menghubungkan project. Jangan memasukkan data internal atau secret ke repo publik.

## Audit browser
- Chromium: 1440, 900, 390 px. Panel kiri/kanan independen dan area kerja melebar; drawer tablet/mobile menutup melalui Escape; tidak ada overflow horizontal pada ukuran yang diuji.
- Semua 16 navigasi dapat dibuka; Buat Baru, notifikasi, profil, pratinjau A4, dan gambar hero terverifikasi.
- Nama kategori register lama dipertahankan. Surat Tugas tersedia sebagai template; pemisahan Surat Keputusan dan Surat Tugas sebagai register mandiri belum ada dalam source historis dan perlu keputusan sebelum perubahan cakupan.


## Perbaikan tampilan sempit
- Tabel dashboard dan register beralih ke daftar responsif saat ruang kerja kurang lebar, menampilkan seluruh metadata dan aksi tanpa scroll horizontal. Kartu kategori dua kolom pada layar kecil.
- Browser lokal pada area 456 px: lebar tabel 431 px dan scrollWidth 431 px untuk dashboard dan Surat Masuk; enam unit test, TypeScript dan build lulus kembali.

## Pembuatan surat dengan kop ZISWAF CTARSA
- Menu Buat Surat tersedia dari navigasi dan Buat Baru. Sembilan template awal dipertahankan dan dilengkapi jenis dokumen register: Surat Keputusan, SK Direktur, Instruksi Direktur, PKS, SPK, MoU dan empat jenis proposal bantuan (19 pilihan total). Surat Masuk tetap alur pencatatan surat diterima.
- Kop surat PNG asli dari pemilik digunakan sebagai gambar halaman A4. Draf dihasilkan secara lokal dari isian, dapat diedit, disimpan ke register sesuai kategori, dibuka ulang dan diajukan review simulasi.
- Penomoran masih DEMO, tanda tangan berupa isian nama/jabatan, template merupakan draf contoh yang perlu validasi SOP/format resmi. Data sesi belum tersimpan ke database.
- Cetak/PDF menggunakan komposisi A4 satu halaman, dengan deteksi naskah terlalu panjang sebelum mencetak. Dokumen multipage direncanakan pada tahap dokumen/PDF.
- Audit: 9 unit test dan build TypeScript/Vite lulus; 19 template ditemukan di browser. Surat Undangan berhasil digenerate, disimpan ke Surat Keluar dan dibuka ulang pada viewport 456 px tanpa overflow horizontal. Pratinjau Surat Tugas desktop 1440 px dan PDF satu halaman A4 berhasil.

## Editor format surat dan unduhan Word/PDF
- Font Arial, Times New Roman dan Courier New; ukuran huruf 8–24 pt; spasi baris dan paragraf; perataan kiri/tengah/kanan/justify; tab stop 2–8 cm. Tombol Tab dan Ratakan : menyusun label–nilai, termasuk dukungan tombol Tab pada keyboard.
- Penandatangan dan jabatan dapat diisi; posisi/tinggi tanda tangan dapat dipilih dan gambar PNG/JPG dapat dilampirkan ke draf lokal.
- Unduh Word (.docx) dan PDF (.pdf) langsung tanpa dialog cetak. Word menggunakan teks dan tab stop native yang dapat diedit; kop ditanam sebagai gambar header di belakang teks. PDF menggunakan teks dengan tata letak dari pratinjau A4 dan kop di setiap halaman. Format standar PDF menggunakan font ekuivalen Helvetica, Times, dan Courier.
- Pratinjau dan PDF mendukung beberapa halaman, menggantikan batas satu halaman pada versi sebelumnya. Data dan gambar tanda tangan masih berada di sesi prototype.
- QA: 12 unit test, TypeScript dan build lulus. Browser desktop dan mobile 390 px: unduhan Word/PDF sukses; titik dua sejajar, tombol Tab menyisipkan karakter tab, gambar tanda tangan terbawa. PDF 3 halaman A4 berhasil; struktur DOCX diverifikasi memiliki teks akhir, ukuran huruf, font, spasi, tab native, kop dan gambar tanda tangan.

## Editor rich-text pada kertas A4 dan lembar disposisi digital
- Editor berbasis Tiptap: isi surat dapat diketik pada tampilan kertas A4 dengan kop asli. Seleksi karakter dapat mengubah font, ukuran, tebal, miring, garis bawah dan coret. Paragraf aktif/terseleksi dapat mengubah perataan, spasi, indent kiri/kanan/baris pertama, tab stop, dan penataan titik dua. Undo/redo serta zoom ditambahkan.
- Perihal, penerima dan penandatangan dapat diisi langsung di kertas; data generator, tanggal dan gambar tanda tangan tetap tersedia pada panel Data surat. Mode edit menggunakan kertas yang memanjang untuk naskah panjang; mode Pratinjau cetak menampilkan pemisahan halaman A4 aktual.
- Format run dan paragraf disimpan sebagai bagian draf; keluaran DOCX memakai font/ukuran per run dan properti paragraf native, PDF memakai tata letak yang sama dengan pratinjau cetak.
- Modul Disposisi memakai desain asli PDF Lembar Disposisi ZISWAF CTARSA (210 x 165 mm), termasuk data surat, nomor agenda, sifat, perihal, petugas otoritatif, paraf, tanggal terbit, catatan/arahan Direktur, penerima mandatori dan tindak lanjut. Data surat dapat terisi dari register, disimpan, dibuka ulang, ditandai selesai dan diunduh sebagai PDF. Naskah yang melampaui ruang isian PDF diteruskan ke lampiran.
- Data tetap sesi prototype; tanda tangan/paraf adalah isian visual. Tidak ada autentikasi, penomoran resmi, workflow digital signature, penyimpanan permanen atau distribusi surat aktual.
- QA: 13 unit test, typecheck dan build lulus. Browser desktop: blok sebagian teks menjadi Times New Roman 18 pt tebal sementara teks lain tetap Arial 11 pt; spasi, indent dan tab stop per paragraf terverifikasi. Word/PDF terbentuk, termasuk format run dan indent di XML Word. Disposisi diisi, disimpan, dibuka ulang dan PDF hasilnya dirender sesuai template asli. Browser 390 px terverifikasi tanpa overflow horizontal halaman.

## Penyesuaian template dari contoh surat ZISWAF CTARSA
- Keputusan pemilik: MoU dihapus dari pilihan template/jenis dokumen baru; PKS diganti PPP (Perjanjian Pelaksanaan Program); Instruksi Direktur dihapus sebagai kategori mandiri dan isi keputusan/instruksi diarahkan ke SK Direktur. Register tetap lima sesuai roadmap.
- Memo Internal ditambahkan berdasarkan contoh memo dan sementara dicatat pada register Surat Keluar sebagai jenis tersendiri. Total pilihan menjadi 18.
- SK Direktur: judul dan nomor terpusat, konsiderans Menimbang–Mengingat–Memperhatikan, MEMUTUSKAN, diktum, penetapan dan tembusan. Dasar hukum/pertimbangan diisi pengguna, tidak diambil otomatis dari keputusan historis.
- Surat Tugas: judul dan nomor terpusat, salam, agenda, waktu/lokasi, tabel NO–NAMA–JABATAN yang dapat diedit dan ditambah baris pada kertas, terbit dengan tabel asli Word dan PDF.
- PPP: identitas dua pihak, dua nomor rujukan, enam bagian pasal, dua blok tanda tangan; SPK: pemberi/penerima tugas, lingkup pekerjaan, nilai, waktu, pembayaran dan serah terima, dua blok tanda tangan. Isi syarat/nilai disediakan pengguna. Basis struktur merupakan referensi lama, belum pengesahan syarat baru.
- Memo Internal: Kepada/Dari/Perihal/Lampiran/Tanggal, uraian, tabel perbandingan opsional dan tiga blok Disetujui–Diperiksa–Disusun. Lembar disposisi yang dilampirkan sesuai modul digital yang telah dibuat sebelumnya.
- Dokumen rujukan dibaca lokal untuk struktur dan redaksi; file asli, nomor resmi historis, identitas pribadi, nominal, rekening dan tanda tangan tidak dimasukkan ke repo atau asset aplikasi.
- QA: 16 unit test, typecheck dan build lulus; 18 template tampil di browser dan pilihan lama tidak tampil. Pratinjau tabel Surat Tugas dengan dua petugas dummy dan Word/PDF berhasil; struktur tabel native Word dan heading PPP terverifikasi. Heading MEMUTUSKAN dan Pasal 1 rata tengah, isian PPP dihasilkan ulang dengan data contoh.

## Navigasi dan seleksi blok tanda tangan
- Nama dan jabatan pada masing-masing kolom tanda tangan menjadi teks rich-editable. Placeholder merupakan teks yang dapat dipilih/diganti, bukan atribut placeholder input kosong.
- Home/End ke awal/akhir paragraf, Shift+Home/End dan Shift+panah untuk seleksi, panah atas/bawah antarbaris, panah kiri/kanan di batas teks antarkolom, dan Tab untuk fokus antarblok. Toolbar mengikuti editor tanda tangan yang aktif.
- Format font/ukuran/tebal dan atribut paragraf pada nama maupun jabatan disimpan pada draf dan digunakan di pratinjau, DOCX serta PDF.
- QA: 17 unit test dan build lulus; browser Memo Internal terverifikasi seleksi placeholder utuh, panah bawah ke jabatan, panah kanan ke kolom berikutnya, perubahan format lokal, simpan/buka ulang, serta unduhan Word/PDF.

## Contoh resmi Undangan Rapat
- Format Undangan Rapat disesuaikan dari contoh asli baru: tanggal di kanan, Nomor/Lamp./Hal dengan tab stop, tujuan surat, salam, paragraf dengan indent baris pertama, Hari/Tanggal, Waktu, Agenda, Tempat, isian Meeting ID/Passcode opsional dan blok tanda tangan lembaga di tengah.
- Nomor resmi, agenda spesifik, ID rapat, passcode, identitas dan tanda tangan dari dokumen sumber tidak disalin ke aplikasi. Data ditulis pengguna pada sesi draf.
- Enam jenis kini mempunyai referensi historis; 12 jenis lainnya tetap template umum untuk penyempurnaan bertahap.
- QA: 18 unit test, TypeScript dan build lulus. Browser berhasil menghasilkan Undangan Rapat satu halaman dari data dummy dan mengunduh PDF; hasil render diperiksa.

## Pratinjau lampiran aktual
- File yang dipilih pada formulir disimpan sebagai objek File dalam sesi lokal dan dapat dibuka sebelum maupun setelah pencatatan disimpan. Gambar, PDF dengan navigasi halaman, dan teks dapat dipratinjau; file asli dapat diunduh. Format lainnya termasuk Word tersedia melalui unduhan asli.
- Lampiran lama yang hanya memiliki nama file perlu dipilih kembali dari formulir edit. Penyimpanan permanen tetap direncanakan pada Tahap 02. Batas 50 MB per file berlaku.
- Server lokal melayani modul worker PDF.js dengan MIME JavaScript dan mendukung MIME WebAssembly.
- QA: 20 unit test, TypeScript dan build produksi lulus. Browser berhasil menampilkan gambar dan PDF aktual sebelum/atau setelah menyimpan pencatatan pada viewport sempit; gambar dan PDF kembali tampil setelah penyimpanan.

## Koreksi Perihal dan Bukti Setor Zakat
- Metadata Perihal pada template umum kini sejajar dengan titik dua, mengikuti font kertas dan tetap dapat diedit dengan isi awal yang otomatis diisikan. Isi draf dan struktur template khusus dipertahankan.
- Menu Bukti Setor Zakat tersedia pada navigasi dan Buat Baru. Format merujuk dokumen asli dengan identitas muzaki, tabel Objek ZIS/Uraian/VIA/Jumlah, total, terbilang otomatis, pengesahan amil, penyetor, catatan kaki, serta logo dan aksen biru-hijau.
- Nomor terakhir dari pemilik disimpan pada konfigurasi lokal yang diabaikan Git; build publik menggunakan nomor DEMO. Urutan dilanjutkan pada bulan/tahun tanggal setoran; arsip dan urutan lokal tersimpan dalam browser. Penomoran terpusat dan sinkronisasi antarperangkat mengikuti Tahap 02.
- Unduhan PDF dan Word tersedia setelah penerbitan; tabel Word dapat diedit. Tidak ada nomor penerbitan yang digunakan untuk pengujian browser.

## Penyempurnaan Bukti Setor Zakat
- Kop tiga kolom mengikuti dokumen rujukan asli: logo asli yang terdapat dalam DOCX, nama/alamat/kontak lembaga lengkap di tengah, dan nomor lembar dengan keterangan Untuk Arsip Wajib Zakat. Garis tabel serta warna aksen biru-hijau dipertahankan.
- Pratinjau A4 dengan margin cetak 20 mm pada empat sisi; pilihan sesuaikan layar/ukuran asli; catatan kaki 7 pt. Ekspor Word menggunakan pengaturan halaman A4 dan margin native, PDF memakai area cetak 20 mm.
- Rincian zakat dapat ditambah/dihapus per baris; jumlah tiap setoran, total, serta terbilang mengikuti transaksi. Format arsip satu baris lama tetap didukung. Semua baris diteruskan ke tabel PDF dan Word.
- QA: 22 unit test dan build lulus. Browser: dua baris Rp 200.000 dan Rp 300.000 menghasilkan total Rp 500.000 serta terbilang Lima ratus ribu rupiah; hapus baris memperbarui total. Ekspor PDF dan XML Word diverifikasi memuat kedua jenis zakat, total dan margin Word 20 mm.

## Penyesuaian ruang cetak bukti setor
- Font isi 10 pt dan tinggi baris tabel ditingkatkan. Ruang tanda tangan diperluas agar halaman A4 lebih terisi, dengan margin 20 mm pada empat sisi.
- Catatan kaki menggunakan 6,5 pt agar frasa pencucian uang tidak terpotong; pratinjau menjaga frasa tersebut tetap satu baris. Pengaturan ukuran dibawa ke PDF dan Word.
- QA: tabel dengan dua setoran diperiksa di browser; footer berada dalam satu halaman A4 dan dengan jarak cetak yang cukup.
