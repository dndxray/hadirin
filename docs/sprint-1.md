# Sprint 1 — Antarmuka dan Alur Praktikum

Dokumentasi umum kelompok, ditulis 26 November 2026 berdasarkan kebutuhan tugas dan riwayat implementasi Sprint 1. Acuan kode historis: integrasi `ae27b3d`, sebelum rangkaian fitur Firebase. **Ini bukan panduan perilaku `main` Sprint 3 saat ini.**

Untuk konteks source aktif gunakan [indeks dokumentasi](README.md). Bagian sprint dipertahankan sebagai sejarah kebutuhan dan perkembangan implementasi.

Urutan baca: **Sprint 1 ini** → [Sprint 2: Firebase](sprint-2.md) → [Sprint 3: lokasi, Maps, dan notifikasi](sprint-3.md). Rincian pekerjaan Caesar ada pada [Sprint 1 Caesar](sprint-1-caesar.md).

## Daftar isi

- [1. Tujuan dan hasil akhir](#1-tujuan-dan-hasil-akhir)
- [2. Gambaran perkembangan proyek](#2-gambaran-perkembangan-proyek)
- [3. User story dan pembagian pekerjaan](#3-user-story-dan-pembagian-pekerjaan)
- [4. Konsep teknis dengan bahasa sederhana](#4-konsep-teknis-dengan-bahasa-sederhana)
- [5. Halaman dan navigasi pada versi Sprint 1](#5-halaman-dan-navigasi-pada-versi-sprint-1)
- [6. Alur SRS-01 dan SRS-02: identitas, jadwal, detail](#6-alur-srs-01-dan-srs-02-identitas-jadwal-detail)
- [7. Alur SRS-03: asisten membuka dan menutup sesi](#7-alur-srs-03-asisten-membuka-dan-menutup-sesi)
- [8. Alur SRS-04: rekap asisten](#8-alur-srs-04-rekap-asisten)
- [9. Alur SRS-05 dan SRS-06: presensi serta riwayat praktikan](#9-alur-srs-05-dan-srs-06-presensi-serta-riwayat-praktikan)
- [10. Bentuk data dan perbedaan kontrak lokal](#10-bentuk-data-dan-perbedaan-kontrak-lokal)
- [11. Kondisi UI yang harus dijelaskan](#11-kondisi-ui-yang-harus-dijelaskan)
- [12. Cara menjelaskan alur saat presentasi](#12-cara-menjelaskan-alur-saat-presentasi)
- [13. Kriteria selesai dan keterbatasan](#13-kriteria-selesai-dan-keterbatasan)
- [14. Peta sumber untuk belajar](#14-peta-sumber-untuk-belajar)

## 1. Tujuan dan hasil akhir

Hadirin dibuat untuk membantu pencatatan kegiatan praktikum melalui dua sudut pandang:

- **Asisten:** melihat jadwal, membuka sesi, melihat rekap, dan menutup sesi.
- **Praktikan:** melihat jadwal/detail, mengisi presensi, dan membaca catatan kehadiran sendiri.

Pada sprint ini, yang dikerjakan adalah **antarmuka dan interaksi lokal**. Data identitas, jadwal, sesi, dan kehadiran berasal dari dummy. Tidak ada akun Firebase, koneksi database, atau pemeriksaan lokasi.

Instruksi utama menggambarkan alur yang konsisten antarpengguna. Namun, ada klarifikasi tugas bahwa tanpa database, data absensi praktikan–asisten tidak wajib selaras. Implementasi Sprint 1 memanfaatkan kelonggaran itu: kedua peran dapat menunjukkan alurnya dengan data lokal masing-masing, tetapi belum merupakan sistem kehadiran multipengguna.

## 2. Gambaran perkembangan proyek

| Tahap | Pertanyaan yang dijawab | Sumber data |
| --- | --- | --- |
| Sprint 1 | Apakah pengguna memahami halaman dan dapat menyelesaikan alurnya? | Array dummy dan state aplikasi. |
| Sprint 2 | Apakah akun dan perubahan data tersimpan serta terlihat pengguna lain? | Firebase Authentication dan Cloud Firestore. |
| Sprint 3 | Apakah presensi memenuhi lokasi dan perubahan kegiatan dapat diberitahukan? | Firestore, perangkat lokasi/kamera, Maps, dan layanan notifikasi. |

Sprint 1 menjadi fondasi navigasi dan tampilan. Tampilan yang mirip pada sprint berikutnya tidak berarti mekanisme penyimpanannya masih sama.

## 3. User story dan pembagian pekerjaan

| SRS | Pengguna | Fitur | Tanggung jawab awal |
| --- | --- | --- | --- |
| 01 | Semua | Memilih peran dan identitas untuk menentukan menu. | Dinda/bagian identitas dan jadwal. |
| 02 | Semua | Daftar jadwal dan detail sesi: praktikum, kelas, waktu, status. | Dinda/bagian identitas dan jadwal. |
| 03 | Asisten | Membuka/menutup sesi dengan konfirmasi. | Fadhil. |
| 04 | Asisten | Rekap praktikan hadir dan waktu kehadiran. | Fadhil. |
| 05 | Praktikan | Presensi saat sesi dibuka, umpan balik berhasil, anti-duplikasi. | Caesar. |
| 06 | Praktikan | Riwayat kehadiran sendiri. | Caesar. |

Identitas dan jadwal dipakai lintas bagian. Kepemilikan satu SRS tidak berarti semua file pendukung hanya disentuh satu anggota, terutama setelah proses penggabungan UI dan route.

## 4. Konsep teknis dengan bahasa sederhana

### 4.1 Komponen dan props

Halaman terdiri atas komponen kecil, misalnya kartu sesi, badge status, baris kehadiran, dan modal. **Props** adalah data atau fungsi yang diberikan induk kepada komponen tersebut: sebuah kartu menerima sesi, sedangkan modal menerima judul dan tindakan konfirmasi.

### 4.2 State

State adalah data yang diingat React selama aplikasi berjalan. Contohnya identitas terpilih, daftar kehadiran, isi pencarian, dan modal yang terbuka. Ketika state berubah, React memperbarui bagian UI yang bergantung padanya.

State di sini bukan database. Menutup seluruh proses aplikasi dapat membuang perubahan yang tidak disimpan di tempat lain.

### 4.3 Context dan reducer

Context membagikan state kepada banyak halaman tanpa harus meneruskannya melalui setiap komponen perantara. Reducer pada sisi asisten menerapkan perubahan berdasarkan aksi seperti membuka dan menutup sesi.

```text
Identitas dummy --> AppContext --> menu dan identitas aktif

Presensi dummy --> AttendanceContext --> Presensi
                         |
                         +-------------> Riwayat praktikan

Sesi/rekap dummy --> AsistenContext --> Jadwal/detail asisten
```

Diagram sengaja memisahkan dua sumber dummy. Pada Sprint 1, `AttendanceContext` tidak menjadi penyimpanan kehadiran bersama untuk HP asisten dan HP praktikan.

### 4.4 Navigasi, StyleSheet, dan Flexbox

Expo Router menghubungkan halaman berdasarkan route file. Perpindahan halaman tidak sama dengan menulis data. Menekan **Lihat Riwayat** hanya mengganti layar; catatannya sudah dibuat oleh tindakan presensi.

`StyleSheet` menyimpan aturan tampilan. Flexbox mengatur susunan baris/kolom, pembagian ruang, dan posisi isi. Safe-area dan padding bawah membantu mencegah konten tertutup status bar atau tab navigasi pada HP.

## 5. Halaman dan navigasi pada versi Sprint 1

| Halaman/route historis | Fungsi |
| --- | --- |
| `/pilih-identitas` | Memilih praktikan/asisten dan identitas dummy. |
| `/jadwal` | Daftar jadwal praktikum pada navigasi saat itu. |
| `/detail-sesi` | Informasi sesi dari daftar jadwal. |
| `/presensi` | Alur pengisian kehadiran praktikan. |
| `/explore` | Riwayat kehadiran praktikan; label UI-nya Riwayat. |
| `/profil` | Informasi identitas aktif dan keluar dari pilihan identitas. |
| Grup `(asisten)` | Jadwal serta kontrol/detail sesi khusus asisten. |

```text
Mulai
  |
Pilih peran dan identitas
  |
  +-- Praktikan --> Jadwal/detail --> Presensi --> Riwayat
  |                    |                            |
  |                    +------------ Profil --------+
  |
  +-- Asisten ----> Jadwal --> Detail sesi
                                  |
                             Buka/tutup sesi
                                  |
                             Rekap kehadiran
```

Pada `main` terbaru, login Firebase menggantikan pemilihan identitas, `/home` menjadi beranda, dan Maps serta halaman lain sudah ditambahkan. Nama route historis di atas tidak dijanjikan masih tersedia saat menjalankan kode terbaru.

## 6. Alur SRS-01 dan SRS-02: identitas, jadwal, detail

1. Pengguna memilih peran.
2. Aplikasi menampilkan pilihan identitas sesuai peran tersebut.
3. Pilihan disimpan sebagai `currentUser` dalam `AppContext`.
4. Navigasi menampilkan menu yang relevan dengan peran aktif.
5. Pengguna membaca daftar sesi yang berisi nama praktikum, kelas, tanggal, waktu, ruangan, dan badge status.
6. Menekan kartu membuka detail untuk ID sesi yang dipilih.

**Mengapa menggunakan ID sesi?** Dua praktikum dapat mempunyai nama yang sama pada pertemuan berbeda. ID membedakan pertemuan tersebut agar pengguna tidak membaca atau mengubah sesi yang salah.

Pemilihan identitas belum membuktikan pemilik akun. Siapa pun yang dapat memakai aplikasi dummy dapat memilih identitas yang tersedia. Autentikasi aman belum menjadi hasil sprint ini.

## 7. Alur SRS-03: asisten membuka dan menutup sesi

```text
Belum dibuka (CLOSED)
          |
    Tekan Buka Sesi
          |
    Modal konfirmasi -- Batal --> status tetap
          |
       Setujui
          v
Berlangsung (OPEN)
          |
    Tekan Tutup Sesi
          |
    Modal konfirmasi -- Batal --> status tetap
          |
       Setujui
          v
Selesai (ENDED)
```

Reducer asisten membatasi perubahan: `CLOSED → OPEN` dan `OPEN → ENDED`. Aksi yang tidak cocok dengan status saat itu diabaikan. Pada implementasi historis ini, `ENDED` tidak dibuka kembali melalui alur tombol yang sama.

Daftar jadwal dan detail asisten membaca context yang sama, sehingga status baru terlihat pada kartu setelah kembali ke daftar. Ini **sinkronisasi state antarlayar dalam satu aplikasi**, bukan sinkronisasi antar-HP.

## 8. Alur SRS-04: rekap asisten

1. Detail sesi mengambil catatan dummy yang `sessionId`-nya sesuai.
2. Catatan diurutkan dari waktu hadir paling awal.
3. Baris menampilkan nama, NIM, waktu, dan label dari data contoh.
4. Form pencarian menyaring berdasarkan nama atau NIM, tanpa membedakan huruf besar/kecil.
5. Jumlah seluruh praktikan hadir tetap dibedakan dari jumlah hasil pencarian.
6. Daftar kosong mendapat pesan sesuai sesi: belum dibuka, masih menunggu presensi, atau selesai tanpa catatan.

Jika seed mempunyai label terlambat, itu label data contoh, bukan bukti bahwa sistem sudah menghitung toleransi keterlambatan otomatis.

## 9. Alur SRS-05 dan SRS-06: presensi serta riwayat praktikan

```text
Praktikan memilih presensi
          |
    Konfirmasi pengguna
          |
    Periksa identitas aktif
          |
    Periksa sesi masih open
          |
    Periksa belum ada pasangan praktikan + sesi
          |
    Tambah waktu perangkat ke state
          |
    Modal berhasil --> Riwayat tersaring milik sendiri
```

Presensi menghasilkan satu record dengan `sessionId`, `practitionerId`, dan `checkedInAt`. Riwayat mengambil record dari context yang sama, menyaring pengguna aktif, menggabungkannya dengan informasi sesi, lalu mengurutkan dari yang terbaru.

Duplikasi dicegah di fungsi pencatatan, tidak hanya dengan menonaktifkan tombol. Ref menyimpan record terbaru untuk membantu menghadapi penekanan cepat sebelum pembaruan render.

Penjelasan lengkap kode bagian ini tersedia pada [Sprint 1 Caesar](sprint-1-caesar.md).

## 10. Bentuk data dan perbedaan kontrak lokal

| Data | Field penting | Tempat penyimpanan Sprint 1 |
| --- | --- | --- |
| Pengguna | ID, nama, identifier, role. | Array dummy; identitas aktif di state. |
| Sesi praktikan | ID, nama praktikum, kelas, tanggal, waktu, ruangan, asisten, status. | Array `practiceSessions`. |
| Kehadiran praktikan | ID, ID sesi, ID praktikan, waktu perangkat. | State `AttendanceContext`. |
| Sesi asisten | ID, mata kuliah, kelas, jadwal, ID asisten, status. | State reducer `AsistenContext`. |
| Rekap asisten | Sesi, praktikan, nama/NIM, jam, label hadir/terlambat. | Seed kehadiran asisten. |

Status praktikan memakai `upcoming/open/closed`; versi asisten awal memakai `CLOSED/OPEN/ENDED`. **`CLOSED` pada versi asisten berarti belum dibuka**, bukan sama dengan `closed` praktikan yang berarti selesai/tidak tersedia. Perbedaan penamaan ini penting saat membaca riwayat kode dan menjadi salah satu alasan kontrak data perlu dirapikan pada integrasi Firebase.

## 11. Kondisi UI yang harus dijelaskan

| Kondisi | Respons yang dibutuhkan |
| --- | --- |
| Identitas belum dipilih | Arahkan ke pemilihan identitas. |
| Jadwal tidak tersedia | Empty state, bukan layar putih. |
| Sesi belum dibuka | Informasi status jelas; pencatatan tidak dianggap berhasil. |
| Modal dibatalkan | Tidak mengubah status atau record. |
| Presensi sudah ada | Informasi sudah tercatat dan tidak menambah duplikasi. |
| Riwayat pengguna kosong | Pesan belum ada presensi dan arah kembali ke sesi. |
| Pencarian rekap tanpa hasil | Pesan pencarian kosong; data asli tidak dihapus. |
| ID sesi tidak ditemukan | Informasi sesi tidak tersedia dan navigasi kembali. |

Karena belum ada permintaan jaringan, loading/error pada Sprint 1 terutama berkaitan dengan state dan validitas pilihan, bukan kegagalan Firestore atau API.

## 12. Cara menjelaskan alur saat presentasi

| Langkah | Yang ditunjukkan | Penjelasan mekanisme |
| --- | --- | --- |
| 1 | Pilih peran/identitas. | `currentUser` menentukan sudut pandang dan menu. |
| 2 | Daftar dan detail jadwal. | Informasi dibaca dari dummy berdasarkan ID sesi. |
| 3 | Asisten membuka sesi dan mengonfirmasi. | Reducer mengubah status lokal; kartu ikut merespons. |
| 4 | Praktikan melakukan presensi. | Pemeriksaan status dan duplikasi menambahkan record ke state praktikan. |
| 5 | Praktikan melihat Riwayat. | Filter berdasarkan identitas aktif, bukan menampilkan seluruh pengguna. |
| 6 | Asisten memperlihatkan rekap dan menutup sesi. | Rekap memakai dummy asisten; modal mengubah state sesi ke selesai. |

Jelaskan terus terang bahwa langkah asisten dan praktikan pada Sprint 1 belum berbagi backend. Jangan menyebut record baru praktikan otomatis tiba pada HP asisten jika implementasinya belum melakukan itu.

Tidak perlu berpindah ke commit lama hanya untuk membaca dokumen ini. Jika benar-benar ingin menjalankan versi historis, lakukan sebagai pekerjaan terpisah dengan dependensi dan build yang sesuai; `main` saat ini sudah membawa perubahan Sprint 2–3.

## 13. Kriteria selesai dan keterbatasan

Target Sprint 1 adalah jadwal/detail dapat dibaca, buka/tutup memakai konfirmasi, presensi lokal tidak dobel, riwayat tersaring, serta layout dan navigasi dapat dipakai pada HP.

Yang **belum** dijanjikan:

- Akun email/password dan verifikasi identitas.
- Penyimpanan kehadiran setelah restart.
- Konsistensi antarperangkat atau server transaksi.
- Security Rules dan kewenangan server.
- Pengajuan/keputusan izin dan AI.
- Pemeriksaan lokasi, Maps, QR, dan push notification.

Fondasi tersebut dilanjutkan pada [Sprint 2](sprint-2.md), ketika identitas dan record tidak lagi bergantung pada pilihan dummy lokal.

## 14. Peta sumber untuk belajar

| Sumber | Cara membaca |
| --- | --- |
| `ae27b3d:src/context/app-context.tsx` | Pemilihan identitas dummy dan `currentUser`. |
| `ae27b3d:src/context/attendance-context.tsx` | State dan anti-duplikasi presensi lokal. |
| `ae27b3d:src/data/dummy-attendance.ts` | Seed identitas, sesi, dan kehadiran praktikan. |
| `ae27b3d:features/asisten/AsistenContext.tsx` | Reducer buka/tutup dan rekap dummy asisten. |
| `ae27b3d:src/app/(tabs)/presensi.tsx` | Interaksi presensi dan modal. |
| `ae27b3d:src/app/(tabs)/explore.tsx` | Pengolahan dan tampilan riwayat. |
| [Arsitektur aktif](arsitektur.md) | Menunjukkan struktur yang sekarang; prompt penugasan asisten lama telah digabungkan ke penjelasan sprint ini dan tidak lagi dipakai sebagai aturan kerja. |

Gunakan `git show` untuk membaca sumber historis tanpa mengubah branch. Dokumen ini tidak membuat klaim bahwa pengujian UI versi lama sudah dijalankan ulang pada tanggal penulisan.
