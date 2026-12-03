# Sprint 1 — Kontribusi Caesar: Presensi dan Riwayat Lokal

Ditulis 26 November 2026. Dokumen ini menjelaskan **pekerjaan Caesar pada Sprint 1**, bukan perilaku Firebase/GPS pada `main` terbaru.

Ini catatan kontribusi historis. Untuk memahami source aktif mulai dari [indeks dokumentasi](README.md), khususnya Arsitektur, Database, Integrasi, dan Kondisi proyek.

Untuk alur seluruh kelompok, baca [Sprint 1 umum](sprint-1.md). Kelanjutannya ada pada [Sprint 2 Caesar](sprint-2-caesar.md) dan [Sprint 3 Caesar](sprint-3-caesar.md).

## Daftar isi

- [1. Ringkasan yang perlu dipahami](#1-ringkasan-yang-perlu-dipahami)
- [2. Batas kontribusi](#2-batas-kontribusi)
- [3. Alur yang dilihat praktikan](#3-alur-yang-dilihat-praktikan)
- [4. Data apa yang dipakai?](#4-data-apa-yang-dipakai)
- [5. Cara kerja SRS-05 di dalam kode](#5-cara-kerja-srs-05-di-dalam-kode)
- [6. Mengapa modal dipakai?](#6-mengapa-modal-dipakai)
- [7. Cara kerja SRS-06: Riwayat milik sendiri](#7-cara-kerja-srs-06-riwayat-milik-sendiri)
- [8. Penerapan materi praktikum](#8-penerapan-materi-praktikum)
- [9. Batas hasil Sprint 1](#9-batas-hasil-sprint-1)
- [10. Bukti riwayat dan lokasi kode](#10-bukti-riwayat-dan-lokasi-kode)
- [11. Skenario pemeriksaan dan penjelasan singkat](#11-skenario-pemeriksaan-dan-penjelasan-singkat)

## 1. Ringkasan yang perlu dipahami

Caesar mengerjakan dua user story:

| SRS | Keinginan praktikan | Hasil yang dibuat |
| --- | --- | --- |
| SRS-05 | Mengisi presensi ketika sesi dibuka, mendapat konfirmasi berhasil, dan tidak tercatat dua kali. | Halaman Presensi, pemeriksaan status sesi, modal konfirmasi/hasil, waktu hadir, dan pemeriksaan duplikasi dalam state. |
| SRS-06 | Melihat catatan kehadiran sendiri. | Halaman Riwayat yang menyaring data berdasarkan identitas aktif, menampilkan total dan catatan terbaru, serta menangani daftar kosong. |

**Intinya:** yang dibuktikan saat itu adalah interaksi aplikasi. Menekan tombol mengubah data di memori aplikasi, bukan mengirim data ke database. Presensi ini belum memeriksa lokasi maupun QR.

## 2. Batas kontribusi

| Bagian | Hubungannya dengan pekerjaan Caesar |
| --- | --- |
| Pilih peran/identitas dan jadwal | Dikerjakan pada bagian identitas/jadwal kelompok. Caesar menggunakan `currentUser` yang dihasilkan alur tersebut. |
| Membuka/menutup sesi dan rekap asisten | Bagian Fadhil. Implementasi lokal asisten mempunyai context dan data dummy sendiri. |
| Presensi dan riwayat praktikan | Bagian utama Caesar. Keduanya memakai sumber state kehadiran praktikan yang sama. |
| Penyimpanan permanen, akun email/password, izin, AI | Belum menjadi kebutuhan Sprint 1. |
| GPS, laboratorium geografis, Maps, push, QR | Baru masuk pada Sprint 3. |

Susunan halaman berubah selama integrasi. Pada integrasi akhir Sprint 1, Presensi memakai `/presensi`, sedangkan Riwayat memakai `/explore`. Nama `explore` adalah nama route, bukan berarti halaman tersebut masih fitur eksplorasi template Expo.

## 3. Alur yang dilihat praktikan

```text
Pilih peran Praktikan dan identitas
                 |
                 v
AppContext menyimpan currentUser
                 |
                 v
Buka halaman Presensi (/presensi)
                 |
                 v
Baca sesi aktif dan statusnya
                 |
          Isi presensi sekarang
                 |
                 v
Modal konfirmasi
     |                       |
   Batal                  Konfirmasi
     |                       |
Tidak berubah                v
                    checkIn(sessionId)
                         |
              Validasi sesi dan duplikasi
                         |
                 Tambah record ke state
                         |
                 Modal berhasil
                         |
                     Lihat Riwayat
                         |
          Catatan milik identitas aktif tampil
```

1. Pengguna memilih praktikan dari pilihan identitas dummy. Tidak ada pemeriksaan password.
2. Halaman Presensi membaca nama pengguna dan sesi dummy. Pada versi integrasi ini, sesi berstatus `open` diprioritaskan sebagai sesi aktif.
3. Tombol **Isi presensi sekarang** membuka modal. Membuka modal saja belum menambahkan catatan.
4. Jika pengguna membatalkan, jumlah record tetap.
5. Jika pengguna mengonfirmasi, fungsi `checkIn` menjalankan pemeriksaan.
6. Hasil pemeriksaan menentukan apakah modal menampilkan berhasil, duplikasi, atau sesi tidak tersedia.
7. Setelah berhasil, tombol tidak lagi dapat dipakai untuk sesi dan identitas yang sama. Waktu kehadiran ditampilkan.
8. **Lihat Riwayat** berpindah halaman; tidak melakukan pencatatan kedua.

## 4. Data apa yang dipakai?

Sumber dummy berada pada [dummy-attendance.ts](../src/data/dummy-attendance.ts). Isi dan pemakainya berkembang pada sprint selanjutnya; gunakan riwayat Git untuk melihat bentuk Sprint 1.

### 4.1 Identitas

Data pengguna memiliki `id`, `name`, `identifier`, dan `role`. Contoh identitas dummy praktikan adalah `P001` dengan nama Caesar. ID tersebut **bukan UID Firebase Auth**.

`AppContext` menyimpan `currentUser`. Pemilihan identitas mengubah state tersebut. Komponen Presensi dan Riwayat kemudian membaca pengguna yang sama, sehingga catatan tidak lagi ditentukan oleh nama yang ditulis tetap di halaman.

### 4.2 Sesi

Sesi mempunyai ID, nama praktikum, kelas, tanggal, waktu, ruangan, nama asisten, dan status.

| Nilai status praktikan | Makna pada Sprint 1 |
| --- | --- |
| `upcoming` | Belum dibuka. |
| `open` | Dapat digunakan untuk presensi. |
| `closed` | Sudah ditutup/tidak dapat digunakan untuk presensi. |

Jangan menyamakan nilai tersebut secara langsung dengan `CLOSED`, `OPEN`, dan `ENDED` pada implementasi dummy asisten. Dua bagian ini awalnya mempunyai kontrak lokal yang berbeda; penyeragaman menjadi pekerjaan integrasi berikutnya.

### 4.3 Catatan presensi

| Field | Arti |
| --- | --- |
| `id` | Penanda catatan lokal, dibentuk dari pengguna dan sesi. |
| `sessionId` | Sesi yang dihadiri. |
| `practitionerId` | Identitas dummy praktikan yang hadir. |
| `checkedInAt` | Waktu perangkat dalam milidetik, dibuat dengan `Date.now()`. |

Data awal berasal dari `initialAttendance`. Karena seed bisa sudah memuat catatan, aplikasi tidak harus selalu mulai dengan Riwayat kosong.

## 5. Cara kerja SRS-05 di dalam kode

Implementasi historis `AttendanceProvider` menyediakan tiga hal:

| Nilai/fungsi | Peran |
| --- | --- |
| `records` | Daftar catatan yang menyebabkan UI dirender ulang ketika berubah. |
| `hasAttended(sessionId)` | Memeriksa apakah pengguna aktif sudah punya record pada sesi itu. |
| `checkIn(sessionId)` | Memvalidasi dan menambahkan kehadiran. |

Urutan `checkIn`:

1. Ambil ID pengguna aktif dari `currentUser`.
2. Jika belum ada pengguna, kembalikan `session-unavailable`.
3. Cari sesi berdasarkan ID, bukan mencocokkan nama mata kuliah.
4. Jika sesi tidak ditemukan atau bukan `open`, kembalikan `session-unavailable`.
5. Cari pasangan `sessionId` dan `practitionerId` yang sudah tercatat.
6. Jika ditemukan, kembalikan `already-recorded`.
7. Jika belum, tambahkan record baru dan waktu perangkat, lalu kembalikan `success`.

Fungsi tersebut menggunakan **state dan ref**. State memperbarui tampilan; ref menyimpan versi record terbaru secara langsung. Ref membantu menolak klik kedua yang sangat cepat sebelum render berikutnya selesai.

Perlindungan ini hanya berlaku dalam proses aplikasi tersebut. Ini belum transaksi server, belum melindungi dua HP berbeda, dan belum merupakan kontrol keamanan terhadap client yang dimodifikasi.

## 6. Mengapa modal dipakai?

Komponen [attendance-confirmation-modal.tsx](../src/components/attendance-confirmation-modal.tsx) memisahkan niat pengguna dari tindakan pencatatan.

| Fase modal | Makna |
| --- | --- |
| `closed` | Modal tidak tampil; ini **bukan** status sesi ditutup. |
| `confirm` | Pengguna diminta memastikan akan presensi. |
| `success` | Fungsi pencatatan berhasil. |
| `duplicate` | Pasangan praktikan–sesi sudah tercatat. |
| `unavailable` | Sesi atau identitas tidak dapat dipakai. |

Dengan pemisahan ini, membatalkan modal tidak mengubah data. Keberhasilan juga mempunyai umpan balik yang jelas, bukan hanya tombol yang tiba-tiba berubah warna.

## 7. Cara kerja SRS-06: Riwayat milik sendiri

Alur pengolahan data historis pada halaman Riwayat:

```text
records dari AttendanceContext
          |
          v
Filter practitionerId == currentUser.id
          |
          v
Cari informasi sesi melalui sessionId
          |
          v
Buang pasangan yang tidak mempunyai informasi sesi
          |
          v
Urutkan checkedInAt terbaru lebih dahulu
          |
          v
Tampilkan total, nama sesi, kelas, ruangan, tanggal, jam
```

Karena Presensi dan Riwayat membaca context yang sama, sesudah `setRecords` dijalankan, Riwayat memperoleh catatan baru tanpa harus menambahkan data ulang pada halaman tersebut.

Jika identitas diganti, filter menggunakan ID pengguna baru. Data pengguna lain bisa tetap ada di state bersama, tetapi tidak dimasukkan ke daftar yang sedang ditampilkan.

Jika hasil filter kosong, halaman menampilkan **Belum ada presensi** dan tombol menuju sesi. Itu kondisi data kosong yang sah, bukan pesan kesalahan koneksi.

## 8. Penerapan materi praktikum

| Materi | Pemakaian pada kontribusi Caesar |
| --- | --- |
| React fundamental | Komponen halaman, props modal, pemetaan array ke daftar, dan conditional rendering. |
| State | Menyimpan kehadiran dan fase modal. |
| Context | Berbagi data Presensi–Riwayat serta identitas aktif. |
| Ref | Menjaga pemeriksaan duplikasi memakai data terbaru saat klik berulang. |
| Flexbox | Menyusun kartu sesi, metadata, tombol, avatar, dan timeline. |
| StyleSheet | Mendefinisikan ukuran, warna, jarak, dan responsivitas. |
| Modal | Konfirmasi dan hasil pencatatan. |
| Expo Router | Berpindah Presensi, Riwayat, jadwal, dan detail. |

Area konten dibatasi lebarnya, mempunyai padding dan safe-area, serta menyediakan ruang untuk tab bawah. Tujuannya agar isi tidak tertutup navigasi pada layar HP.

## 9. Batas hasil Sprint 1

- Data berubah selama provider masih hidup. Reload atau memulai ulang aplikasi mengembalikan data ke seed awal; bukan mengambil presensi terakhir dari server.
- Berpindah tab tidak sama dengan memulai ulang aplikasi. State masih dapat bertahan ketika provider tidak dilepas.
- Asisten dan praktikan memakai dummy terpisah. Presensi praktikan tidak otomatis menambah rekap dummy asisten; ini mengikuti kelonggaran tugas Sprint 1.
- Waktu berasal dari perangkat sehingga belum dapat dipercaya sebagai waktu server.
- Memilih peran belum sama dengan autentikasi dan belum menjamin kewenangan secara aman.
- Tidak ada pengajuan izin, AI, Firestore, GPS, Maps, atau push pada alur ini.

## 10. Bukti riwayat dan lokasi kode

| Commit | Kontribusi yang dapat diperiksa |
| --- | --- |
| `c8821bf` | Tipe/data dummy dan state presensi lokal. |
| `5afb57a` | Alur presensi praktikan SRS-05. |
| `d37f729` | Riwayat kehadiran SRS-06. |
| `1b450d5` | Integrasi tab Presensi dan Riwayat. |
| `bb6c4eb` | Penggunaan `currentUser` dan pemindahan Presensi ke `/presensi`. |
| `e68d78b` | Penyesuaian navigasi dan penjaga peran. |

Contoh membaca kode lama **tanpa memindahkan branch atau mengubah file**:

```bash
git show ae27b3d:src/context/attendance-context.tsx
git show "ae27b3d:src/app/(tabs)/presensi.tsx"
git show "ae27b3d:src/app/(tabs)/explore.tsx"
```

`ae27b3d` adalah acuan integrasi Sprint 1 sebelum penambahan Firebase pada rangkaian commit berikutnya. File pada `main` sekarang sudah berubah; jangan menggunakan perilaku kode sekarang sebagai bukti bahwa Sprint 1 sudah memakai database.

## 11. Skenario pemeriksaan dan penjelasan singkat

| Skenario pada versi Sprint 1 | Hasil yang diharapkan |
| --- | --- |
| Buka konfirmasi lalu batalkan | Record tidak bertambah. |
| Presensi pada sesi `open` | Satu record baru dan modal berhasil. |
| Klik ulang pengguna–sesi yang sama | Tidak menambah record kedua. |
| Buka Riwayat setelah berhasil | Catatan muncul dari state yang sama. |
| Ganti identitas praktikan | Hanya catatan identitas baru yang tampil. |
| Sesi bukan `open` | Fungsi pencatatan menolak. |
| Restart aplikasi | Data kembali ke seed awal. |

Tabel ini adalah kriteria untuk versi historis, bukan laporan bahwa seluruh skenario sudah diuji ulang pada HP hari ini. Menjalankan `main` terbaru berarti menjalankan Sprint 3.

Kalimat yang dapat dipakai saat menjelaskan kontribusi:

> Pada Sprint 1, saya membuat alur presensi dan riwayat praktikan menggunakan data dummy. Pengguna mengonfirmasi presensi, fungsi memeriksa status sesi serta pasangan identitas–sesi, lalu menambahkan waktu hadir ke state. Riwayat membaca state yang sama dan menyaring catatan milik pengguna aktif. Data saat itu belum persisten dan belum disinkronkan ke perangkat lain. Integrasi Firebase menjadi kelanjutan Sprint 2.
