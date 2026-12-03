# Arsitektur dan Peta Kode Hadirin

Snapshot: `main` `1bd53d7`, 26 November 2026. Ini rujukan struktur **saat ini**, bukan instruksi implementasi. Mulai dari [indeks dokumentasi](README.md); status integrasi ada pada [Kondisi proyek](kondisi-proyek.md).

## 1. Tujuan dan batas sistem

Hadirin adalah aplikasi praktikum untuk praktikan dan asisten. Fitur utamanya akun/peran, kelas/peserta, jadwal/sesi, presensi, riwayat, pengajuan/pemeriksaan izin, laboratorium, Maps, QR, dan notifikasi.

Frontend berkomunikasi langsung dengan Firebase melalui SDK client. Tidak ditemukan server aplikasi aktif, Cloud Functions, atau API AI pengajar sebagai bagian runtime yang dirangkai dalam repo ini. Jangan menggambar layanan tersebut sebagai komponen yang sudah berjalan.

| Bagian | Stack pada snapshot |
| --- | --- |
| Bahasa | TypeScript dengan pemeriksaan strict. |
| Framework | Expo `~58.0.26`, React Native `0.88.1`, React `19.3.0`. |
| Navigasi | Expo Router `~58.0.32`, route di `src/app`. |
| Akun/database | Firebase JS SDK `12.10.0`, Authentication, Cloud Firestore. |
| State | Context, hooks, state lokal, reducer asisten. Tidak menggunakan Redux. |
| Persistensi perangkat | AsyncStorage untuk Auth/peran aktif dan registrasi token. |
| Tampilan | Komponen React Native, StyleSheet/Flexbox, ikon, safe-area. |
| Lokasi/kamera | `expo-location`, `expo-camera`. |
| Peta | `react-native-maps`, versi native dan fallback web. |
| QR/push | `react-native-qrcode-svg`, `expo-notifications`. |

Versi ini inventaris, bukan rekomendasi menaikkan/menurunkan dependensi. Untuk perubahan Expo, ikuti docs yang cocok dengan versi package sebagaimana diwajibkan `AGENTS.md`.

## 2. Pemisahan lapisan

```text
Route/halaman src/app
          |
Komponen UI src/components + features
          |
Context/hook: identitas, listener, state proses
          |
Service: transaksi, CRUD, perangkat, klasifikasi
          |
    +-----+------------------+----------------+
    |                        |                |
Firebase Auth/Firestore   GPS/kamera/push   Model lokal
    |
Rules server menentukan request client diterima/ditolak
```

Route bukan tempat seluruh aturan bisnis. Contohnya tombol presensi memanggil context/service; keanggotaan dan duplikasi tetap dicek di transaksi meskipun UI sudah menonaktifkan tombol.

## 3. Struktur folder yang relevan

| Lokasi | Tanggung jawab |
| --- | --- |
| `src/app` | Route Expo Router dan layout navigasi. File non-route sebaiknya tidak ditaruh di sini. |
| `src/components` | UI bersama, Presensi, Maps, modal, notifikasi, state kosong/error. |
| `src/context` | Auth, adapter identitas, langganan data praktikan, receiver notifikasi. |
| `src/services` | Operasi praktikan/asisten, enrollment/sinkronisasi kelas, perangkat, notifikasi. |
| `src/services/ai` | Classifier, algoritme sentimen, model JSON aktif. |
| `src/hooks` | Hook peran, tema, pembacaan lab dan kondisi perangkat/data. |
| `src/lib` | Inisialisasi Firebase dan akses data kelas/mata kuliah. |
| `src/types`, `src/utils` | Kontrak TypeScript dan validasi/pemformatan/perhitungan. |
| `features/asisten` | Reducer/context asisten, form sesi, modal keputusan/QR, layar jadwal pendukung. |
| `features/lab-management` | UI, form, validasi, service CRUD laboratorium. |
| `tests` | Sumber tes unit, Rules, dan UI/fixture terisolasi; bukan data produksi. |
| `scripts` | Utilitas pengembangan/administrasi. Sebagian mengakses server; jangan dijalankan hanya untuk membaca proyek. |
| `assets` | Gambar, ikon, font/aset native. |
| `docs` | Dokumentasi tim. |
| `belajar` | Catatan pribadi lokal, di-ignore; tidak wajib tersedia pada clone anggota lain. |

Folder `ai/` yang terlihat lokal dapat belum dilacak Git. Sumber AI aplikasi yang harus diperiksa adalah `src/services/ai`, bukan menganggap semua artefak lokal ikut di-push.

## 4. Urutan provider di root

Root [src/app/_layout.tsx](../src/app/_layout.tsx) memuat tema/font/splash, kemudian:

```text
AuthProvider
  AppProvider
    NotificationProvider
      AttendanceProvider
        AsistenProvider
          RootNavigator + NotificationListener
```

| Provider | Yang disediakan dan catatan |
| --- | --- |
| Auth | `firebaseUser`, `profile`, loading, register/login/logout, penyimpanan NIM. Profil diambil lewat `getDoc`, bukan listener profil kontinu. |
| App | Adapter `currentUser` dari profil Firebase untuk komponen lama. `login` di adapter sudah deprecated/no-op; jangan menggunakannya untuk login baru. |
| Notification | Status receiver native, izin/token, pesan diterima, navigasi ketika notifikasi ditekan. |
| Attendance | Listener sesi/presensi/izin milik UID praktikan, status cache/error/loading, wrapper service. |
| Asisten | State daftar sesi, CRUD/kontrol sesi, dan pemrosesan AI ketika role aktif asisten. |

`AttendanceProvider` me-remount subtree saat UID/retry berubah untuk melepaskan data akun lama dan listener gagal. Ada konsekuensi state layar dapat diinisialisasi ulang. NotificationProvider berada di atasnya agar tidak bergantung pada remount tersebut.

## 5. Route dan akses

| Route/file | Isi dan penjaga UI |
| --- | --- |
| `/` | Mengalihkan ke login, pending, atau Home berdasarkan profil. |
| `/login`, `/daftar` | Form Auth dan pilihan peran. |
| `/pending` | Informasi akun asisten sedang ditinjau; bukan panel admin. |
| `/home` | Beranda praktikan; peran asisten menampilkan `AsistenHome`. |
| `/kelas` | Pengelolaan kelas/peserta untuk asisten. |
| `/permissions` | Pemeriksaan izin asisten; route berada di grup tabs. |
| `/explore` | Label UI **Riwayat**, catatan praktikan dan izin. |
| `/presensi` | Halaman presensi praktikan, menerima parameter `sessionId`. |
| `/maps` | Peta untuk pengguna login. |
| `/profil` | Label UI **Akun**, identitas, NIM, Notifikasi, logout, akses kelola lab. |
| `/detail-sesi?id=ID` | Detail pertemuan, rekap/kontrol asisten atau tindakan praktikan. |
| `/izin` | Form pengajuan praktikan; berada di stack, bukan tab praktikan. |
| `/lab-management` | Halaman asisten menuju fitur CRUD lab. |
| Grup `(asisten)/sessions/[sessionId]` | Detail/kontrol sesi pendukung dengan context asisten. |

Folder dalam tanda kurung adalah grup navigasi; namanya tidak harus muncul sebagai segmen URL. Dua jalur detail asisten masih ada. Jangan menghapus salah satunya tanpa memeriksa pemanggil dan parameter yang dipakai.

Tab praktikan: **Home, Riwayat, Presensi, Maps, Akun**. Tab asisten: **Home, Kelas, Izin, Maps, Akun**. Implementasi HP dan web masing-masing berada di `app-tabs.tsx` serta `app-tabs.web.tsx`.

Guard UI membantu navigasi, tetapi tidak menggantikan kewenangan pada Rules. Khusus akun pending, ada perbedaan antara pembatasan layar dan fungsi Rules yang perlu ditinjau.

## 6. Pemilik state dan sumber data

| State | Sumber kebenaran | Lokasi sementara |
| --- | --- | --- |
| Akun login | Firebase Auth. | AuthContext dan persistensi SDK. |
| Peran yang dimiliki | Profil `users`; role aktif dipilih saat login. | AuthContext dan AsyncStorage peran aktif. |
| Kelas/peserta/sesi | Firestore. | Listener layar/context. |
| Kehadiran/izin | Dokumen Firestore setelah commit. | AttendanceContext atau listener asisten. |
| Status sesi tampilan | Fungsi waktu + status dokumen. | Perhitungan UI; belum selalu sama dengan field status server. |
| Posisi presensi | Pembacaan perangkat saat pemeriksaan/submit. | State halaman; bukan lokasi latar belakang permanen. |
| Data lab | Firestore `labs`. | Hook lab dan Maps. |
| Aktivitas popup Maps | Array contoh lokal pada snapshot ini. | `lab-dummy-data.ts`. |
| Hasil klasifikasi | Classifier lokal lalu disimpan pada izin. | `ai` di dokumen izin. |

File dummy Sprint 1 masih ada, tetapi jangan menyimpulkan seluruh fitur sekarang dummy. Sebaliknya, jangan menganggap seluruh tampilan berasal dari Firestore: popup kegiatan lab memang masih memakai contoh.

## 7. Titik masuk service yang penting

| Tujuan membaca kode | File/fungsi |
| --- | --- |
| Identitas/peran/login | [auth-context.tsx](../src/context/auth-context.tsx), `fetchProfile`, `register`, `login`, `logout`. |
| Daftar sesi sendiri | [attendance-context.tsx](../src/context/attendance-context.tsx), `useOwnCollection`. |
| Tulis presensi/izin | [practitioner-service.ts](../src/services/practitioner-service.ts), `recordParticipation`. |
| CRUD/rekap/AI/keputusan | [assistant-service.ts](../src/services/assistant-service.ts). |
| NIM → akun → sesi | [enrollment-service.ts](../src/services/enrollment-service.ts), [class-sync.ts](../src/services/class-sync.ts). |
| Lab/validasi lokasi | [lab service CRUD](../features/lab-management/lab-service.ts), [attendance-location.ts](../src/utils/attendance-location.ts). |
| Event kegiatan | [notification-service.ts](../src/services/notification-service.ts), `notifyUsers`. |
| Receiver native | [notification-device.ts](../src/services/notification-device.ts), [notification-context.tsx](../src/context/notification-context.tsx). |

## 8. Bagian yang tidak boleh diasumsikan sudah tersedia

Tidak ada bukti pada kode ini bahwa deployment Rules terbaru berhasil, seluruh akun pending aman di server, API AI pengajar aktif, popup Maps memakai sesi nyata, QR antarperan cocok, atau remote push pasti diterima saat aplikasi ditutup. Rincian dan bukti per temuan ada pada [Kondisi proyek](kondisi-proyek.md).

Untuk perubahan berikutnya, baca kebutuhan pengguna lebih dahulu. Peta kode ini bukan izin untuk refactor, menghapus komponen, menjalankan migrasi, atau mengubah Firebase.
