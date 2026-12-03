# Sprint 3 — Presensi Lokasi, Laboratorium, Maps, QR, dan Notifikasi

Dokumentasi umum seluruh kelompok. Ditulis 26 November 2026 berdasarkan `main` **`1bd53d7`**. Dokumen ini membedakan **kebutuhan tugas**, **kode yang sudah tersedia**, serta **integrasi/pengujian yang belum dapat dinyatakan selesai**. Penulisan dokumentasi tidak mengubah aplikasi, data Firebase, Rules aktif, atau APK.

Prasyarat pemahaman: [Sprint 1](sprint-1.md) dan [Sprint 2](sprint-2.md). [Sprint 3 Caesar](sprint-3-caesar.md) adalah catatan implementasi/kontrak branch Caesar pada 23 November; dokumen umum ini mencatat kondisi setelah penggabungan anggota lain.

Untuk onboarding source aktif, baca [indeks dokumentasi](README.md). Rujukan utama skema ada pada [Database](database-firestore.md), setup pada [Firebase](firebase-dan-setup.md), alur pada [Integrasi](integrasi-dan-alur.md), dan status temuan ber-ID pada [Kondisi proyek](kondisi-proyek.md). Dokumen sprint ini tetap menjadi penjelasan kebutuhan/perkembangan pada snapshot di atas.

## Daftar isi

- [1. Apa yang ditambahkan pada Sprint 3?](#1-apa-yang-ditambahkan-pada-sprint-3)
- [2. Pembagian seluruh SRS Sprint 3](#2-pembagian-seluruh-srs-sprint-3)
- [3. Halaman dan menu saat ini](#3-halaman-dan-menu-saat-ini)
- [4. Hubungan kelas, sesi, laboratorium, dan posisi](#4-hubungan-kelas-sesi-laboratorium-dan-posisi)
- [5. Alur pengelolaan laboratorium — SRS-22](#5-alur-pengelolaan-laboratorium--srs-22)
- [6. Alur memilih lab/radius pada sesi — SRS-32](#6-alur-memilih-labradius-pada-sesi--srs-32)
- [7. Alur utama pertama: presensi berbasis lokasi — SRS-26–29](#7-alur-utama-pertama-presensi-berbasis-lokasi--srs-2629)
- [8. Alur QR — SRS-31 dan SRS-37](#8-alur-qr--srs-31-dan-srs-37)
- [9. Alur utama kedua: Maps dan aktivitas laboratorium — SRS-23–25](#9-alur-utama-kedua-maps-dan-aktivitas-laboratorium--srs-2325)
- [10. Alur utama ketiga: notifikasi — SRS-30 dan SRS-33–36](#10-alur-utama-ketiga-notifikasi--srs-30-dan-srs-3336)
- [11. Kondisi gagal dan respons yang diharapkan](#11-kondisi-gagal-dan-respons-yang-diharapkan)
- [12. Batas implementasi dan temuan integrasi yang belum ditutup](#12-batas-implementasi-dan-temuan-integrasi-yang-belum-ditutup)
- [13. Cara mencoba dan urutan pemeriksaan](#13-cara-mencoba-dan-urutan-pemeriksaan)
- [14. Peta kode untuk mempelajari mekanisme](#14-peta-kode-untuk-mempelajari-mekanisme)
- [15. Cara merangkum proyek sampai Sprint 3](#15-cara-merangkum-proyek-sampai-sprint-3)

## 1. Apa yang ditambahkan pada Sprint 3?

Sprint 2 sudah menghubungkan akun dan data antarpengguna, tetapi presensi belum bergantung pada posisi fisik. Sprint 3 menambahkan:

1. Halaman Presensi khusus, terpisah dari detail.
2. Pemeriksaan GPS terhadap titik/radius laboratorium sebelum menulis kehadiran.
3. Data laboratorium yang dikelola asisten dan disimpan di Firestore.
4. Maps dengan marker lab, radius, posisi pengguna, dan informasi aktivitas lab.
5. Pemberitahuan pembukaan sesi, perubahan jadwal, serta keputusan izin.
6. Permintaan izin perangkat dan penanganan kegagalannya.
7. QR presensi sebagai fitur opsional pada instruksi tugas, tetapi sudah dimasukkan tim ke SRS.

**Perbedaan utama:** peta hanya menampilkan lokasi; validasi presensi harus menjadi bagian dari fungsi penulisan data. Memiliki marker di dalam lingkaran pada layar belum cukup jika service masih menerima presensi dari luar radius.

## 2. Pembagian seluruh SRS Sprint 3

PM Sprint 3: Fadhil. Pekerjaan dibagi sebagai berikut:

| SRS | Pemilik | Kebutuhan | Kondisi kode `main` saat dibaca |
| --- | --- | --- | --- |
| 22 | Dinda | CRUD nama, koordinat, dan radius lab di Firestore. | Route Kelola Laboratorium, daftar, form, validasi, service, dan guard lab terpakai tersedia. |
| 23 | Dinda | Maps lab dan posisi pengguna yang mengikuti lokasi perangkat. | Peta native, marker lab/radius, dan `showsUserLocation` tersedia; perubahan posisi nyata masih perlu diperiksa pada perangkat. |
| 24 | Dinda | Aktivitas berlangsung/berikutnya dari jadwal Firestore. | Popup tersedia, tetapi aktivitas masih berasal dari `lab-dummy-data.ts`, belum listener sesi Firestore. |
| 25 | Dinda | Feedback izin/GPS/koordinat/jaringan di Maps dan lab. | State loading, denied, offline, unavailable, empty, dan retry tersedia. |
| 26 | Caesar | Halaman Presensi khusus. | `/presensi` berisi informasi sesi, status, lab, dan tindakan presensi. |
| 27 | Caesar | Memeriksa lokasi perangkat terhadap radius lab. | Pembacaan GPS, Haversine, akurasi, kesegaran posisi, dan hasil jarak tersedia. |
| 28 | Caesar | Presensi hanya ketika sesi dibuka, dalam radius, belum tercatat. | Validasi client + transaksi + rancangan Rules tersedia; perbedaan field radius antarmodul masih perlu diselaraskan. |
| 29 | Caesar | Pesan izin ditolak, GPS mati, koordinat/jaringan gagal. | Pesan spesifik, timeout, cache guard, dan tindakan pemeriksaan ulang tersedia. |
| 30 | Caesar | Izin notifikasi dan menerima push. | Registrasi Expo token, listener penerimaan/tap/cold start, dan kartu Notifikasi tersedia; pengiriman remote tetap memerlukan konfigurasi dan sender. |
| 31 | Caesar | Scan QR dengan validasi sesi, lokasi, anti-duplikasi. | Scanner ketat tersedia, tetapi format QR asisten saat ini tidak cocok dengan parser aktif. |
| 32 | Elza | Memilih lab dan radius pada sesi. | Form dan service menyimpan `labId` serta `radiusM`; validator utama menggunakan field radius berbeda. |
| 33 | Elza | Notifikasi ketika sesi dibuka. | Aksi buka manual membuat dokumen notifikasi penerima; belum ditemukan sender push remote pada jalur ini. |
| 34 | Elza | Notifikasi perubahan jadwal. | Perubahan field jadwal tertentu membuat dokumen notifikasi peserta. |
| 35 | Elza | Notifikasi keputusan izin. | Keputusan tersimpan lalu dibuat notifikasi untuk pemilik izin. |
| 36 | Elza | Pengiriman berdasarkan peristiwa dan penerima terkait. | Penerima berbasis UID/`participantIds`, dengan deduplikasi penerima per panggilan. Mekanisme saat ini Firestore + notifikasi lokal. |
| 37 | Elza | Asisten menampilkan QR sesi. | Modal QR tersedia; payload perlu disamakan dengan pembaca aktif. |

“Tersedia” berarti ditemukan jalur kodenya, bukan sertifikat seluruh skenario sudah lulus pada APK atau Firebase produksi. Temuan integrasi di bagian 12 menjelaskan batasnya.

## 3. Halaman dan menu saat ini

| Pengguna | Tab bawah | Halaman pendukung |
| --- | --- | --- |
| Praktikan | Home, Riwayat, Presensi, Maps, Akun. | Detail sesi, Pengajuan Izin, scanner QR, konfirmasi presensi. |
| Asisten | Home, Kelas, Izin, Maps, Akun. | Detail/kontrol sesi, form sesi, rekap, modal QR, Kelola Laboratorium. |

**Izin praktikan** dibuka dari sesi, bukan tab Izin. Tab Izin asisten adalah pemeriksaan pengajuan. Pengelolaan laboratorium berada pada **Akun → Kelola Laboratorium** untuk asisten.

Route `/presensi?sessionId=...` menerima ID dari detail. Jika ID sesi sah untuk akun tersebut, sesi langsung terpilih. Jika tab Presensi dibuka tanpa ID, pengguna memilih salah satu sesi yang terdaftar untuk UID-nya.

Navigasi web dan HP mempunyai implementasi tab terpisah, `app-tabs.web.tsx` dan `app-tabs.tsx`. Route pendukung yang berada di luar layout tab tidak semestinya didaftarkan sebagai `TabTrigger` di dalam tab.

## 4. Hubungan kelas, sesi, laboratorium, dan posisi

```text
Kelas Pembelajaran Mesin B
          |
          +-- peserta: NIM/nama --> pemetaan akun --> UID
          |
          +-- Sesi pertemuan 1 -- participantIds --> UID peserta
                       |
                     labId
                       |
                       v
               Laboratorium C
           latitude, longitude, radiusMeters
                       |
                       +------------------------+
                                                |
GPS perangkat praktikan --> posisi + akurasi --> hitung jarak
                                                |
                                      jarak <= radius?
                                                |
                                  validasi lain + transaksi
                                                |
                                     attendance/{sesi_UID}
```

**Lab berarti laboratorium**, bukan sekadar tulisan ruangan. `room: "Lab C"` adalah label untuk manusia; `labId` menunjuk dokumen yang menyediakan koordinat dan radius untuk perhitungan.

Karena itu sesi dapat menampilkan nama ruangan tetapi tetap memberi pesan **Laboratorium sesi belum diatur**. Dalam kode aktif, pesan tersebut muncul ketika `session.labId` tidak ada/tidak valid. Ini berbeda dari pesan dokumen lab tidak ditemukan atau akses lab ditolak.

### Field penting Sprint 3

| Lokasi data | Field | Fungsi |
| --- | --- | --- |
| `labs/{id}` | `name` | Nama lab, 1–120 karakter. |
| `labs/{id}` | `latitude`, `longitude` | Koordinat angka; latitude −90 sampai 90, longitude −180 sampai 180. |
| `labs/{id}` | `radiusMeters` | Radius dasar, 1–1.000 meter. |
| `sessions/{id}` | `labId` | Referensi dokumen lab yang berlaku pada sesi. |
| `sessions/{id}` | `radiusM` | Radius yang sekarang ditulis form/service asisten. |
| `sessions/{id}` | `attendanceRadiusMeters` | Override yang sekarang dibaca validator Presensi dan Rules; jika absen memakai radius lab. |
| `sessions/{id}` | `qrToken` | Nonce yang diharapkan validator QR aktif; belum dihasilkan oleh modal QR asisten sekarang. |
| `attendance/{sesi_UID}` | `labId`, `method`, `location`, `qrToken` bila QR | Bukti tambahan pada record kehadiran. |
| `users/{UID}` | `expoPushTokens` | Array token perangkat untuk mekanisme push Expo. |
| `notifications/{id}` | `toUserId`, `type`, judul, isi, sesi, waktu, `read` | Notifikasi kegiatan berbasis Firestore pada implementasi terbaru. |

Tabel menyebut dua nama radius dengan sengaja: **keduanya belum otomatis sama**. Jangan menambahkan field atau mengubah data Console hanya karena membaca contoh; perubahan struktur harus disepakati tim.

## 5. Alur pengelolaan laboratorium — SRS-22

1. Asisten membuka **Akun → Kelola Laboratorium**.
2. Daftar membaca koleksi `labs` melalui listener, diurutkan berdasarkan nama.
3. Form Tambah menerima nama, latitude, longitude, dan radius.
4. Isian teks diubah menjadi angka. Form menerima koma atau titik sebagai pemisah desimal, memeriksa rentang koordinat, dan mensyaratkan radius bilangan bulat yang valid.
5. `createLab` membuat dokumen Firestore; `updateLab` memperbarui field yang sama.
6. Tombol hapus menggunakan konfirmasi. UI/service memeriksa `isLabInUse` melalui query sesi yang mempunyai `labId` tersebut, agar lab yang masih dipakai tidak dihapus melalui alur normal.
7. Loading, daftar kosong, data cache, dan kegagalan akses dibedakan dari hasil sukses.

Implementasi berada pada [features/lab-management](../features/lab-management/LabListScreen.tsx). Guard “masih dipakai” adalah pemeriksaan aplikasi; Rules `labs` saat ini mengizinkan penghapusan oleh asisten tanpa pemeriksaan referensi sesi yang sama. Karena itu guard tersebut belum menjamin tidak ada race atau penghapusan melalui client lain.

## 6. Alur memilih lab/radius pada sesi — SRS-32

```text
Asisten menyiapkan kelas dan peserta
                  |
               Buat sesi
                  |
Nama/kelas/tanggal/jam/ruangan + pilih laboratorium
                  |
           Pilih radius pada form
                  |
Service menyimpan sesi, labId, radiusM, participantIds
                  |
Praktikan menerima sesi melalui listener berdasarkan UID
```

Form terbaru mewajibkan lab, menolak tanggal masa lalu, dan memastikan jam selesai lebih lambat dari mulai. Pemetaan peserta dari kelas tetap memakai NIM → UID sebagaimana Sprint 2.

**Batas integrasi radius:** form/service menyimpan `radiusM`, sedangkan `sessionRadius()` dan Rules `validAttendanceLocation` membaca `attendanceRadiusMeters`. Ketika hanya `radiusM` ada, validator memilih `lab.radiusMeters`, bukan pilihan radius dari form.

Contoh konsekuensi: lab mempunyai radius dasar 100 m dan asisten memilih radius sesi 50 m. Jika yang tersimpan hanya `radiusM: 50`, jalur validasi aktif tetap dapat memakai 100 m. Ini temuan kode yang perlu diperbaiki tersendiri; dokumentasi ini tidak menyamakan keduanya secara diam-diam.

## 7. Alur utama pertama: presensi berbasis lokasi — SRS-26–29

### 7.1 Langkah pengguna

1. Asisten membuka sesi yang lab dan pesertanya sudah benar.
2. Praktikan login lalu membuka detail sesi → **Buka halaman Presensi**, atau memilihnya dari tab Presensi.
3. Aplikasi menampilkan informasi sesi, status tersimpan, serta lab/radius efektif.
4. Pengguna menekan **Periksa lokasi**, lalu memberikan izin lokasi presisi jika diminta.
5. Hasil menampilkan jarak, akurasi, serta status di dalam/luar radius.
6. Tombol presensi baru aktif jika seluruh data dan syarat siap.
7. Pengguna mengonfirmasi. Aplikasi mengambil posisi baru, bukan hanya memakai hasil pemeriksaan sebelumnya.
8. Service/transaksi dan Rules memeriksa kembali sebelum record dibuat.
9. Modal sukses tampil setelah commit berhasil; Riwayat praktikan dan rekap asisten menerima pembaruan.

```text
Buka Presensi
      |
Sesi, record, izin, dan lab sudah siap dari server?
      | tidak --> tampilkan loading/cache/error; jangan tulis kehadiran
      v
Sesi tersimpan open dan akun peserta?
      | tidak --> tolak / tunggu asisten
      v
Belum ada presensi atau izin pada sesi itu?
      | tidak --> tampilkan status yang sudah ada
      v
Izin lokasi + GPS + posisi akurat dan baru?
      | tidak --> pesan perangkat dan periksa kembali
      v
Jarak di dalam radius?
      | tidak --> tampilkan jarak di luar radius
      v
Konfirmasi --> ambil GPS baru --> transaksi --> Rules
                                               |
                                          commit berhasil
                                               |
                                      Riwayat dan rekap berubah
```

### 7.2 Cara membaca posisi

[device-location.ts](../src/services/device-location.ts) memakai `expo-location` untuk memeriksa izin foreground, meminta izin jika masih boleh, memastikan layanan lokasi aktif, dan memperoleh satu pembacaan posisi. Implementasinya menggunakan subscription sementara yang dilepas setelah hasil/error, pembatalan, atau batas waktu 20 detik.

Ini bukan pelacakan latar belakang. Saat halaman kehilangan fokus atau aplikasi masuk background, permintaan lokasi/scanner dihentikan dan posisi lama dibuang. API lokasi Expo SDK 58 dijelaskan pada [dokumentasi Location](https://docs.expo.dev/versions/v58.0.0/sdk/location/).

### 7.3 Cara menentukan di dalam radius

Fungsi `distanceMeters` menggunakan Haversine untuk menghitung jarak permukaan bumi antara koordinat perangkat dan lab. Nilai jarak dibandingkan dengan radius meter.

| Pemeriksaan | Batas yang diterapkan kode aktif |
| --- | --- |
| Koordinat | Angka berhingga dalam rentang geografis. |
| Usia posisi | Maksimal 30 detik. |
| Waktu di masa depan | Toleransi maksimal 5 detik terhadap jam pemeriksaan. |
| Akurasi | Tidak null, tidak negatif, maksimal 50 m dan tidak melebihi radius. |
| Lokasi simulasi | Ditolak jika ditandai `mocked` oleh OS. |
| Jarak | Tidak lebih besar dari radius efektif. |

Jarak tampilan dibulatkan agar mudah dibaca, tetapi keputusan memakai angka penuh. Akurasi ±40 m bukan berarti sistem menambah radius sebanyak 40 m; kode menggunakannya sebagai syarat kualitas posisi.

### 7.4 Cara pencatatan di server

Transaksi membaca sesi, presensi pasangan, izin pasangan, lalu lab. Ia memeriksa keanggotaan UID, `sessions.status === 'open'`, ketidakadaan record/izin sebelumnya, dan bukti lokasi. Untuk QR, nonce juga diperiksa.

Record mempertahankan field Sprint 2 serta menambah:

| Field | Isi |
| --- | --- |
| `labId` | Lab yang digunakan saat pencatatan. |
| `method` | `location` atau `qr`. |
| `location.point` | Firestore GeoPoint posisi perangkat. |
| `location.accuracy` | Perkiraan akurasi meter. |
| `location.observedAt` | Timestamp pembacaan posisi, berbeda dari waktu kehadiran. |
| `qrToken` | Hanya untuk metode QR. |

`checkedInAt` tetap waktu server. ID tetap `${sessionId}_${uid}` dan record tidak boleh ditimpa, sehingga alur anti-duplikasi Sprint 2 tetap dipakai.

File Rules merancang pemeriksaan ulang `GeoPoint.distance` terhadap lab dan radius yang dibaca di server. Ini lebih kuat daripada menerima angka `distance` kiriman client, tetapi **tidak membuktikan perangkat mustahil memalsukan koordinat**. Tidak ada attestation GPS atau sistem anti-spoof sempurna yang dapat diklaim dari kode ini.

### 7.5 Status jadwal tidak selalu sama dengan status tersimpan

Home/detail memakai `getSessionStatus`, yang dapat menghitung terbuka/selesai berdasarkan jam. Sementara jalur Presensi dan Rules memerlukan field `status` tersimpan benar-benar `open`.

Ada `syncSessionStatuses` yang dipanggil client asisten untuk menulis hasil perhitungan ke Firestore. Itu bukan scheduler backend yang pasti berjalan ketika semua asisten menutup aplikasi. Label “Dibuka” berdasarkan jam saja belum menjamin transaksi akan lolos.

Pengajuan izin tetap tidak membutuhkan GPS. Orang yang tidak dapat datang justru tidak harus berada di radius lab untuk mengirim alasan.

## 8. Alur QR — SRS-31 dan SRS-37

QR hanya sarana memilih/memvalidasi sesi. Ia tidak menggantikan login, keanggotaan, GPS, status sesi, maupun anti-duplikasi.

### 8.1 Alur yang dituju

```text
Asisten membuka sesi --> tampilkan QR sesi
                                |
                      Praktikan membuka scanner
                                |
                  Izinkan kamera dan baca payload
                                |
                   Validasi sesi dan nonce yang sama
                                |
                       Konfirmasi + GPS baru
                                |
                     Transaksi presensi biasa
```

Scanner aktif adalah [attendance-qr-scanner.tsx](../src/components/attendance-qr-scanner.tsx), yang dipanggil `attendance-screen.tsx`. CameraView dibatasi pada QR, mempunyai penanganan izin/error, dan mengunci satu hasil per pemindaian. Penerimaan QR belum langsung menulis record; pengguna masih mengonfirmasi. Kemampuan scanner terdapat pada [Expo Camera SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/camera/).

### 8.2 Format pengirim dan pembaca saat ini berbeda

Modal asisten [SessionQRModal.tsx](../features/asisten/components/SessionQRModal.tsx) sekarang menghasilkan bentuk:

```json
{"app":"hadirin","type":"presensi","sessionId":"sesi-ml-01"}
```

Parser aktif praktikan mengharapkan bentuk:

```json
{"type":"hadirin.attendance","version":1,"sessionId":"sesi-ml-01","token":"1234567890abcdef"}
```

ID/token di atas hanya ilustrasi format, bukan instruksi mengisi data produksi. Token format kedua harus cocok dengan `sessions/{id}.qrToken`, panjang 16–128 karakter huruf/angka/underscore/hyphen.

**Konsekuensi:** QR yang ditampilkan asisten saat ini akan ditolak parser aktif, meskipun kamera berhasil membaca gambar. File `attendance-qr-scanner-modal.tsx` memang menerima format sederhana, tetapi belum ditemukan pemakaiannya pada route aktif. Keberadaan dua komponen scanner tidak berarti keduanya otomatis terhubung.

Jangan menyebut alur QR end-to-end sudah selesai sampai builder, parser aktif, sumber nonce, dan Rules benar-benar disamakan serta diuji.

## 9. Alur utama kedua: Maps dan aktivitas laboratorium — SRS-23–25

### 9.1 Yang sudah berjalan pada jalur kode

```text
Pengguna membuka Maps
          |
          +-- listener labs --> marker laboratorium + lingkaran radius
          |
          +-- izin lokasi --> koordinat perangkat + showsUserLocation
          |
          +-- pilih marker --> LabInfoSheet
                                   |
                       nama/radius + aktivitas lab
```

Komponen native `LabMap` menampilkan lab dari Firestore, menyesuaikan pandangan ke titik yang tersedia, dan menyediakan pesan denied, GPS mati, koordinat gagal, offline, serta retry. `showsUserLocation` menyerahkan tampilan lokasi pengguna kepada map native.

State React `userCoord` diisi melalui `getCurrentPositionAsync` saat pemeriksaan, bukan subscription `watchPositionAsync` kontinu pada komponen Maps. Marker native dapat mengikuti posisi, tetapi pembaruan state/fokus peta dan perilakunya saat perangkat bergerak tetap perlu diuji pada HP; jangan menyamakan satu pembacaan koordinat dengan bukti seluruh kebutuhan pembaruan lokasi sudah terpenuhi.

### 9.2 Aktivitas lab masih data contoh

`LabInfoSheet` memanggil `getLabActivities(lab.id)` dari `lab-dummy-data.ts`. Data contoh dikunci ke ID `lab-a` dan `lab-b`; ID lab lain mendapat aktivitas kosong.

Karena belum query `sessions` berdasarkan `labId`, mengubah sesi Firestore tidak otomatis mengubah daftar praktikum berlangsung/berikutnya pada popup. Ini **ketidaklengkapan SRS-24**, bukan bukti lab tersebut sungguh tidak mempunyai jadwal.

Target akhirnya adalah menghubungkan popup dengan sesi lab, menilai jadwal/status, memilih kegiatan berlangsung dan kegiatan mendatang, lalu mendengarkan perubahan Firestore. Target tersebut belum boleh ditulis sebagai mekanisme yang sudah ada.

### 9.3 Mengapa Maps berbeda di web?

`lab-map.web.tsx` saat ini hanya menampilkan **Peta belum tersedia di web**. Versi peta interaktif berada pada Android/iOS melalui `react-native-maps`. Ini pilihan implementasi proyek saat ini, bukan pernyataan bahwa teknologi peta tidak pernah dapat dibuat di browser. Lihat [referensi react-native-maps untuk SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/map-view/).

## 10. Alur utama ketiga: notifikasi — SRS-30 dan SRS-33–36

Ada **dua mekanisme berbeda** di kode yang harus dipahami terpisah.

### 10.1 Notifikasi kegiatan yang saat ini dibuat aplikasi

```text
Asisten buka sesi / ubah jadwal / putuskan izin
                         |
                  notifyUsers(UID penerima)
                         |
             Tulis koleksi notifications
                         |
        Listener Firestore pada aplikasi penerima
                         |
         scheduleNotificationAsync(trigger: null)
                         |
              OS menampilkan notifikasi lokal
```

`notifyUsers` menghapus UID penerima ganda dalam satu panggilan dan menulis batch maksimal 400 dokumen per potongan. Penerima membaca query `toUserId == UID`.

| Peristiwa | Jenis pada dokumen kegiatan | Sasaran |
| --- | --- | --- |
| Buka sesi manual | `sesi_dibuka` | UID peserta sesi. |
| Ubah field jadwal tertentu | `jadwal_berubah` | UID peserta sesi sebelum perubahan. |
| Setujui izin | `izin_diterima` | UID pemilik pengajuan. |
| Tolak izin | `izin_ditolak` | UID pemilik pengajuan. |

Listener menganggap snapshot pertama sebagai daftar yang sudah dikenal sehingga tidak memunculkan ulang seluruh notifikasi lama. Dokumen baru setelahnya memicu notifikasi lokal pada native. `read` dapat diperbarui melalui service, tetapi keberadaan field ini bukan bukti halaman inbox/read-all sudah dibuat.

**Batas penting:** ini bukan sender FCM/Expo remote. Ketika aplikasi ditutup dan listener tidak berjalan, tidak ada kode backend pada jalur ini yang mengirim pesan ke OS. Pemberitahuan dari snapshot tidak boleh dijadikan bukti push tetap tiba ketika aplikasi mati.

Keputusan izin disimpan sebelum notifikasi dicoba. Jika pembuatan notifikasi gagal, keputusan tetap berlaku. Pembukaan sesi otomatis oleh sinkronisasi status juga belum melewati seluruh jalur `notifyUsers` yang dipakai aksi buka manual.

### 10.2 Infrastruktur penerima push native

Bagian Caesar pada Akun → Notifikasi:

```text
Aktifkan notifikasi
         |
Channel Android praktikum + izin OS
         |
Ambil Expo push token untuk project EAS
         |
Simpan users/{UID}.expoPushTokens
         |
Pasang listener diterima / ditekan / cold start
         |
Periksa recipientId dan jenis payload
         |
Buka Presensi atau Riwayat setelah akun/navigator siap
```

Registrasi token dan penerimaan disediakan, tetapi token tersimpan belum berarti event aplikasi sudah dikirim melalui layanan push. Diperlukan pengirim tepercaya yang memakai token dan kredensial layanan. Tidak ditemukan pemanggilan sender HTTP Expo/FCM pada `notifyUsers` saat ini.

| `data.type` yang diterima router push | Field lain | Tujuan ketika ditekan |
| --- | --- | --- |
| `session_opened` | `recipientId`, `sessionId`. | Presensi sesi tersebut. |
| `session_updated` | `recipientId`, `sessionId`. | Presensi sesi tersebut. |
| `permission_decided` | `recipientId`. | Riwayat. |

Nama jenis push di tabel ini berbeda dari nama jenis dokumen notifikasi kegiatan. `NotificationListener` menjadwalkan title/body tanpa payload routing tersebut. Karena itu navigasi push tidak otomatis bekerja untuk seluruh notifikasi lokal hasil Firestore.

Selain itu, `NotificationListener` dan `notification-device.ts` sama-sama mengatur handler foreground. Perilaku banner/filter perlu disatukan dan diuji, bukan menganggap dua handler global berjalan independen tanpa pengaruh urutan inisialisasi.

### 10.3 Keamanan token dan logout

Token perangkat disimpan per UID dalam array agar satu akun dapat memakai beberapa perangkat. Registrasi menggunakan `arrayUnion`; pergantian token dan pembersihan token lama ditangani service.

Logout menunggu pelepasan token sebelum Firebase `signOut`. Jika konfirmasi pembersihan gagal dalam batas waktu, aplikasi menyampaikan gagal dan tidak mengklaim sudah logout. Ini mengurangi risiko perangkat tetap terdaftar ke akun lama.

Token push bukan UID, bukan password, dan bukan API key Firebase. Tidak perlu ditampilkan di UI atau dikirim ke percakapan. `recipientId` pada payload diperiksa agar aplikasi tidak sembarang membuka data akun lain.

### 10.4 Syarat layanan native

- APK development harus memuat modul lokasi, kamera, Maps/SVG, dan notifikasi yang digunakan checkout terbaru.
- Project EAS dan package Android harus cocok dengan build; konfigurasi Firebase client saja tidak memberi hak membangun project Expo milik orang lain.
- Android push memerlukan konfigurasi Google Services serta kredensial FCM v1 yang sesuai; iOS memerlukan konfigurasi APNs.
- `app.config.ts` membaca `GOOGLE_SERVICES_JSON` sebagai path file bila disediakan. Jangan memasukkan private/service-account key ke `EXPO_PUBLIC_*`.
- Web pada implementasi ini tidak menerima Expo native push. Expo Go bukan target verifikasi remote push; gunakan development build yang sesuai. Perbedaan notifikasi lokal/remote dijelaskan pada [Expo Notifications SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

## 11. Kondisi gagal dan respons yang diharapkan

| Kondisi | Lokasi/arti | Tindakan yang masuk akal |
| --- | --- | --- |
| Lab sesi belum diatur | `labId` sesi tidak tersedia/invalid. | Asisten memilih lab yang benar; reload saja tidak menciptakan relasi. |
| Lab tidak ditemukan | Dokumen yang ditunjuk sudah tidak ada. | Perbaiki relasi/data lab, bukan meloloskan presensi tanpa titik acuan. |
| Akses lab/presensi ditolak | Query/penulisan tidak cocok dengan Rules atau hak akun. | Cocokkan UID, peran, field, dan Rules project yang benar. |
| Izin lokasi ditolak permanen | OS/browser tidak mengizinkan meminta ulang. | Buka pengaturan izin dan aktifkan lokasi presisi. |
| GPS mati | Layanan lokasi perangkat tidak aktif. | Nyalakan layanan lalu periksa kembali. |
| Timeout/akurasi buruk | Posisi belum memadai untuk syarat presensi. | Pindah area terbuka, periksa presisi, dan ambil posisi baru. |
| Di luar radius | Posisi valid tetapi jarak melampaui batas. | Mendekat ke lab; jangan membuat kehadiran berhasil. |
| Data masih cache | Belum dikonfirmasi server. | Tunggu koneksi/sinkronisasi; jangan anggap submit sukses. |
| Sudah presensi atau mengajukan izin | Pasangan pengguna–sesi sudah mempunyai record. | Tampilkan Riwayat; jangan menambah record lain. |
| Kamera ditolak/gagal dibuka | QR tidak dapat dibaca. | Atur izin/tutup pemakai kamera lain; jangan melewati validasi lokasi. |
| QR tidak valid | Payload berbeda, sesi salah, versi/nonce tidak cocok. | Cocokkan builder/parser; memindai ulang payload yang salah tidak memperbaiki format. |
| Notifikasi ditolak/tidak tersedia | Izin, build, token, atau layanan tidak siap. | Informasi status dan pengaturan/retry; jangan memblokir seluruh fitur presensi hanya karena push ditolak. |
| Peta web berupa penjelasan | Route memakai fallback web. | Uji peta native di HP; bukan langsung dianggap Firestore rusak. |

## 12. Batas implementasi dan temuan integrasi yang belum ditutup

| Temuan dari kode | Dampak | Status penjelasan |
| --- | --- | --- |
| Form menyimpan `radiusM`, validator/Rules membaca `attendanceRadiusMeters`. | Radius sesi yang dipilih asisten belum pasti digunakan. | Terlihat dari pembaca/penulis field; perlu penyelarasan dan uji batas. |
| Payload QR asisten berbeda dari parser aktif; sumber nonce tidak terlihat pada builder. | Scan QR asisten ditolak sebelum transaksi. | Bukan masalah kamera/jaringan semata. |
| Aktivitas popup lab memakai dummy. | Perubahan sesi Firestore tidak mengubah aktivitas popup. | SRS-24 belum sepenuhnya terintegrasi. |
| Sender kegiatan menulis Firestore lalu receiver membuat notifikasi lokal. | Belum membuktikan push ketika aplikasi tertutup. | SRS-33–36 belum dapat diklaim remote end-to-end. |
| Jenis/payload lokal berbeda dari kontrak router push; ada dua handler foreground. | Penerimaan/banner/navigasi perlu integrasi ulang. | Perlu pemeriksaan native. |
| Rules repo mempunyai dua definisi `validLab` dan dua blok `match /labs`. | Sumber aturan perlu dikonsolidasikan dan diverifikasi sebelum publish; jangan menebak versi yang aktif. | Kompilasi/deployment Rules terbaru tidak dijalankan dalam penulisan ini. |
| Rules `isAsisten()` tidak memeriksa persetujuan `approved`. | Pending UI bukan jaminan pembatasan kewenangan server. | Pengetatan otorisasi masih perlu ditinjau. |
| Label status berdasarkan jam dan status tersimpan dapat berbeda. | Detail/Home dapat terlihat terbuka sementara pencatatan masih ditolak. | Sinkronisasi bergantung client asisten, bukan scheduler backend. |

Ada komponen presensi manual asisten pada repo, tetapi pencarian pemakaian belum menemukan komponen itu terhubung ke route aktif. Keberadaan file bukan alasan memasukkannya sebagai alur presensi sukses yang boleh melewati GPS/Rules.

Keterbatasan Sprint 2 juga masih relevan: AI menggunakan classifier lokal, bukan API pengajar. Ini tidak berubah menjadi integrasi API hanya karena Sprint 3 sudah menambah Maps dan QR.

Dokumen ini mencatat temuan agar pembaca memahami kondisi sebenarnya. **Tidak ada perbaikan kode atau perubahan Firebase yang dilakukan sebagai bagian penulisan empat dokumen ini.**

## 13. Cara mencoba dan urutan pemeriksaan

### 13.1 Mulai dari web dengan data yang sudah ada

```bash
npm install
npx expo start --web --clear
```

Gunakan akun dan konfigurasi Firebase yang memang diizinkan tim. Web cukup untuk memeriksa navigasi, form lab/sesi, loading/error, query, Riwayat, dan sebagian fungsi lokasi/kamera sesuai dukungan browser. Peta interaktif dan Expo push native bukan cakupan fallback web.

Tidak perlu membuat akun/data demo atau menjalankan emulator untuk pemeriksaan manual biasa. Penulisan melalui aplikasi dengan `.env.local` tim tetap mengubah data Firebase tim; jangan menghapus data pengguna lain sebagai percobaan.

### 13.2 Lanjutkan di HP untuk kemampuan native

Pasang development build terbaru tim, lalu:

```bash
npx expo start --dev-client --tunnel --clear
```

Scan QR Metro dan buka Hadirin, bukan Expo Go. QR **Metro** ini menghubungkan APK ke kode laptop; berbeda dari QR **sesi** yang dipindai dari dalam halaman Presensi. Biarkan terminal hidup selama pengujian development.

Jika perubahan hanya JavaScript dan modulnya sudah ada pada APK, Metro dapat menjalankannya. Jika modul/config native baru tidak termuat pada APK, perlu build baru; restart Metro tidak menambahkan modul native ke APK lama.

### 13.3 Pemeriksaan yang membuktikan tiap alur

| Alur | Urutan | Bukti yang perlu dilihat |
| --- | --- | --- |
| Lab dan sesi | Asisten buat lab → pilih lab saat buat sesi → pastikan peserta UID benar. | Sesi benar-benar menunjuk dokumen lab, bukan hanya mempunyai label room. |
| Presensi sah | Buka sesi → praktikan masuk radius → Periksa lokasi → konfirmasi. | Satu record tersimpan dan rekap asisten berubah. |
| Presensi tidak sah | Ulangi dari luar radius, sesi tertutup, lokasi ditolak, atau akun bukan peserta. | Tidak ada record sukses baru. |
| Anti-duplikasi | Coba ulang untuk akun/sesi yang sama. | Tetap satu record, termasuk bila menggunakan perangkat lain. |
| Radius per sesi | Bandingkan pilihan form dan radius yang dipakai praktikan/Rules. | Nama field sudah selaras dan batas sesungguhnya sesuai pilihan. |
| QR | Tampilkan QR asisten → pindai pada scanner aktif → konfirmasi GPS. | Format/nonce cocok dan record memakai metode QR; saat ini masih ada ketidakcocokan yang disebutkan di atas. |
| Maps | Buka peta HP → izinkan lokasi → pilih marker → bergerak/periksa kembali. | Marker lab/radius benar, posisi merespons; data aktivitas belum boleh disebut real-time Firestore selama masih dummy. |
| Notifikasi foreground | Aktifkan izin → asisten membuat event → penerima tetap aktif. | Dokumen penerima dan notifikasi lokal dapat diperiksa terpisah dari push. |
| Remote/background | Dengan sender/kredensial siap, kirim event ketika aplikasi background/tertutup. | OS benar-benar menerima pesan, tap membuka akun/route yang tepat. Listener Firestore saja bukan bukti ini. |
| Izin | Ajukan pada sesi lain → asisten memutuskan. | Keputusan tersimpan, Riwayat berubah, notifikasi tidak mengubah keputusan. |

Untuk data nyata, gunakan koordinat lab yang sudah diverifikasi pihak tim. Radius, lokasi perangkat, dan jam uji harus dicatat; jangan menyimpulkan presensi salah hanya dari pembulatan angka tampilan.

### 13.4 Pemeriksaan kode yang dapat diulang

```bash
npx tsc --noEmit
npx expo lint
npm run test:unit
```

Ada pula sumber tes Rules dan UI terisolasi di `tests`, tetapi suite tersebut bukan langkah default pengujian manual. Hasil tes pada branch Caesar sebelum merge tidak otomatis membuktikan `main` terbaru dengan seluruh perubahan sudah lulus.

Saat menyusun dokumentasi ini tidak dilakukan penulisan data Firebase, pengiriman push, pengujian APK fisik, atau deployment Rules. Catatan hasil lint/typecheck yang dijalankan untuk perubahan dokumentasi disampaikan pada handoff, bukan diganti dengan klaim uji produksi.

## 14. Peta kode untuk mempelajari mekanisme

| Bagian | File utama |
| --- | --- |
| Route dan isi Presensi | [presensi.tsx](<../src/app/(tabs)/presensi.tsx>), [attendance-screen.tsx](../src/components/attendance-screen.tsx) |
| Pengambilan posisi | [device-location.ts](../src/services/device-location.ts) |
| Haversine, kualitas posisi, radius, parser QR | [attendance-location.ts](../src/utils/attendance-location.ts) |
| Transaksi kehadiran | [practitioner-service.ts](../src/services/practitioner-service.ts) |
| Pembaca satu lab sesi | [use-session-lab.ts](../src/hooks/use-session-lab.ts) |
| CRUD lab dan form | [LabListScreen.tsx](../features/lab-management/LabListScreen.tsx), [lab-service.ts](../features/lab-management/lab-service.ts), [lab-validation.ts](../features/lab-management/lab-validation.ts) |
| Maps native/fallback web | [lab-map.tsx](../src/components/lab-map.tsx), [lab-map.web.tsx](../src/components/lab-map.web.tsx) |
| Isi popup aktivitas | [lab-info-sheet.tsx](../src/components/lab-info-sheet.tsx), [lab-dummy-data.ts](../src/components/lab-dummy-data.ts) |
| Pilihan lab/radius sesi | [SessionFormModal.tsx](../features/asisten/components/SessionFormModal.tsx), [assistant-service.ts](../src/services/assistant-service.ts) |
| Penampil/pembaca QR aktif | [SessionQRModal.tsx](../features/asisten/components/SessionQRModal.tsx), [attendance-qr-scanner.tsx](../src/components/attendance-qr-scanner.tsx) |
| Event notifikasi kegiatan | [notification-service.ts](../src/services/notification-service.ts), [AsistenContext.tsx](../features/asisten/AsistenContext.tsx) |
| Firestore menjadi notifikasi lokal | [notification-listener.tsx](../src/components/notification-listener.tsx) |
| Izin/token/listener push native | [notification-device.ts](../src/services/notification-device.ts), [push-registration.ts](../src/services/push-registration.ts), [notification-context.tsx](../src/context/notification-context.tsx) |
| Navigasi push | [notification-routing.ts](../src/utils/notification-routing.ts) |
| Konfigurasi native dan Rules repo | [app.json](../app.json), [app.config.ts](../app.config.ts), [firestore.rules](../firestore.rules) |

## 15. Cara merangkum proyek sampai Sprint 3

> Sprint 1 membangun halaman dan interaksi dengan data dummy. Sprint 2 menghubungkan akun dan data melalui Firebase Auth serta Firestore, termasuk presensi, rekap, izin, dan keputusan asisten. Sprint 3 menambah acuan laboratorium, pemeriksaan GPS, Maps, QR, dan infrastruktur notifikasi. Validasi lokasi berada pada proses pencatatan, bukan sekadar marker. Pada main yang didokumentasikan, beberapa integrasi masih perlu diselesaikan: radius sesi, format QR, aktivitas lab dari jadwal nyata, serta pengiriman push jarak jauh. Karena itu fitur yang ada di layar dibedakan dari alur yang sudah terbukti selesai end-to-end.

Dua artikel Medium dari pengajar adalah bahan pengantar Maps dan notifikasi. Implementasi proyek menggunakan modul Expo SDK 58 dan struktur di atas, bukan berarti seluruh contoh stack atau fitur rich notification pada artikel tersebut sudah diadopsi. Penjelasan API pada dokumen ini mengacu pada dokumentasi resmi Expo yang ditautkan per bagian.
