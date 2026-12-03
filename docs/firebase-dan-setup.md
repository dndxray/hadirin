# Firebase, Keamanan, dan Cara Menjalankan

Acuan: `main` `1bd53d7`, 26 November 2026. Dokumen ini menjelaskan konfigurasi dan batas kewenangan, bukan izin untuk mengubah layanan tim. Skema ada pada [Database Firestore](database-firestore.md); temuan belum selesai ada pada [Kondisi proyek](kondisi-proyek.md).

## 1. Empat hal yang sering tertukar

```text
APK development dari tim
       | menyediakan modul native lokasi/kamera/peta/notifikasi
       |
Metro pada laptop --> JavaScript dari checkout/branch laptop
       |
       +-----------> Firebase Auth dan Firestore project tim
       |             akun serta data bersama
       |
       +-----------> layanan peta / Expo push / FCM atau APNs
                     memerlukan konfigurasi masing-masing
```

| Hal | Untuk apa | Tidak otomatis memberi |
| --- | --- | --- |
| GitHub/branch | Menyimpan dan menggabungkan source. | Hak Firebase atau EAS. |
| Expo/EAS | Mengelola build, signing, identitas aplikasi, layanan Expo. | Akses seluruh data Firestore. |
| Firebase client config | Menunjuk Auth/Firestore project aplikasi. | Hak admin, izin mengubah Rules, atau hak build EAS. |
| Profil `users` dan Rules | Mengatur perilaku peran dan akses data aplikasi. | Keanggotaan organisasi Expo. |

Memakai APK development buatan Dinda tidak membuat kode laptop menjadi kode Dinda. APK memuat JavaScript dari Metro yang dihubungkan. Ini bukan merge Git dan tidak menulis ulang source APK asli. Panduan mekanisme tersebut ada pada [development builds Expo](https://docs.expo.dev/develop/development-builds/use-development-builds/).

## 2. Inisialisasi yang dipakai kode

[src/lib/firebase.ts](../src/lib/firebase.ts) membuat satu Firebase App, menyiapkan Auth, kemudian `getFirestore(app)`. Pada native, inisialisasi Auth baru menggunakan persistensi AsyncStorage. Pada web memakai Auth web SDK.

Tidak ada service-account key yang diperlukan untuk login client biasa. Auth memeriksa kredensial pengguna; Firestore kemudian menerima request dengan identitas login tersebut dan memeriksa Rules.

Profil Firestore dibaca berdasarkan UID Auth. `onAuthStateChanged` memulihkan identitas login, tetapi profil diambil dengan `getDoc`. Perubahan role/persetujuan di server tidak dijanjikan langsung memperbarui profile context tanpa pembacaan ulang.

## 3. Variabel environment

Gunakan [.env.example](../.env.example) sebagai daftar nama, bukan sumber nilai asli.

| Variabel | Fungsi |
| --- | --- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | API key konfigurasi Firebase client, bukan private admin key. |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Domain Auth project. |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | ID project Firebase tempat Auth/Firestore dihubungkan. |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | ID registrasi aplikasi Firebase. |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Nama bucket konfigurasi; bukan bukti fitur upload sudah dibuat. |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | ID sender pada konfigurasi Firebase; bukan layanan pengiriman push yang otomatis berjalan. |
| `GOOGLE_SERVICES_JSON` | Path file konfigurasi native Android atau file environment EAS, dibaca `app.config.ts` jika tersedia. |
| `EXPO_PUBLIC_FIREBASE_EMULATORS` | Opt-in pengujian terisolasi; untuk Firebase tim jangan diaktifkan. |
| `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` | Host pengujian lokal ketika opt-in aktif; bukan alamat server tim. |

Nilai client biasanya diisi pada `.env.local`, yang tidak dilacak Git. `.env` juga di-ignore. Jika keduanya ada, periksa sumber env yang efektif; jangan menimpa file pengguna hanya untuk menyeragamkan namanya. Setelah mengganti env, restart Metro dan bersihkan cache bila perlu.

`EXPO_PUBLIC_*` dapat masuk ke bundle client. Jangan memasukkan password akun, private key AI, FCM service-account key, refresh token, atau kredensial admin. Kunci keamanan data tetap otorisasi server; menyembunyikan client config bukan pengganti Rules.

Dokumentasi ini tidak menyalin nilai `.env.local`, tidak memastikan project server yang aktif, dan tidak memerlukan kredensial rahasia pengguna.

## 4. Autentikasi dan peran

Registrasi membuat akun Auth kemudian profil `users/{uid}`. Jika pembuatan profil gagal, kode mencoba menghapus akun Auth yang baru dibuat sebagai kompensasi. Penambahan role pada email yang sudah ada memerlukan password akun dan pembaruan profil.

| Kondisi | Perilaku UI saat ini |
| --- | --- |
| Belum login | Login/Daftar. |
| Pemulihan Auth | Loading sebelum navigasi. |
| Login praktikan | Home dan tab praktikan. |
| Login asisten `pending` | Halaman menunggu peninjauan. |
| Login asisten yang dapat memakai menu | Home dan tab asisten. |

Peran aktif di perangkat berbeda dari hak yang dimiliki profil. `roles` mendukung lebih dari satu peran; fungsi pembantu juga mempertahankan dukungan `role` lama.

**Batas keamanan:** Rules `isAsisten()` pada snapshot hanya memeriksa role, tidak mensyaratkan persetujuan `approved`. Pembatasan halaman pending belum melindungi seluruh request langsung. Pengelolaan peran/persetujuan memerlukan keputusan otorisasi yang tepercaya; jangan menyebut pengguna bisa menyetujui dirinya sendiri sebagai alur yang benar.

Tidak ditemukan panel admin persetujuan lengkap pada route aktif. Klaim “asisten didaftarkan admin/whitelist” dari percakapan lama harus dicocokkan lagi dengan kode, bukan dianggap implementasi sudah ada.

## 5. Rules yang ada di repository

[firestore.rules](../firestore.rules) adalah sumber aturan lokal; [firebase.json](../firebase.json) menunjuk file tersebut untuk deployment yang dipilih pengelola. Merge/pull/push Git tidak memublikasikan Rules.

| Data | Pembatasan yang terlihat pada file |
| --- | --- |
| `users` | Pemilik membaca profil sendiri; asisten membaca profil peserta. Update pemilik mempertahankan `role` dan membekukan NIM yang sudah terisi. |
| `classes`, `courses`, `matkul` | Baca bagi akun login; mutasi asisten. Penugasan mata kuliah di UI belum otomatis ditegakkan pada setiap mutasi server. |
| `sessions` | Asisten membaca/mutasi; praktikan membaca sesi yang memuat UID-nya. |
| `labs` | Baca login, mutasi asisten dan validasi data lab; terdapat blok/fungsi duplikat yang perlu direview. |
| `attendance` | Praktikan membuat record sendiri, peserta, status open, waktu server, ringkasan dan bukti lokasi valid; tidak boleh update/delete. |
| `permissionRequests` | Praktikan membuat pengajuan sendiri, status pending, tanpa presensi pasangan; AI/keputusan hanya asisten pada field yang dibatasi. |
| `notifications` | Penerima membaca/mengubah field baca; asisten membuat. Validasi penerima terkait event masih terbatas. |

Matriks itu menjelaskan kode, bukan sertifikasi keamanan. Misalnya, role pending dan aturan update `roles` perlu pengetatan; duplikasi `validLab`/`match labs` perlu konsolidasi serta validasi compiler. Rules aktif di Console belum diverifikasi pada kegiatan dokumentasi ini.

Query harus cocok dengan otorisasi. Meminta semua data kemudian memfilter UI tidak sama dengan query `practitionerId == UID`. Prinsip pemeriksaan server dijelaskan pada [kondisi Firestore Security Rules](https://firebase.google.com/docs/firestore/security/rules-conditions).

**Jangan memperbaiki `permission-denied` dengan mengizinkan seluruh baca/tulis.** Sebelum menyimpulkan penyebab, cocokkan identitas Auth, profil/peran, query, relasi peserta, payload, project, dan Rules yang benar-benar aktif.

## 6. Menjalankan kode untuk pengujian manual

Tahap membaca proyek tidak perlu menjalankan server. Jika pengguna meminta tes, mulai dari web dengan konfigurasi dan akun yang sudah ada:

```bash
npm install
npx expo start --web --clear
```

Jangan otomatis membuat akun demo, menambah dokumen, atau menyalakan emulator. Saat memakai env Firebase tim, tindakan aplikasi seperti daftar, CRUD, presensi, dan izin benar-benar dapat menulis data tim.

Untuk HP dengan **development build yang cocok dengan main terbaru**:

```bash
npx expo start --dev-client --tunnel --clear
```

Scan QR Metro menggunakan kamera/QR reader dan buka Hadirin, bukan Expo Go. Biarkan terminal hidup. Tunnel membantu bila jaringan lokal terhalang, tetapi tetap bergantung koneksi internet/layanan tunnel; bukan jaminan seluruh request Firebase akan lolos.

APK preview biasanya berjalan mandiri dengan bundle yang dibangun saat itu; bukan development client untuk menerima kode laptop. `eas.json` membedakan `development` (`developmentClient: true`), `preview`, dan `production`.

## 7. Kapan harus build ulang?

JavaScript/TypeScript yang berubah dapat dimuat Metro selama modul native yang dibutuhkan sudah ada pada APK. Penambahan/perubahan modul atau konfigurasi native memerlukan build baru. Restart Metro, pull Git, atau mengisi env Firebase client tidak menambahkan modul native ke APK lama.

Pada snapshot ini ada lokasi, kamera, notifikasi, Maps, dan SVG. Cocokkan dependency serta konfigurasi build, bukan hanya nama APK. `app.json` juga masih memiliki deklarasi plugin lokasi/kamera ganda; ini perlu review konfigurasi, tidak diperbaiki dalam dokumentasi.

Android package di repo adalah `com.dindaisyrn.hadirin`. Identitas EAS ada pada `extra.eas.projectId`; akses build tetap bergantung akun yang memiliki hak terhadap project itu. Pengguna bisa memakai APK bersama walaupun tidak memiliki izin membuat build pada project Expo tim.

Tidak ada build cloud, publish update, atau deployment Rules yang diperlukan hanya untuk memahami kode. Pemilik layanan yang berwenang melakukan operasi tersebut setelah diminta.

## 8. Memisahkan masalah jaringan dan masalah data

| Gejala | Lapisan yang diperiksa terlebih dahulu |
| --- | --- |
| QR Metro belum tersedia/server berhenti | Terminal, dependency, Metro, koneksi tunnel. |
| HP gagal menghubungi dev server | URL QR terbaru, mode development client, jalur LAN/tunnel, koneksi HP/laptop. |
| JavaScript bundled tetapi native module tidak ditemukan | Kesesuaian APK/modul native, bukan menambah akun Firestore. |
| Login ditolak | Pesan Firebase Auth, input, provider Email/Password, koneksi Auth. |
| Login berhasil tetapi Firestore `permission-denied` | Project, UID/profil/peran, query, peserta, payload, Rules. |
| Praktikan tidak melihat sesi tanpa error | UID di `participantIds`, pemetaan NIM, filter minggu/status/timestamp Home. |
| Lab sesi belum diatur | `labId`, bukan tulisan `room` atau tombol GPS. |
| GPS akurat tetapi presensi ditolak | Status tersimpan, radius efektif, waktu posisi, record/izin sebelumnya, Rules. |
| Maps web tidak menampilkan peta | Fallback web memang hanya penjelasan; uji native untuk peta interaktif. |
| EAS Entity Not Authorized | Hak akun Expo/EAS; mengganti Firebase env tidak memberi hak tersebut. |

Error WebSocket/tunnel tidak boleh otomatis disebut kesalahan kode presensi. Sebaliknya `permission-denied` tidak otomatis selesai dengan mengganti Wi-Fi ke private.

## 9. Perintah pemeriksaan dan batas efek samping

```bash
npx tsc --noEmit
npx expo lint
npm run test:unit
```

Unit test menggunakan sumber pengujian lokal; tes unit perangkat tidak membuktikan GPS/kamera/push fisik bekerja. `test:rules` dan `test:sprint3:web` menggunakan infrastruktur fixture terisolasi; jangan menjalankannya otomatis sebagai bagian onboarding atau mengarahkannya ke Firebase tim.

`firebase.json` menyimpan konfigurasi emulator untuk kebutuhan tes, tetapi pengguna memilih **web terlebih dahulu**, bukan emulator sebagai alur default.

**Skrip yang tidak boleh dijalankan sembarangan:**

- `scripts/audit-session-participants.mjs` dapat mengakses Firestore tim memakai kredensial Firebase CLI dan mempunyai mode penerapan.
- `scripts/backfill-user-roles.mjs` dapat memperbarui `roles`/status persetujuan; dry-run pun dapat membaca server dan kredensial.
- `scripts/reset-project.js` memindahkan/mengubah struktur aplikasi; bukan cara menjalankan Hadirin.
- Fungsi seed pada service dan fixture tes dapat membuat/menghapus data. Keberadaan file bukan otorisasi eksekusi.

Jangan membaca file kredensial CLI, membuka secret, atau menjalankan migrasi demi tahap “memahami dulu”. Bila pemeriksaan runtime memerlukan akun/otorisasi baru, nyatakan kebutuhan secara spesifik kepada pengguna.
