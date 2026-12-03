# Sprint 2 — Data Dinamis dengan Firebase

Dokumentasi umum kelompok, ditulis 26 November 2026. Dokumen ini menjelaskan kebutuhan Sprint 2, mekanisme implementasinya, dan batas yang masih perlu diperhatikan. Acuan integrasi akhir Sprint 2 adalah `3498c72`; jalur file dirujuk terhadap `main` terbaru `1bd53d7` dan mungkin sudah mengandung tambahan Sprint 3.

Urutan baca: [Sprint 1](sprint-1.md) → **Sprint 2 ini** → [Sprint 3](sprint-3.md). Rincian kontribusi praktikan ada pada [Sprint 2 Caesar](sprint-2-caesar.md). Skema/NIM terkini ada pada [Database Firestore](database-firestore.md); setup dan otorisasi pada [Firebase](firebase-dan-setup.md). Mulai dari [indeks](README.md) untuk konteks source aktif.

## Daftar isi

- [1. Masalah yang diselesaikan](#1-masalah-yang-diselesaikan)
- [2. Arsitektur keseluruhan](#2-arsitektur-keseluruhan)
- [3. Pemetaan seluruh SRS sampai Sprint 2](#3-pemetaan-seluruh-srs-sampai-sprint-2)
- [4. Akun, profil, UID, NIM, dan peran](#4-akun-profil-uid-nim-dan-peran)
- [5. Struktur data dan hubungannya](#5-struktur-data-dan-hubungannya)
- [6. Alur asisten membuat kelas dan menambahkan peserta](#6-alur-asisten-membuat-kelas-dan-menambahkan-peserta)
- [7. Alur asisten membuat dan mengelola sesi](#7-alur-asisten-membuat-dan-mengelola-sesi)
- [8. Alur utama pertama: presensi terintegrasi](#8-alur-utama-pertama-presensi-terintegrasi)
- [9. Real-time, rekap, dan Riwayat](#9-real-time-rekap-dan-riwayat)
- [10. Alur utama kedua: pengajuan dan keputusan izin](#10-alur-utama-kedua-pengajuan-dan-keputusan-izin)
- [11. Status keputusan dan status AI tidak boleh dicampur](#11-status-keputusan-dan-status-ai-tidak-boleh-dicampur)
- [12. Keamanan: validasi UI, transaksi, dan Rules](#12-keamanan-validasi-ui-transaksi-dan-rules)
- [13. Loading, kosong, cache, dan error](#13-loading-kosong-cache-dan-error)
- [14. Cara menjalankan dan memeriksa alur](#14-cara-menjalankan-dan-memeriksa-alur)
- [15. Pertanyaan yang sering muncul](#15-pertanyaan-yang-sering-muncul)
- [16. Peta kode dan referensi](#16-peta-kode-dan-referensi)

## 1. Masalah yang diselesaikan

Pada Sprint 1, perubahan hanya berada di state aplikasi. HP asisten dan HP praktikan dapat mempunyai data berbeda; restart juga mengembalikan data ke dummy awal.

Sprint 2 memindahkan sumber data utama ke Firebase:

| Komponen | Tanggung jawab | Bukan tanggung jawabnya |
| --- | --- | --- |
| Firebase Authentication | Membuat akun, memeriksa email/password, menyediakan UID dan sesi login. | Menyimpan jadwal atau kehadiran. |
| Cloud Firestore | Menyimpan profil, kelas, peserta, sesi, presensi, dan izin. | Memeriksa password pengguna. |
| Firebase Security Rules | Membatasi pembacaan dan penulisan dari client berdasarkan identitas dan data. | Menggantikan seluruh validasi UX dan pengelolaan peran admin. |
| React state/context | Menyimpan hasil pembacaan sementara agar halaman dapat dirender. | Menjadi penyimpanan utama lintas perangkat. |
| Pengolah AI | Memberikan informasi klasifikasi alasan izin. | Memutuskan menerima atau menolak izin. |

Authentication dan Firestore saling berkaitan melalui UID. Seseorang bisa mempunyai akun Auth tetapi profil Firestore gagal dibuat; keduanya bukan satu dokumen yang sama.

## 2. Arsitektur keseluruhan

```text
HP praktikan                         HP asisten
     |                                    |
Login Firebase Auth                Login Firebase Auth
     |                                    |
     +------------ UID akun --------------+
                      |
              users/{UID}: profil
                      |
             Kewenangan melalui Rules
                      |
      +---------------+----------------+
      |               |                |
   classes         sessions     permissionRequests
      |               |                |
      +-- peserta --> |                +-- AI pendukung
                      |                +-- keputusan asisten
                      |
                  attendance
                      |
              Listener Firestore
                      |
        State/context pada masing-masing HP
                      |
             UI diperbarui tanpa restart
```

HP tidak saling mengirim record secara langsung. Keduanya membaca/menulis project Firestore yang sama. Berbeda project Firebase berarti berbeda database meskipun nama aplikasinya sama.

## 3. Pemetaan seluruh SRS sampai Sprint 2

| SRS | Penanggung jawab awal | Fungsi dalam aplikasi |
| --- | --- | --- |
| 01 | Dinda | Sudut pandang praktikan/asisten; pemilihan identitas dummy berkembang menjadi peran akun login. |
| 02 | Dinda | Jadwal dan detail sesi dari data dinamis. |
| 03 | Fadhil | Konfirmasi buka/tutup sesi yang menyimpan status ke Firestore. |
| 04 | Fadhil | Rekap kehadiran sesi secara real-time. |
| 05 | Caesar | Presensi berdasarkan akun dan sesi, sukses setelah commit, tanpa duplikasi. |
| 06 | Caesar | Riwayat presensi akun sendiri. |
| 07 | Dinda | Registrasi/login Firebase Authentication dan profil Firestore. |
| 08 | Dinda | Navigasi menurut peran, kondisi belum login, dan loading autentikasi. |
| 09 | Dinda | Profil nama/email/peran dan logout. |
| 10 | Dinda | CRUD kelas dan daftar peserta. |
| 11 | Dinda | Rules akun dan kelas. |
| 12 | Dinda | Loading, daftar kosong, serta error pada Beranda, Profil, dan kelas. |
| 13 | Fadhil | CRUD sesi dan jadwal. |
| 14 | Fadhil | Pemrosesan klasifikasi alasan, status gagal, dan timeout. Implementasi yang tersedia adalah classifier lokal, bukan API pengajar. |
| 15 | Fadhil | Rules mutasi sesi untuk asisten. |
| 16 | Fadhil | Daftar izin real-time dan keputusan menerima/menolak oleh asisten. |
| 17 | Fadhil | Feedback pada kontrol sesi, rekap, kelola sesi, dan pemeriksaan izin. |
| 18 | Caesar | Pengajuan izin dengan alasan tervalidasi dan status `pending`. |
| 19 | Caesar | Memantau keputusan dan hasil/status kegagalan AI secara real-time. |
| 20 | Caesar | Rules untuk presensi/izin milik sendiri dan larangan mengubah keputusan asisten. |
| 21 | Caesar | Loading, empty, error, cache, serta status pengiriman pada alur praktikan. |

Tabel tersebut adalah peta tanggung jawab dan lokasi fungsi, **bukan tanda semua kriteria telah lulus pengujian produksi**. Ketidaksesuaian AI dan keamanan dijelaskan tersendiri di bawah.

## 4. Akun, profil, UID, NIM, dan peran

### 4.1 Perbedaan identitas

| Istilah | Contoh penggunaan | Fungsi |
| --- | --- | --- |
| Email/password | Form Daftar/Login. | Kredensial untuk Firebase Authentication. Password tidak disimpan pada dokumen profil. |
| UID | ID dokumen `users/{uid}`. | Kunci identitas dan kepemilikan data. |
| NIM | Isian registrasi/Profil dan pencarian peserta. | Nomor mahasiswa yang digunakan asisten untuk menemukan akun. |
| `role` / `roles` | Data profil. | Menyatakan peran yang dimiliki akun; `roles` mendukung lebih dari satu peran. |
| Peran aktif | Pilihan peran saat login. | Menentukan tampilan/menu yang digunakan saat itu. |
| `approvalStatus` | `pending` atau `approved`. | Menunjukkan proses persetujuan akun asisten pada implementasi kelompok. |

**NIM bukan UID.** Menambahkan string NIM langsung ke `participantIds` tidak mendaftarkan akun dengan benar, karena query sesi dan Rules membandingkannya dengan UID Auth.

### 4.2 Registrasi

Alur pada [auth-context.tsx](../src/context/auth-context.tsx):

1. Form menerima nama, email, password, peran, dan NIM untuk praktikan.
2. Input divalidasi. Pada `main` sekarang, NIM baru harus 14 angka.
3. `createUserWithEmailAndPassword` membuat akun Auth.
4. UID yang dihasilkan menjadi ID profil `users/{uid}`.
5. Profil menyimpan nama, email, `role`, `roles`, NIM jika diperlukan, `approvalStatus`, dan waktu pembuatan.
6. Praktikan diarahkan ke Home. Pendaftaran peran asisten menghasilkan status `pending` dan halaman menunggu peninjauan.
7. Jika penulisan profil gagal, kode mencoba menghapus akun Auth yang baru dibuat agar tidak meninggalkan akun tanpa profil. Ini upaya kompensasi, bukan transaksi atomik lintas Auth–Firestore.

Untuk email yang sudah ada, kode memiliki alur menambahkan peran setelah login dengan password akun tersebut. Alur ini tetap harus sesuai Rules; memilih peran tambahan pada UI tidak boleh dianggap cukup untuk memberikan kewenangan server.

### 4.3 Login dan pemulihan sesi

```text
Email + password + pilihan peran
                 |
       Firebase Auth memeriksa akun
                 |
        Ambil profil users/{UID}
                 |
       Apakah peran dimiliki akun?
          |                  |
        Tidak                Ya
          |                  |
     Tolak login        Simpan peran aktif
                             |
                     Pending atau Home
```

`onAuthStateChanged` memantau login/keluar. Pada native, Firebase Auth dikonfigurasi memakai AsyncStorage untuk mempertahankan sesi login. Peran aktif juga diingat pada perangkat.

Persistensi login tidak berarti seluruh query Firestore otomatis tersedia saat offline. Aplikasi tetap harus menangani pembacaan awal, cache, dan kegagalan jaringan. Profil pada AuthContext diambil melalui `getDoc`; dokumen profil tidak dipantau dengan listener real-time yang sama seperti presensi. Perubahan role/persetujuan dari pengelola dapat memerlukan pembacaan ulang/login ulang.

### 4.4 Logout

Pada Sprint 2, logout menggunakan Firebase `signOut`. Pada `main` Sprint 3, prosesnya ditambah pelepasan token push terlebih dahulu. Karena itu perilaku logout terbaru dijelaskan lagi pada [Sprint 3](sprint-3.md).

## 5. Struktur data dan hubungannya

### 5.1 Koleksi utama

| Koleksi | Isi penting | Hubungan |
| --- | --- | --- |
| `users` | Nama, email, peran, NIM, status persetujuan, waktu pembuatan. | ID dokumen sama dengan UID Auth. |
| `classes` | `name`, `course`, `room`, `participants`, pembuat/waktu pembuatan. | `participants` berisi pasangan NIM dan nama; bukan akun Auth baru. |
| `sessions` | `classId`, nama praktikum/kelas, ruangan, tanggal/jam, status, asisten, `participantIds`. | Satu kelas dapat mempunyai banyak sesi; peserta sesi adalah UID. |
| `attendance` | `sessionId`, `practitionerId`, `checkedInAt`, ringkasan `session`. | Satu record untuk satu pasangan sesi–praktikan. |
| `permissionRequests` | Sesi, pemilik, alasan, status keputusan, waktu, ringkasan sesi, objek `ai`. | Menggunakan pasangan sesi–praktikan yang sama; keputusan ditambahkan asisten. |

Data master mata kuliah pada kode kelompok belum sepenuhnya seragam: `src/lib/courses.ts` memakai `courses`, sedangkan pilihan mata kuliah pada pengelolaan kelas membaca `matkul` dan `users.matkul_diampu`. Kedua nama diizinkan file Rules. Karena itu pilihan mata kuliah yang kosong belum tentu disebabkan koleksi `classes` kosong.

### 5.2 Relasi yang paling penting

```text
users/{UID} -- nim --> classes.participants[{nim, name}]
     |                               |
     |                        pencocokan NIM unik
     |                               |
     +----------------------> sessions.participantIds[UID]
                                      |
                          sessions/{sessionId}
                                      |
                +---------------------+---------------------+
                |                                           |
 attendance/{sessionId_UID}              permissionRequests/{sessionId_UID}
```

Firebase tidak otomatis membuat relasi hanya karena teks nama kelas/mata kuliah sama. Aplikasi memakai ID dan proses pemetaan untuk menghubungkannya.

## 6. Alur asisten membuat kelas dan menambahkan peserta

1. Asisten membuka tab **Kelas**.
2. Form menerima nama/label kelas, mata kuliah, dan ruangan.
3. Data kelas ditulis ke `classes`; listener menampilkan daftar terbaru.
4. Asisten membuka peserta kelas dan menambah/mengubah/menghapus NIM serta nama.
5. Aplikasi menyimpan daftar `participants` kelas.
6. `syncClassSessions(classId)` mencari sesi kelas dan mencocokkan NIM dengan akun praktikan.
7. Hasil yang cocok tepat satu akun diubah menjadi UID pada `sessions.participantIds`.
8. Listener praktikan kemudian dapat menerima sesi yang sudah memuat UID-nya.

Ada pula pencarian akun berdasarkan NIM pada detail sesi melalui [enrollment-service.ts](../src/services/enrollment-service.ts) dan komponen `SessionEnrollment`. Kode memeriksa identitas hasil pencarian sebelum memasukkan UID ke sesi.

**Kasus penting:** peserta kelas dapat tersimpan sebagai NIM/nama walau akun belum ada. Ini belum membuatnya menjadi peserta sesi. NIM yang cocok ke beberapa akun juga tidak dipilih secara acak; pengelola harus memperbaiki datanya.

Sinkronisasi kelas juga mempertahankan UID yang sudah mempunyai presensi/izin pada sesi agar riwayat tidak langsung kehilangan akses. Karena itu menghapus peserta kelas tidak selalu menghapus setiap UID dari sesi historis.

## 7. Alur asisten membuat dan mengelola sesi

Sesi adalah **satu pertemuan**, sedangkan kelas adalah kelompok pesertanya. Kelas Pembelajaran Mesin B dapat mempunyai sesi pada beberapa tanggal berbeda.

Form sesi menyiapkan nama praktikum, kelas, tanggal, jam mulai/selesai, ruangan, dan informasi asisten. `createSession` membuat dokumen baru dengan status awal `upcoming`, referensi kelas jika dipilih, dan peserta yang dapat dipetakan dari kelas.

| Operasi CRUD | Tindakan UI | Operasi data |
| --- | --- | --- |
| Create | Tambah kelas/sesi. | `addDoc`. |
| Read | Lihat daftar/detail. | `getDoc`, query, atau `onSnapshot`. |
| Update | Ubah jadwal, peserta, atau status. | `updateDoc` atau transaksi. |
| Delete | Hapus setelah konfirmasi. | `deleteDoc`. |

Menghapus sesi tidak otomatis menghapus seluruh presensi/izin yang menunjuknya, karena Firestore tidak menjalankan cascade delete hanya berdasarkan field ID. Ringkasan sesi pada catatan kehadiran membantu Riwayat tetap terbaca.

## 8. Alur utama pertama: presensi terintegrasi

```text
ASISTEN                 FIRESTORE                    PRAKTIKAN
   |                        |                            |
Buka sesi ----------------> status = open                 |
   |                        | -- listener sesi --------->|
   |                        |                       Baca detail
   |                        |                       Isi presensi
   |                        |                       Konfirmasi
   |                        |<-- transaksi presensi -----|
   |                        |                            |
   |                   Rules memeriksa                   |
   |                        |                            |
   |<-- listener rekap -----|-- listener riwayat -------->|
   |                        |                       Umpan balik sukses
Tutup sesi ---------------> status = closed               |
   |                        |-- perubahan status -------->|
```

Pada Sprint 2, presensi belum mempunyai syarat lokasi. Detail praktikan menyediakan akses pengisian presensi dan pengajuan izin. Pada `main` Sprint 3, tombol presensi sudah mengarah ke halaman khusus dan lokasi menjadi syarat tambahan.

### 8.1 Apa yang terjadi ketika konfirmasi ditekan?

Fungsi `recordParticipation` membentuk ID `${sessionId}_${uid}`, lalu menjalankan transaksi yang membaca:

1. Dokumen sesi.
2. Dokumen presensi dengan ID pasangan tersebut.
3. Dokumen izin dengan ID pasangan tersebut.

Jika sesi tidak ada, akun bukan peserta, presensi sudah ada, izin sudah ada, atau sesi tidak dapat digunakan, fungsi melempar error. Jika sah, record dibuat dengan waktu `serverTimestamp()` dan ringkasan informasi sesi.

**Mengapa membaca dua koleksi?** Aplikasi tidak mengizinkan satu praktikan mempunyai presensi sekaligus pengajuan izin pada sesi yang sama. Dalam alur sekarang, izin yang ditolak pun masih merupakan dokumen izin dan tetap memblokir presensi; tidak ada mekanisme penarikan/pengajuan ulang otomatis.

### 8.2 Mengapa tidak dobel?

- ID deterministik membuat dua perangkat menuju dokumen pasangan yang sama.
- Transaksi membaca keadaan terbaru sebelum menulis dan menangani konflik data.
- Rules melarang overwrite/update record kehadiran yang sudah dibuat.
- Tombol sibuk/disabled membantu UX, tetapi bukan satu-satunya perlindungan.

Callback transaksi tidak digunakan untuk menampilkan modal sukses. Modal baru berhasil setelah Promise transaksi selesai. Transaksi juga memerlukan koneksi; ini bukan fitur presensi offline yang akan dianggap sah lebih dahulu lalu diunggah belakangan.

## 9. Real-time, rekap, dan Riwayat

Listener `onSnapshot` menerima snapshot awal dan pembaruan ketika hasil query berubah. Context menyimpan hasilnya, kemudian komponen melakukan render ulang. Aplikasi melepas listener saat tidak lagi diperlukan atau akun berganti. Mekanisme SDK tersebut dijelaskan pada [dokumentasi listener Firestore](https://firebase.google.com/docs/firestore/query-data/listen).

| Tampilan | Query utama |
| --- | --- |
| Sesi praktikan | `sessions` dengan `participantIds array-contains UID`. |
| Presensi sendiri | `attendance` dengan `practitionerId == UID`. |
| Izin sendiri | `permissionRequests` dengan `practitionerId == UID`. |
| Rekap asisten | `attendance` dengan `sessionId == sesi terpilih`. |
| Daftar pemeriksaan izin | `permissionRequests`, diurutkan menurut waktu pengajuan. |

Rekap asisten menyelesaikan UID ke nama/NIM melalui profil dan mengurutkan waktu hadir. Riwayat praktikan menggunakan ringkasan sesi yang disimpan pada record, sehingga tidak selalu bergantung pada dokumen sesi yang masih aktif.

Pada UI terbaru terdapat ringkasan total/persentase, kelompok bulan, filter mata kuliah, dan riwayat izin. Persentase adalah ringkasan aplikasi berdasarkan sesi yang dihitung beserta record, bukan bukti aturan penilaian akademik atau nilai akhir praktikum.

**Real-time tidak sama dengan selalu berhasil:** query tetap dapat gagal karena izin, jaringan, atau konfigurasi. Metadata cache juga perlu dibedakan dari data yang sudah dikonfirmasi server.

## 10. Alur utama kedua: pengajuan dan keputusan izin

```text
Praktikan membuka detail sesi
                |
           Ajukan Izin
                |
Pilih/periksa sesi + isi alasan 10–1.000 karakter
                |
Simpan permissionRequests: status pending, ai.status pending
                |
     +----------+-------------------------+
     |                                    |
Praktikan memantau                 Asisten menerima listener
Riwayat izin                              |
                                  Pengolah AI lokal
                                          |
                              ai.status success / failed
                                          |
                            Asisten membaca alasan dan hasil
                                          |
                         Konfirmasi Setujui atau Tolak + catatan
                                          |
                   Simpan status, decidedBy, decidedAt, decisionNote
                                          |
                       Listener Riwayat praktikan diperbarui
```

Izin berada di luar tab praktikan: aksesnya melalui sesi, sedangkan tab **Izin** milik asisten adalah daftar pemeriksaan. Kedua halaman tersebut berbeda.

Form praktikan menerima `sessionId` jika diteruskan oleh pemanggil, serta dapat membatasi pilihan menurut mata kuliah/kelas. Jika konteks hanya berupa kelas atau tidak mempunyai sesi terpilih yang sah, pengguna masih perlu memilih pertemuan. Ini diperlukan agar alasan terikat pada satu sesi tertentu, bukan izin umum untuk seluruh mata kuliah.

Pilihan sesi mengecualikan sesi selesai, sudah dihadiri, atau sudah mempunyai izin. Alasan di-trim, minimal 10 dan maksimal 1.000 karakter. Selama data belum siap, hanya cache, pengiriman sibuk, atau tidak ada sesi yang memenuhi syarat, input/tindakan dapat dinonaktifkan.

## 11. Status keputusan dan status AI tidak boleh dicampur

| Field | Nilai | Artinya |
| --- | --- | --- |
| `status` | `pending` | Menunggu keputusan manusia. |
| `status` | `approved` | Asisten menerima pengajuan. |
| `status` | `rejected` | Asisten menolak pengajuan. |
| `ai.status` | `pending` | Hasil klasifikasi belum tersimpan. |
| `ai.status` | `success` | Klasifikasi tersedia pada `ai.category`. |
| `ai.status` | `failed` | Proses tidak menghasilkan klasifikasi yang dapat dipakai; keterangan pada `ai.error`. |

Contoh yang sah: `status: pending` dan `ai.status: failed`. Artinya izin tetap tersimpan dan menunggu pemeriksaan, bukan otomatis ditolak.

**Kondisi implementasi sebenarnya:** [classifier.ts](../src/services/ai/classifier.ts) memanggil model lokal `model-edom.json` melalui kode sentimen, bukan API HTTP model pengajar. Labelnya `positif`, `netral`, dan `negatif`. Pada `main` terbaru ditambahkan prioritas kata kunci domain alasan izin.

`processPendingPermissionAi` dijalankan pada client asisten yang sedang aktif dan menyimpan hasil kembali ke Firestore. Ini bukan worker backend yang pasti hidup saat semua asisten menutup aplikasi. Timeout yang disediakan wrapper juga tidak membuktikan layanan API pengajar telah terintegrasi.

Maka kebutuhan tugas untuk **mengirim alasan ke API pengajar belum dapat dinyatakan selesai berdasarkan kode ini**. Hasil lokal tetap hanya informasi pendukung. Kata “negatif”, misalnya untuk alasan sakit, tidak boleh ditafsirkan sebagai keputusan bahwa izin harus ditolak.

## 12. Keamanan: validasi UI, transaksi, dan Rules

```text
Validasi form
    |
    v
Validasi service/transaksi
    |
    v
Rules pada server Firebase
    |
    v
Penulisan diterima atau ditolak
```

Menonaktifkan tombol praktikan tidak menghalangi client lain mencoba request. Karena itu server harus membatasi pemilik record, peserta sesi, peran, field, perubahan status keputusan, dan waktu pencatatan.

Query juga harus sesuai pembatasan. **Rules bukan filter hasil query:** meminta seluruh presensi kemudian menyaringnya di React bukan pengganti query milik UID sendiri.

| Data | Pembatasan yang dimaksud desain |
| --- | --- |
| Profil | Pengguna membaca profil sendiri; asisten dapat membaca profil untuk kebutuhan peserta. |
| Kelas/sesi | Asisten melakukan mutasi; praktikan hanya melihat data yang sesuai. |
| Presensi | Praktikan membuat atas UID sendiri dan pasangan sesi yang sah; record tidak ditimpa. |
| Izin | Praktikan membuat pengajuan sendiri berstatus menunggu. |
| AI/keputusan | Asisten memperbarui bagian yang diizinkan; praktikan tidak mengambil keputusan sendiri. |

Namun, **jangan menyebut keamanan sudah sempurna**. Pada `main` terbaru, fungsi Rules `isAsisten()` memeriksa kepemilikan role tanpa mensyaratkan `approvalStatus == approved`. Halaman pending saja tidak menjamin akun asisten menunggu tidak dapat melakukan request langsung. Validasi daftar `roles` juga perlu ditinjau terhadap eskalasi hak akses.

`firestore.rules` di Git bukan bukti aturan yang aktif di project Firebase. Pengelola perlu mencocokkan dan menerapkannya secara terpisah. Dokumentasi ini tidak membaca atau mengubah Console.

## 13. Loading, kosong, cache, dan error

| Kondisi | Cara menjelaskan kepada pengguna |
| --- | --- |
| Auth sedang dipulihkan | Tampilkan loading; jangan menganggap pengguna sudah logout hanya karena profil belum selesai dibaca. |
| Profil tidak ditemukan | Bedakan akun Auth yang ada dengan profil Firestore yang gagal dibaca/dibuat. |
| Daftar kosong | Sampaikan belum ada data setelah query berhasil. |
| `permission-denied` | Periksa peran, UID peserta, field, dan Rules; bukan otomatis masalah Wi-Fi. |
| Jaringan/Firestore tidak tersedia | Beri error/retry dan jangan menampilkan sukses palsu. |
| Data masih cache | Jelaskan belum terkonfirmasi server; transaksi kritis tidak dianggap sah hanya dari cache. |
| AI belum siap/gagal | Pengajuan tetap tersimpan dan keputusan asisten tetap dapat diproses. |
| Submit sedang berlangsung | Tampilkan indikator sibuk dan cegah request berulang. |

Implementasi feedback belum identik pada semua layar. Beberapa listener Home masih hanya mencatat error ke console lalu menghentikan loading; jangan mengklaim seluruh error selalu ditampilkan sejelas halaman Presensi/Izin.

## 14. Cara menjalankan dan memeriksa alur

Untuk kode terbaru, gunakan konfigurasi Firebase tim yang benar pada `.env.local`. Jangan menaruh password, service-account key, atau private key di variabel `EXPO_PUBLIC_*`. Konfigurasi client bukan pengganti Rules.

```bash
npm install
npx expo start --web --clear
```

Web digunakan terlebih dahulu untuk memeriksa halaman dan alur dengan akun yang sudah ada. Untuk HP dengan development build yang cocok:

```bash
npx expo start --dev-client --tunnel --clear
```

Build APK menyediakan modul native, Metro menyediakan kode JavaScript dari checkout laptop, dan Firebase menyediakan data akun/aplikasi. Ketiganya berbeda. Kode `main` sekarang juga mensyaratkan lokasi pada presensi; jangan mengharapkan perilaku tanpa GPS hanya karena sedang membaca dokumentasi Sprint 2.

### Urutan pemeriksaan multipengguna

| Langkah | Tindakan | Bukti yang diperiksa |
| --- | --- | --- |
| 1 | Login akun praktikan dan lengkapi NIM. | Profil mempunyai UID dan NIM yang benar. |
| 2 | Login akun asisten berwenang pada perangkat/sesi browser lain. | Menu asisten tersedia. |
| 3 | Buat kelas dan daftarkan peserta. | NIM dapat dipetakan ke satu UID. |
| 4 | Buat sesi kelas. | `participantIds` memuat UID praktikan. |
| 5 | Asisten membuka sesi. | Status tersimpan dan terbaca pada praktikan. |
| 6 | Praktikan presensi dan mengonfirmasi. | Satu record Firestore; tidak hanya toast lokal. |
| 7 | Asisten melihat rekap. | Record baru tampil tanpa restart. |
| 8 | Coba presensi kedua. | Tidak ada record tambahan. |
| 9 | Pada sesi lain, praktikan mengajukan izin. | Dokumen pending tersimpan lebih dahulu. |
| 10 | Asisten membaca hasil AI dan memutuskan. | Keputusan berubah terpisah dari hasil klasifikasi. |
| 11 | Praktikan melihat Riwayat dan membuka aplikasi kembali. | Catatan/keputusan tetap tersimpan. |

Gunakan data uji yang memang diizinkan tim. Ini daftar langkah verifikasi, bukan laporan uji Firebase produksi pada tanggal penulisan.

## 15. Pertanyaan yang sering muncul

**Sudah masuk kelas, mengapa sesi belum muncul?** NIM kelas mungkin belum cocok dengan akun, sesi belum dikaitkan kelas, atau `participantIds` belum memuat UID. Pada Home terbaru juga ada filter minggu/status dan kebutuhan timestamp jadwal.

**Mengapa nama sesi disalin pada record presensi?** Ringkasan menjaga informasi riwayat tetap tersedia saat sesi berubah atau dihapus. Ini bukan duplikasi identitas Auth.

**Mengapa izin terkait sesi?** Kehadiran dihitung per pertemuan. Izin untuk satu tanggal tidak otomatis berlaku bagi seluruh jadwal kelas.

**Mengapa login berhasil tetapi akses data ditolak?** Auth membuktikan akun, sedangkan Rules menentukan apakah akun boleh membaca/menulis data tersebut.

**Apakah AI menerima izin?** Tidak. Tombol keputusan asisten mengubah `status`; classifier hanya mengubah `ai`.

**Apakah restart menghapus presensi?** Data yang sudah berhasil di-commit tetap ada di Firestore. Aplikasi membacanya lagi sesudah login dan listener siap.

## 16. Peta kode dan referensi

| Bagian | Sumber |
| --- | --- |
| Inisialisasi Firebase dan persistensi Auth | [src/lib/firebase.ts](../src/lib/firebase.ts) |
| Registrasi/login/profil/peran | [auth-context.tsx](../src/context/auth-context.tsx), [roles.ts](../src/utils/roles.ts) |
| CRUD kelas | [classes.ts](../src/lib/classes.ts), [halaman Kelas](<../src/app/(tabs)/kelas.tsx>) |
| Pencarian NIM dan pemetaan peserta | [enrollment-service.ts](../src/services/enrollment-service.ts), [class-sync.ts](../src/services/class-sync.ts) |
| CRUD sesi, rekap, AI, keputusan | [assistant-service.ts](../src/services/assistant-service.ts), [AsistenContext](../features/asisten/AsistenContext.tsx) |
| Listener data praktikan | [attendance-context.tsx](../src/context/attendance-context.tsx) |
| Transaksi kehadiran/izin | [practitioner-service.ts](../src/services/practitioner-service.ts) |
| Pengajuan dan Riwayat | [izin.tsx](../src/app/izin.tsx), [explore.tsx](<../src/app/(tabs)/explore.tsx>) |
| Classifier yang benar-benar dipakai | [classifier.ts](../src/services/ai/classifier.ts), [sentiment.ts](../src/services/ai/sentiment.ts) |
| Pembatasan server yang tersimpan di repo | [firestore.rules](../firestore.rules) |

Perilaku SDK dapat dipelajari pada [Firebase email/password](https://firebase.google.com/docs/auth/web/password-auth), [transaksi Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions), dan [kondisi Security Rules](https://firebase.google.com/docs/firestore/security/rules-conditions). Referensi tersebut menjelaskan layanan; bukti implementasi kelompok tetap file dan commit proyek.

**Kesimpulan:** Sprint 2 mengubah prototipe lokal menjadi alur berbasis identitas dan data bersama. Presensi, rekap, izin, dan keputusan mempunyai jalur penyimpanan serta listener; integrasi API AI pengajar dan pengetatan otorisasi tidak boleh dinyatakan selesai hanya karena UI-nya sudah ada.
