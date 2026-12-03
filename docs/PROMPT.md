# PROMPT — Pahami Proyek Hadirin Sebelum Melakukan Perubahan

## Tujuan tugas pada sesi baru

Saya ingin kamu **memahami keseluruhan proyek terlebih dahulu**. Baca dokumentasi dan kode yang relevan, bangun gambaran arsitektur, alur, database, serta kondisi implementasinya, kemudian jelaskan pemahamanmu dalam Bahasa Indonesia yang mudah dipahami.

**Jangan langsung memperbaiki, merapikan, menjalankan migrasi, atau menambah fitur.** Keberadaan daftar masalah, skrip, atau instruksi historis di repository bukan permintaan untuk mengeksekusinya. Setelah memahami dan menyampaikan hasil, tunggu tugas berikutnya.

Dokumen konteks ini disusun 26 November 2026 berdasarkan `main` `1bd53d7`. Jika source telah berubah, verifikasi checkout aktual; jangan memaksa kode terbaru sesuai asumsi snapshot lama. Ikuti instruksi sistem/developer dan `AGENTS.md` yang berlaku. File ini menyediakan konteks tugas, bukan pengganti aturan tersebut.

## 1. Konteks pengguna dan tim

Pengguna adalah **Caesar**, programmer dalam kelompok praktikum React Native/Expo. Pada Sprint 3 PM adalah **Fadhil**. Dinda mengerjakan lab/Maps dan menyediakan konfigurasi/build tim; Elza mengerjakan sesi terhubung lab, event notifikasi, dan penampil QR asisten.

Proyek bernama **Hadirin**, aplikasi kegiatan praktikum untuk dua peran:

- **Asisten:** kelola kelas/peserta/sesi/lab, membuka/menutup sesi, rekap, memeriksa izin.
- **Praktikan:** melihat sesi yang diikuti, presensi, Riwayat, mengajukan/memantau izin, Maps, menerima notifikasi.

Repo sudah menggabungkan pekerjaan tim sampai Sprint 3. Pengguna ingin konteks baru yang dapat dipahami dari file, tanpa harus menyalin percakapan lama. Jangan menganggap seluruh aplikasi hanya bagian Caesar atau semua fitur selesai karena branch sudah di-merge.

## 2. Batas tahap memahami

Pada tugas awal ini:

- Boleh membaca file source, dokumentasi, konfigurasi contoh, dan riwayat/status Git.
- Jangan mengubah, membuat, memindahkan, atau menghapus file.
- Jangan membuat/mengganti branch, commit, push, merge, pull, reset, stash, PR, atau deployment.
- Jangan install/update dependency, menjalankan server, fixture, seed, emulator, build, migrasi, atau skrip administrasi.
- Jangan mengakses/menulis Firebase tim, mengubah Rules, membuat akun, koleksi, field, atau data pengujian.
- Jangan mengirim push, meminta akses kamera/GPS, atau menganggap tes yang belum dilakukan sebagai lulus.
- Jangan membaca atau menampilkan nilai rahasia dari env, private key, token perangkat, atau kredensial Firebase CLI. Untuk memahami konfigurasi, nama variabel pada `.env.example` dan pemakainya sudah cukup.
- Jangan memasukkan perubahan lokal pengguna ke pekerjaanmu atau membatalkannya.

Jika bukti di luar repo diperlukan untuk menjawab sesuatu, tandai **belum terverifikasi**. Cukup sebutkan informasi nonrahasia yang diperlukan; jangan mengarang isi server atau meminta password/private key.

## 3. Urutan membaca

### A. Kenali checkout dan aturan

Baca `AGENTS.md`, kemudian periksa branch aktif, status lokal, dan commit. Contoh perintah baca:

```bash
git branch --show-current
git status --short
git log -1 --oneline
```

Periksa `package.json`, `app.json`, `app.config.ts`, `eas.json`, `firebase.json`, `.env.example`, dan `tsconfig.json`. Jangan menjalankan perintah yang tertulis di dokumentasi hanya karena kamu membacanya.

### B. Baca rujukan utama

1. [docs/README.md](README.md): indeks dan pembagian dokumen terkini versus historis.
2. [docs/arsitektur.md](arsitektur.md): stack, folder, provider, route, pemilik state.
3. [docs/database-firestore.md](database-firestore.md): koleksi, field, relasi, ID, query, invariannya.
4. [docs/firebase-dan-setup.md](firebase-dan-setup.md): Auth/Firestore/Rules, env, Metro/APK, hak layanan, batas skrip.
5. [docs/integrasi-dan-alur.md](integrasi-dan-alur.md): alur dari tindakan pengguna sampai hasil data/perangkat.
6. [docs/kondisi-proyek.md](kondisi-proyek.md): temuan terbuka, preferensi kerja, dan batas bukti.

Pelengkap untuk memahami relasi secara visual: [visualisasi database](visualisasi-database.md), dengan lima gambar dan tabel relasi berdasarkan kode.

### C. Pahami perkembangan tugas

Baca [Sprint 1 umum](sprint-1.md), [Sprint 2 umum](sprint-2.md), dan [Sprint 3 umum](sprint-3.md). Ketiganya menjelaskan tugas seluruh kelompok, bukan hanya Caesar.

Catatan [Sprint 1 Caesar](sprint-1-caesar.md), [Sprint 2 Caesar](sprint-2-caesar.md), dan [Sprint 3 Caesar](sprint-3-caesar.md) digunakan untuk menelusuri kontribusi/history. Jangan menyalin kontrak awal suatu branch menjadi pernyataan kondisi final main jika pembaca/penulis kode sekarang berbeda.

### D. Cocokkan dokumentasi dengan source aktif

Jangan cukup membaca nama file. Telusuri route yang benar-benar dipanggil sampai fungsi service, field, serta Rules. Kamu tidak perlu menyalin seluruh isi model JSON atau membaca semua fixture hanya untuk menjelaskan aplikasi.

## 4. Gambaran stack dan struktur

Pada snapshot ini: Expo SDK 58, React Native 0.88.1, React 19.3.0, TypeScript strict, Expo Router, Firebase JS SDK 12.10.0, AsyncStorage, expo-location, expo-camera, react-native-maps, SVG/QR, dan expo-notifications.

Route berada di `src/app`. Komponen pada `src/components`; state bersama pada `src/context`; operasi data/perangkat pada `src/services`; helper pada `src/utils`; fitur asisten dan pengelolaan lab juga ada di `features`.

Provider root berurutan: Auth → App adapter → Notification → Attendance → Asisten → navigator/listener. `AppContext.login` adalah adapter lama yang sudah no-op, bukan API login yang dipakai form Firebase.

Navigasi praktikan: Home, Riwayat, Presensi, Maps, Akun. Asisten: Home, Kelas, Izin, Maps, Akun. Izin praktikan melalui detail sesi, bukan tab Izin asisten. `explore` adalah nama route Riwayat. Ada dua jalur detail asisten yang harus ditelusuri pemanggilnya.

Tidak ditemukan server aplikasi/Cloud Functions aktif atau endpoint AI pengajar dalam runtime yang dirangkai repo. Jangan menggambar backend hipotetis seolah sudah di-deploy.

## 5. Peta perkembangan sprint dan kontribusi

| Sprint | Tujuan umum | Bagian Caesar |
| --- | --- | --- |
| 1 | UI, identitas dummy, jadwal/detail, buka/tutup sesi, presensi/rekap/riwayat lokal. Klarifikasi tugas membolehkan dummy kedua peran belum selaras. | SRS-05/06: presensi dengan modal, waktu, anti-duplikasi state, Riwayat sendiri. |
| 2 | Firebase Auth dan Firestore, CRUD, sinkronisasi real-time, izin, AI pendukung, keputusan asisten, Rules. | SRS-05/06 dan 18–21: presensi/riwayat cloud, pengajuan/status izin, keamanan UID, loading/empty/error. |
| 3 | Lokasi/radius, lab, Maps/aktivitas, push, QR opsional. | SRS-26–31: halaman Presensi, GPS/radius, validasi, feedback perangkat, receiver push, scanner QR. |

Pada Sprint 3 Dinda memegang SRS-22–25 dan Elza SRS-32–37. Receiver notifikasi Caesar tidak sama dengan sender event Elza; scanner QR praktikan tidak sama dengan builder QR asisten.

## 6. Hubungan data yang wajib dipahami

```text
Auth UID --> users/{UID}
                 |
                NIM --> roster classes --> cocokkan akun --> UID peserta sesi
                                                             |
                                                sessions/{sessionId}
                                                     |       |
                                                   labId   participantIds
                                                     |
                                                labs/{labId}
                                                     |
                                         titik/radius untuk GPS presensi

Pasangan sessionId + UID --> attendance ATAU permissionRequests
                                       |
                                Ringkasan sesi dan waktu

Event asisten --> notifications/{id}.toUserId
Profil pengguna --> expoPushTokens untuk infrastruktur remote push
```

Koleksi utama aktif: `users`, `classes`, `sessions`, `attendance`, `permissionRequests`, `labs`, `notifications`; master mata kuliah masih menggunakan dua jalur `courses` dan `matkul`.

Ingat hal-hal ini:

- UID adalah identitas Auth/kepemilikan; NIM string untuk pencarian, bukan pengganti UID.
- `participantIds` berisi UID. Menambahkan NIM ke roster belum pasti memasukkan akun ke sesi.
- ID presensi/izin memakai `${sessionId}_${uid}` untuk pasangan yang sama.
- Transaksi memeriksa sesi, presensi dan izin; presensi lokasi juga membaca lab.
- `checkedInAt`/waktu pengajuan memakai waktu server; posisi GPS membawa waktu perangkat; notifikasi kegiatan saat ini memakai number `Date.now()`.
- Ringkasan sesi disimpan pada record supaya riwayat masih dapat ditampilkan; bukan cascade atau sinkronisasi dua arah.
- `status` keputusan izin terpisah dari `ai.status`. AI tidak menerima/menolak izin.
- Izin tidak memerlukan GPS. Dokumen izin yang sudah ditolak masih memblokir presensi pada alur sekarang; tidak ada penarikan otomatis.
- Rules di Git tidak membuktikan Rules sudah dipublikasikan. Query harus sesuai otorisasi, bukan berharap Rules memfilter semua data setelah query.

## 7. Titik source yang perlu dibaca

| Topik | File |
| --- | --- |
| Root/navigasi | `src/app/_layout.tsx`, layout tabs/asisten, `app-tabs.tsx`, `app-tabs.web.tsx`. |
| Identitas | `src/context/auth-context.tsx`, `app-context.tsx`, `src/utils/roles.ts`, `src/lib/firebase.ts`. |
| Kelas/peserta | `src/lib/classes.ts`, halaman Kelas, `enrollment-service.ts`, `class-sync.ts`. |
| Sesi/rekap/izin asisten | `assistant-service.ts`, `features/asisten/AsistenContext.tsx`, form sesi, route detail/permissions. |
| Presensi/Riwayat/izin praktikan | `attendance-context.tsx`, `practitioner-service.ts`, `attendance-screen.tsx`, route explore/izin/detail. |
| Lokasi/radius | `device-location.ts`, `attendance-location.ts`, `use-session-lab.ts`. |
| Lab/Maps | `features/lab-management`, `use-labs.ts`, `lab-map.tsx`, `lab-map.web.tsx`, `lab-info-sheet.tsx`, `lab-dummy-data.ts`. |
| QR | `features/asisten/components/SessionQRModal.tsx`, `attendance-qr-scanner.tsx`, parser pada `attendance-location.ts`. |
| Notifikasi | `notification-service.ts`, `notification-listener.tsx`, `notification-device.ts`, `push-registration.ts`, `notification-context.tsx`, `notification-routing.ts`. |
| AI | `src/services/ai/classifier.ts`, `sentiment.ts`, metadata model bila diperlukan; jangan dump bobot model. |
| Server policy lokal | `firestore.rules`, `firebase.json`. Jangan deploy. |

## 8. Temuan yang tidak boleh dilupakan atau dianggap selesai

Baca bukti lebih lengkap dan ID K01–K15 pada Kondisi proyek. Pokoknya:

1. Asisten menyimpan `radiusM`; validator/Rules membaca `attendanceRadiusMeters`, lalu radius lab. Radius yang dipilih belum pasti efektif.
2. Payload QR penampil asisten berbeda dari parser yang benar-benar dipanggil Presensi. Scanner alternatif bukan bukti alur sudah cocok.
3. Aktivitas popup Maps masih contoh lokal, bukan jadwal real-time Firestore.
4. Event notifikasi menulis Firestore dan receiver membuat notifikasi lokal; belum ada sender remote pada jalur itu. Token/receiver native tidak membuktikan pengiriman saat aplikasi mati.
5. Jenis/payload lokal berbeda dari router push, dan terdapat dua handler foreground.
6. File Rules mempunyai definisi fungsi/blok lab duplikat. Jangan menyatakan aturan server sudah valid/deployed tanpa bukti.
7. `isAsisten()` tidak mensyaratkan `approvalStatus: approved`; peran yang bisa diperbarui client serta hak mata kuliah perlu review otorisasi. Halaman pending bukan benteng server.
8. UI Ubah NIM bertentangan dengan Rules yang membekukan NIM terisi. Format baru 14 angka juga berbeda dari dukungan legacy.
9. AI adalah model lokal + kata kunci, bukan API pengajar. Label sentimen bukan keputusan izin.
10. Label status berdasarkan jam dapat berbeda dari status dokumen open yang diwajibkan transaksi. Sinkronisasi status bergantung client asisten.
11. Home mempunyai filter minggu/status/timestamp; error beberapa listener masih ke console. Profil bukan listener role/persetujuan kontinu.
12. `courses` dan `matkul`/`matkul_diampu` belum satu kontrak; penghapusan relasi/retensi lokasi juga bukan otomatis diselesaikan Firestore.

Temuan ini hasil pembacaan source, bukan izin untuk langsung membetulkannya. Jika HEAD berbeda, periksa apakah temuan masih berlaku.

## 9. Batas layanan dan cara bekerja yang disukai

Firebase config menunjuk project aplikasi; EAS project menunjuk hak build/layanan Expo. Mengisi env Dinda tidak memberi izin build pada akun Expo lain. APK development bersama memuat source Metro laptop yang dihubungkan, bukan otomatis merge fitur ke APK asli atau main.

Jika nanti pengguna meminta pengujian, prioritaskan web dengan proyek/akun yang ada. HP diperlukan untuk Maps native dan pembuktian GPS/kamera/push. Tidak otomatis membuat data demo/emulator. Jika nanti diminta implementasi, gunakan branch baru, commit sesuai permintaan, dan jangan push tanpa izin.

Tidak boleh menjalankan `scripts/audit-session-participants.mjs`, `scripts/backfill-user-roles.mjs`, reset-project, seed, atau fixture hanya untuk memahami. Beberapa skrip membaca kredensial CLI dan dapat mengakses/menulis Firebase tim meski namanya tampak seperti utilitas lokal. Jangan menampilkan nilai rahasianya.

`belajar/` adalah catatan pribadi yang di-ignore. `docs` adalah dokumentasi bersama. Perubahan `.gitignore` dan folder `ai/` yang belum dilacak bisa milik pengguna; jangan hapus/stage secara massal.

## 10. Hasil jawaban yang saya inginkan setelah kamu membaca

Sampaikan dalam Bahasa Indonesia:

1. **Snapshot yang dibaca:** branch/commit dan apakah ada perubahan lokal; tanpa membocorkan secret.
2. **Gambaran proyek:** pengguna, tujuan, stack, susunan route/provider/service, dan perbedaan per sprint.
3. **Hubungan database:** UID–NIM–kelas–sesi–lab–presensi/izin–notifikasi, dengan diagram teks ringkas.
4. **Alur utama:** login, kelas/peserta, sesi, presensi lokasi/QR, Riwayat, izin/AI/keputusan, Maps, serta dua mekanisme notifikasi.
5. **Kontribusi Caesar dan batas tim:** receiver bukan sender, scanner bukan builder, dan pekerjaan lab/Maps terpisah.
6. **Kondisi nyata:** fitur yang ditemukan, ketidaksesuaian yang masih berlaku dengan file buktinya, serta hal yang belum dapat diverifikasi dari repo.
7. **Penegasan tindakan:** tidak ada file, Git, database, kredensial, atau deployment yang diubah/dijalankan. Tunggu arahan berikutnya.

Jangan menyatakan “semua sudah benar”, “sudah dites di HP”, “sudah sinkron di produksi”, atau “Rules sudah aktif” tanpa bukti. Kalau hanya membaca, sebut sebagai analisis statis. Tujuan tahap ini adalah mempunyai pemahaman bersama yang akurat sebelum menentukan pekerjaan berikutnya.
