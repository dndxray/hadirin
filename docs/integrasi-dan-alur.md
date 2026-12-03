# Integrasi dan Alur Fitur Aktif

Snapshot `main` `1bd53d7`, 26 November 2026. Dokumen ini menelusuri **klik → fungsi → data → pembaruan UI**. Detail field ada pada [Database](database-firestore.md), batas akses/setup pada [Firebase](firebase-dan-setup.md), dan daftar masalah ber-ID pada [Kondisi proyek](kondisi-proyek.md).

## 1. Login sampai navigasi

```text
Form email/password + pilihan peran
                  |
Firebase Auth --> UID --> ambil users/{UID}
                  |
           Cocokkan peran akun
                  |
        +---------+------------------+
        |                            |
    Belum sah                  Profil tersedia
        |                            |
      Error                Pending atau Home sesuai role
```

AuthContext menyimpan profil; AppContext menyediakan adapter `currentUser`. Layout/tabs memilih menu. Profil bukan live listener kontinu, sehingga persetujuan/role yang diubah pengelola dapat memerlukan pembacaan ulang.

Logout kini melalui pelepasan token perangkat, `signOut`, lalu pembersihan peran aktif. Jika pembersihan token belum dikonfirmasi, kode memberi pesan gagal dan tidak mengklaim pengguna sudah keluar.

## 2. Kelas → peserta → sesi yang terlihat praktikan

| Langkah | Pemanggil/service | Dampak data |
| --- | --- | --- |
| Asisten menyimpan kelas | Halaman Kelas → `src/lib/classes.ts`. | Dokumen `classes`. |
| Menambah/mengubah roster | `saveParticipants`. | Array NIM/nama kelas. |
| Menyinkronkan sesi | `syncClassSessions`. | NIM dicocokkan ke UID, lalu `sessions.participantIds`. |
| Membuat sesi kelas | `createSession` → `resolveParticipantUids`. | Sesi baru dengan peserta yang berhasil dipetakan. |
| Menambah akun langsung ke sesi | `SessionEnrollment` → `findPractitionerByNim` dan enrollment transaksi. | Menambahkan UID yang telah diperiksa identitasnya. |
| Praktikan menerima sesi | Listener `array-contains UID`. | State Home/Attendance diperbarui. |

Roster tersimpan tidak selalu berarti enrollment selesai: NIM bisa belum mempunyai akun, ganda, atau tidak sama formatnya. Sinkronisasi mempertahankan peserta yang mempunyai riwayat. Jangan mengubah UID berdasarkan kecocokan nama semata.

Home praktikan sekarang menampilkan sesi menurut rentang minggu/status dan memerlukan tanggal yang dapat dibaca sebagai Timestamp. Sesi bisa tersedia di Firestore namun tidak ditampilkan pada Home karena filter; periksa query dan tahap filter secara terpisah.

## 3. Lab dan pembuatan sesi

Asisten mengelola lab dari Profil. Form memvalidasi nama, koordinat angka, dan radius, lalu CRUD menulis `labs`. Sesi baru memilih lab, menyimpan referensi `labId`, dan menerima pilihan radius per sesi.

Kontrak belum seragam: asisten menulis `radiusM`, sedangkan validator/Rules menggunakan `attendanceRadiusMeters` lalu fallback `lab.radiusMeters`. Ini temuan terbuka, bukan alias yang sudah otomatis dihubungkan.

Pemeriksaan lab masih dipakai dilakukan oleh alur CRUD sebelum hapus, bukan foreign key atau cascade database. Jangan menyimpulkan tidak mungkin ada sesi menunjuk lab yang hilang.

## 4. Membuka/menutup sesi dan status berdasarkan waktu

Aksi manual asisten meminta konfirmasi, memanggil `setSessionStatus`, dan menulis `status` ke Firestore. Listener memperbarui detail serta daftar.

Sebagian tampilan memakai `getSessionStatus`: status closed tersimpan tetap tertutup; jam akhir yang terlewati dihitung selesai; jam mulai yang sudah terlewati dapat dihitung open. `syncSessionStatuses` berusaha menulis hasil perhitungan itu ketika dipanggil client asisten.

Ini belum scheduler backend. Presensi memerlukan status dokumen `open`; label berdasarkan jam tidak dengan sendirinya mengubah data server. Jalur pembukaan otomatis juga tidak selalu menjalankan event notifikasi yang sama dengan tombol buka manual.

## 5. Presensi lokasi sampai rekap

```text
Detail -- sessionId --> Halaman Presensi
                              |
                   Listener sesi + record + izin
                              |
                      Ambil lab sesi
                              |
                   Periksa GPS dan radius
                              |
                         Konfirmasi
                              |
                 Ambil posisi baru saat submit
                              |
                recordParticipation (transaksi)
                              |
       Baca sesi + presensi + izin + lab, periksa ulang
                              |
                     Rules server memeriksa
                              |
                         Commit sukses
                              |
                  Modal sukses dan listener
                      |                 |
                  Riwayat          Rekap asisten
```

`AttendanceScreen` hanya mengaktifkan tindakan jika data server siap, sesi open, lab valid, belum ada presensi/izin, serta posisi memenuhi syarat. Cache bukan pengganti konfirmasi server.

`device-location.ts` meminta izin foreground, mengecek layanan GPS, dan memakai subscription sementara hingga satu posisi/error/timeout 20 detik. Fokus/background membersihkan pembacaan; tidak ada pelacakan background permanen.

Validasi posisi memeriksa koordinat, usia maksimal 30 detik, toleransi masa depan 5 detik, akurasi maksimal 50 m sekaligus tidak melebihi radius, penanda mocked, dan Haversine terhadap titik lab. Jarak tampilan boleh dibulatkan; keputusan tidak memakai pembulatan tersebut.

Transaksi mengambil UID Auth, bukan identitas input. ID `${sessionId}_${uid}`, pembacaan record/izin, dan Rules create-only bekerja bersama mencegah duplikasi. Modal sukses baru setelah commit. Bukti lokasi ditulis sebagai GeoPoint/akurasi/waktu pembacaan; waktu hadir tetap timestamp server.

Rekap asisten query menurut sesi, menyelesaikan profil UID menjadi nama/NIM, lalu mengurutkan waktu. Riwayat query menurut pemilik, membaca snapshot sesi, menyaring/menyusun tampilan, serta memperlihatkan status izin. Persentase Riwayat adalah ringkasan UI, bukan aturan nilai akademik yang sudah didefinisikan.

## 6. Izin dan keputusan asisten

```text
Detail sesi --> Ajukan Izin --> pilih/periksa sesi + alasan
                                     |
                            transaksi menyimpan pending
                                     |
                   +-----------------+-----------------+
                   |                                   |
           Riwayat praktikan                   Listener asisten
                                                       |
                                           Klasifikasi lokal -> ai
                                                       |
                                             Baca dan putuskan
                                                       |
                            status + catatan + UID/waktu keputusan
                                                       |
                                  Listener Riwayat dan event notifikasi
```

Form mengikat alasan pada satu pertemuan. Parameter `sessionId` dapat memilihkan sesi; konteks kelas/mata kuliah saja dapat menyisakan beberapa pilihan. Input 10–1.000 karakter, sesi bukan selesai, dan pasangan belum punya presensi/izin.

`status` keputusan dan `ai.status` proses klasifikasi terpisah. AI gagal tidak menghapus pengajuan. Praktikan tidak dapat memutuskan izin sendiri. Dokumen izin yang sudah ditolak masih memblokir presensi pada alur sekarang karena tidak ada fitur penarikan/konversi.

## 7. AI yang benar-benar digunakan

Kode aktif: `src/services/ai/classifier.ts`, `sentiment.ts`, dan `model-edom.json`. **Tidak ada pemanggilan API model pengajar pada jalur ini.**

1. Client asisten mencari izin dengan `ai.status` pending/failed.
2. `processPendingPermissionAi` menggunakan pengunci in-memory agar satu client tidak memproses ID yang sama serentak.
3. Classifier memberi prioritas kata kunci domain: kegiatan akademik/lomba cenderung positif, kondisi sakit/musibah negatif, urusan keluarga/logistik netral.
4. Jika tidak ada sinyal kuat, model lokal memproses teks menjadi fitur kata/unigram/bigram, bobot TF-IDF ternormalisasi, lalu skor model linear. Label terbaik menjadi hasil; kosakata tidak dikenal dapat menghasilkan label kosong.
5. Wrapper mempunyai timeout default 5 detik dan hasil success/failed. Beberapa fallback alasan umum dapat menghasilkan netral.
6. Asisten menyimpan objek `ai`; `status` keputusan tidak otomatis berubah.

Label sentimen bukan kategori medis/kelayakan izin. “Negatif” pada alasan sakit tidak berarti permohonannya harus ditolak. Worker hidup pada client asisten, bukan layanan server yang selalu aktif. Timeout wrapper juga bukan bukti HTTP API pengajar telah digunakan, atau bahwa CPU sinkron dapat selalu dihentikan tepat waktu.

Model JSON adalah artefak inferensi yang dilacak Git. Daftar Python historis `docs/ai/requirements.txt` bukan syarat menjalankan Expo. File latihan/dataset yang mungkin ada pada folder `ai/` lokal belum tentu tersedia pada clone anggota lain. Jangan menyalin petunjuk contoh aplikasi sentimen menjadi fitur UI baru atau melatih ulang tanpa permintaan.

## 8. QR asisten dan scanner praktikan

Penampil aktif `features/asisten/components/SessionQRModal.tsx` membangun payload sederhana dengan `app: hadirin`, `type: presensi`, dan `sessionId`.

Scanner aktif yang dipanggil halaman Presensi adalah `src/components/attendance-qr-scanner.tsx`. Parsernya meminta `type: hadirin.attendance`, `version: 1`, `sessionId`, dan nonce `token` yang cocok dengan `sessions.qrToken`.

**Kedua format belum cocok.** Scanner alternatif `attendance-qr-scanner-modal.tsx` menerima format sederhana, tetapi belum ditemukan pemanggilnya pada route aktif. Menambahkan file scanner tidak menyambungkannya secara otomatis.

Setelah QR yang sah dibaca, hasilnya hanya menyiapkan bukti QR. Pengguna tetap mengonfirmasi, GPS diambil ulang, dan transaksi yang sama dijalankan. QR Metro untuk membuka development build sama sekali berbeda dari QR sesi ini.

## 9. Maps dan informasi lab

`LabMap` native membaca `labs` melalui listener, menggambar marker/lingkaran radius, meminta izin lokasi, dan memakai `showsUserLocation`. State koordinat React diisi melalui `getCurrentPositionAsync`; perilaku marker native saat bergerak perlu diperiksa pada HP, bukan dianggap terbukti dari snapshot awal.

Ketika marker dipilih, `LabInfoSheet` menampilkan nama/radius serta aktivitas berlangsung/berikutnya. **Aktivitas masih dari `lab-dummy-data.ts`**, dengan kunci contoh `lab-a`/`lab-b`. Belum ada query sesi lab untuk popup tersebut, jadi perubahan jadwal Firestore belum menjadi aktivitas real-time di sana.

`lab-map.web.tsx` menampilkan penjelasan peta belum tersedia. Ini fallback khusus implementasi, bukan pernyataan semua Maps mustahil berjalan di web.

## 10. Dua mekanisme notifikasi yang belum menjadi satu jalur

### A. Kegiatan → Firestore → notifikasi lokal

`notifyUsers` membuat dokumen untuk UID peserta/pemilik izin. Jenisnya `sesi_dibuka`, `jadwal_berubah`, `izin_diterima`, atau `izin_ditolak`.

`NotificationListener` membaca notifikasi sendiri. Snapshot pertama dianggap daftar yang sudah dikenal; item baru memanggil `scheduleNotificationAsync` dengan trigger null. Ini menampilkan notifikasi **lokal** ketika aplikasi/listener berjalan, bukan sender remote ketika aplikasi mati.

Event perubahan jadwal memeriksa field tanggal/jam/ruangan/lab/radius tertentu. Keputusan izin disimpan sebelum notifikasi dicoba, agar kegagalan pemberitahuan tidak membatalkan keputusan.

### B. Token dan penerima push native

NotificationProvider menyiapkan channel Android `praktikum`, izin OS, Expo push token, dan penyimpanan token pada profil. Listener menangani pesan diterima, ditekan, cold start, serta pergantian token.

Router push meminta `recipientId` cocok dengan UID dan `data.type` berupa `session_opened`, `session_updated`, atau `permission_decided`. Dua jenis pertama menuju Presensi sesi, jenis terakhir menuju Riwayat. URL bebas tidak dibuka.

Belum ditemukan sender Expo/FCM remote pada `notifyUsers`. Payload notifikasi lokal juga tidak membawa kontrak routing tersebut. Ada dua pengaturan handler foreground; perilaku filter/banner perlu integrasi dan pengujian perangkat.

Token tersimpan bukan bukti push sudah dikirim. Sender tepercaya, kredensial FCM/APNs, payload yang cocok, penanganan receipt/token mati, serta uji foreground/background/terminated adalah kebutuhan berbeda. Jangan menyatakan semuanya selesai dari satu banner notifikasi lokal.

## 11. Cara menggunakan dokumen alur

Untuk memahami masalah, ikuti pemanggil route aktif sampai service dan field server, lalu cocokkan dengan Rules. Jangan mulai dari nama file yang terlihat mirip tetapi tidak dipanggil.

Pemeriksaan kode tersebut hanya menghasilkan bukti statis. Klaim “sudah tersimpan di Firebase tim”, “sudah di-publish”, “QR berhasil di HP”, atau “push diterima saat aplikasi ditutup” memerlukan bukti runtime yang terpisah dan otorisasi pengguna.
