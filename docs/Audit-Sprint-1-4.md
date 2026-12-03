# Audit integrasi Hadirin Sprint 1–4

**Audit ulang | 1 Desember 2026, WIB**

**Pembaruan 2 Desember 2026.** [Bagian 30](#30-pembaruan-audit-2-desember-2026) mencatat timeout lokasi di Chrome, bentrok jadwal, dan rancangan lab bersama untuk dikerjakan tim. Angka dan status pada audit 1 Desember memakai baseline `3576ded`. Temuan lama perlu dicocokkan dengan `main` saat ini sebelum ditutup.

**Pembaruan 3 Desember 2026.** [Bagian 31](#31-perbaikan-dan-pengujian-ulang-3-desember-2026) mencatat perubahan kode, Rules presensi yang aktif, dan hasil uji ulang setelah presentasi.

## 1. Executive Summary

**Butuh perbaikan sebelum demo penuh.** Audit ulang memakai Firebase asli dan Midtrans Sandbox dengan data sintetis terisolasi. 26 akun demo autentikasi dan cocok dengan profil. Alur kelas uji mencatat penempatan, perpindahan, pembukaan sesi, izin, presensi satu kali, dan evaluasi denda Rp10.000. Checkout Snap, pemeriksaan pemilik dan kelanjutan order terbukti. Pembayaran simulator disinkronkan menjadi lunas lewat Status API resmi dan status presensi tetap late. Presensi di lab seed utama, Riwayat Bayar, dan dashboard Aslab menjadi penghambat demo penuh.

| Metrik | Jumlah aktual |
| --- | --- |
| SRS dan user story yang dipetakan | 74 SRS, 74 baris user story dari acuan proyek |
| Kriteria dan kasus penerimaan | 148 kriteria, 148 TC dengan ID unik (dua per SRS) |
| PASS | 92 |
| FAIL | 7 |
| PARTIAL | 0 |
| NOT IMPLEMENTED | 7 |
| BLOCKED | 22 |
| NOT TESTED | 5 |
| STATIC VERIFIED | 14 |
| NOT APPLICABLE | 1 |
| SRS dengan hasil campuran | 39 |
| Temuan terdaftar | 15 |
| Severity CRITICAL | 0 |
| Severity HIGH | 8 |
| Severity MEDIUM | 7 |
| Severity LOW | 0 |
| Severity INFORMATIONAL | 0 |

| Sprint | SRS | TC | PASS | FAIL | PARTIAL | BLOCKED | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 6 | 12 | 10 | 0 | 0 | 1 | Sebagian kriteria telah terbukti |
| 2 | 15 | 30 | 24 | 0 | 0 | 1 | Sebagian kriteria telah terbukti |
| 3 | 16 | 32 | 13 | 2 | 0 | 10 | Sebagian kriteria telah terbukti |
| 4 | 37 | 74 | 45 | 5 | 0 | 10 | Masih ada blocker demo |

| Role | SRS relevan | Kriteria PASS | Kriteria FAIL | Kriteria masih terbuka | Risiko utama |
| --- | --- | --- | --- | --- | --- |
| Praktikan | 41 | 52 | 4 | 26 | Lab seed dan riwayat bayar |
| Asprak | 30 | 42 | 0 | 17 | Waktu server, rekap/QR native |
| Aslab | 24 | 27 | 3 | 17 | Hapus lab dan dashboard |

Angka tiap role bisa beririsan. Satu hasil integrasi mendukung beberapa acceptance criteria. Unit dan pengulangan kasus tidak dihitung lagi pada angka 148. Coverage hasil runtime pada matriks 66,9% (99/148), pass rate kriteria yang punya hasil runtime 92,9%. Coverage meliputi bukti historis yang ditandai dan unit ketika kriteria setingkat komponen. Skor kualitas berbobot belum ditetapkan karena APK, push, webhook publik, performa perangkat, dan beberapa alur UI belum selesai.

## 2. Audit Scope

- Audit ulang 1 Desember 2026, WIB. Branch `main`, commit `3576dedf9f246da13ea5e3fb2f6f5f630f5465af`, versi aplikasi 1.0.0. GitHub `main` menunjuk commit sama saat diperiksa.
- Audit Sprint 1–4, role Praktikan, Asprak (label lama Asisten), dan Aslab. Acuan utama Sprint 4 adalah [pembagian kerja tim](./Hadirin-Pembagian-Sprint-4.md) dan [ringkasan keputusan](./sprint-4.md). SRS-45 mencakup pindah Praktikan dan Asprak. Sampel penempatan kelas B dipakai pada demo. Dokumen Sprint 1–3 menjadi acuan transisi. [Sprint 1](./sprint-1.md) · [Sprint 2](./sprint-2.md) · [Sprint 3](./sprint-3.md)
- Windows, Node.js 22, Chrome desktop dengan viewport perangkat, Firebase Auth dan Firestore `hadirin-sprint4`, backend Node di loopback, Midtrans Sandbox. Pengujian perangkat fisik, push delivery dan pengiriman webhook publik menunggu akses pada bagian 23.

## 3. Audit Methodology

- Cocokkan kriteria dokumentasi, source, commit historis, konfigurasi dan data aktif. Ambil bukti runtime SDK client dengan UID biasa. Admin SDK dipakai untuk menyiapkan fixture, memastikan data tersimpan dan membersihkan data sintetis.
- Gunakan worktree sementara untuk lint, TypeScript, unit dan skrip uji. Gunakan Expo web dari root saat Metro di worktree hanya menampilkan halaman fallback. Pengaturan backend browser diberikan lewat environment proses. Playwright menguji antarmuka browser dan Snap. Layanan pembayaran tetap pada Sandbox.
- Backend menjalankan handler produksi pada loopback dengan token Firebase asli dan akses dibatasi pada akun sintetis. Worker global tidak diaktifkan. Proses inbox dijalankan hanya bagi event uji yang dimiliki akun tanpa token perangkat untuk menghindari pengiriman ke akun asli.
- Tingkat bukti 1 = kebutuhan, 2 = source atau konfigurasi, 3 = unit atau screen, 4 = integrasi SDK/API nyata, 5 = rangkaian bisnis lengkap lintas role. Kolom bukti menyebut bukti langsung, komponen, atau historis. PASS selalu membutuhkan bukti runtime untuk kriteria terkait.
- Suite Rules dan runner browser lama memakai fixture emulator. Audit ulang ini memakai Firebase asli dan mencatat hasil suite emulator sebagai bukti historis. Lembar ini membedakan eksekusi browser/SDK dari evaluasi APK.

## 4. System Inventory

| Bagian | Implementasi dan peran |
| --- | --- |
| Frontend | Expo SDK 58, Expo Router, React 19.3, React Native 0.88.1 dan React Native Web. Tata letak tabs dan struktur role di `src/app`. |
| Praktikan | Login, Daftar, Beranda, Profil, Jadwal, Detail Sesi, Presensi, Riwayat Presensi, Izin, Riwayat Izin, Maps, Tagihan dan Detail Tagihan. |
| Asprak | Beranda, Kelas, Jadwal Asprak, Detail Sesi, kontrol sesi, rekap, perizinan, QR, profil dan layar pending. |
| Aslab | Laboratorium, Distribusi penempatan dan Akun. Route lama `lab-management` memakai komponen manajemen yang sama. |
| Identitas dan database | Firebase JS SDK 12.10.0, Firebase Admin SDK 14.x, Firebase Security Rules v2. Koleksi dan cakupan di bagian 15. |
| API | Node HTTP `/health`, `POST /api/attendance/process`, `POST /api/payments/checkout`, `GET /api/payments/status/:billId`, `POST /api/webhooks/midtrans`. |
| Eksternal | Midtrans Snap dan Status API Sandbox. Notifikasi menggunakan Expo Push di worker, dengan konfigurasi Firebase Android dan dependensi Firebase Messaging tersedia. Maps web memakai Leaflet dan tile OpenStreetMap. |
| AI | Klasifikasi alasan dari model lokal `model-edom.json` dengan fallback kata domain. Tidak ditemukan API AI eksternal pada jalur izin. |
| Jalur lokal lama | `AppContext` dan data dummy masih ada untuk state/kompatibilitas lama. State tersebut bukan bukti transaksi Firebase atau ketersediaan dashboard. |

[Dependensi](../package.json) · [Firebase client](../src/lib/firebase.ts) · [Backend](../backend/server.mjs) · [Model AI](../src/services/ai/classifier.ts)

## 5. Architecture Audit

```mermaid
flowchart LR
  U[Praktikan / Asprak / Aslab] --> App[Expo Router]
  App --> Auth[Firebase Auth]
  App -->|kueri role dan listener| FS[(Cloud Firestore)]
  App -->|Firebase ID token| API[Backend Node]
  API -->|Admin SDK dan transaksi| FS
  API -->|Snap dan Status API| MID[Midtrans Sandbox]
  MID -. webhook publik .-> API
  App -->|web checkout| MID
  FS -->|event| Worker[Worker notifikasi]
  Worker -->|inbox| FS
  Worker -->|token Expo| Expo[Expo Push]
  Expo -. delivery native .-> App
  App -->|koordinat dan peta| Geo[Lokasi perangkat / Maps]
  App --> AI[Classifier lokal]
```

Auth UID mengikat role profil dengan penempatan. Penempatan mengisi roster snapshot pada saat sesi dibuka. Presensi dan izin berbagi kunci pasangan sesi/UID. Evaluasi denda dipisahkan ke backend dan menggunakan waktu presensi server. Status pembayaran dipisahkan dari status kehadiran. Batas yang perlu ditutup ada di skema lab, validasi server, proses event saat restart, dan rute akses transaksi. [Rules](../firestore.rules) · [Service sesi](../src/services/assistant-service.ts) · [Evaluasi denda](../backend/src/attendance-processor.mjs)

## 6. Requirement Traceability Matrix

Dua acceptance criteria per SRS dirumuskan dari kebutuhan yang tercatat dan keadaan yang perlu dibuktikan. Status ringkas SRS bersifat PARTIAL jika kedua kriterianya berbeda. Kolom bukti memakai ID kasus eksekusi atau klasifikasi eksplisit untuk kriteria yang masih terbuka. Setiap alias historis merujuk pada audit awal commit yang sama.

| SRS ID | Sprint | User story | Role | Acceptance criteria A / B | File implementasi | Test case ID | Hasil | Bukti | Temuan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SRS-01 | 1 | Memilih sudut pandang praktikan atau asisten | Praktikan / Asprak | Pilih peran yang sesuai saat masuk<br>Profil, UID, dan peran demo cocok | [Konteks Auth](<../src/context/auth-context.tsx>) · [Login](<../src/app/login.tsx>) | TC-01A<br>TC-01B | PASS<br>TC-01A PASS<br>TC-01B PASS | WEB-AUTH-03 · WEB-AUTH-03 di lampiran 29.<br>LIVE-SEED · LIVE-SEED di lampiran 29. | BUG-013 |
| SRS-02 | 1 | Membaca jadwal dan detail praktikum | Praktikan / Asprak | Jadwal bisa dibuka<br>Detail menampilkan kelas, lab, waktu dan status sesi | [Jadwal](<../src/app/jadwalasisten.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-02A<br>TC-02B | PARTIAL<br>TC-02A PASS<br>TC-02B STATIC VERIFIED | WEB-ASPR-01 · WEB-ASPR-01 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-015 |
| SRS-03 | 1 | Asisten membuka dan menutup sesi | Asprak | Sesi tidak dapat dibuka sebelum mulai<br>Sesi dapat ditutup dan listener menerima status | [Service sesi](<../src/services/assistant-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-03A<br>TC-03B | PASS<br>TC-03A PASS<br>TC-03B PASS | LIVE-SESSION-01 · LIVE-SESSION-01 di lampiran 29.<br>LIVE-SESSION-03 · LIVE-SESSION-03 di lampiran 29. | BUG-002, BUG-008 |
| SRS-04 | 1 | Asisten melihat rekap kehadiran | Asprak | Rekap pemilik memuat presensi yang benar<br>Rekap panjang menampilkan waktu dan status lengkap di HP | [Service sesi](<../src/services/assistant-service.ts>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-04A<br>TC-04B | PARTIAL<br>TC-04A PASS<br>TC-04B BLOCKED | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | BUG-015 |
| SRS-05 | 1 | Praktikan mencatat kehadiran sekali | Praktikan | Presensi valid tersimpan dengan waktu server<br>Dua aksi bersamaan menghasilkan satu presensi | [Service presensi/izin](<../src/services/practitioner-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-05A<br>TC-05B | PASS<br>TC-05A PASS<br>TC-05B PASS | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29. | BUG-001, BUG-002 |
| SRS-06 | 1 | Praktikan melihat riwayat pribadi | Praktikan | Data presensi sendiri tersimpan dan dapat dibaca<br>Halaman riwayat dapat dicapai | [Riwayat Presensi](<../src/app/(tabs)/explore.tsx>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-06A<br>TC-06B | PASS<br>TC-06A PASS<br>TC-06B PASS | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>WEB-PRAK-01 · WEB-PRAK-01 di lampiran 29. | BUG-015 |
| SRS-07 | 2 | Registrasi, login, dan profil di Firebase | Semua | Registrasi Praktikan menghasilkan akun dan profil<br>Seluruh akun demo terautentikasi di Firebase | [Konteks Auth](<../src/context/auth-context.tsx>) · [Registrasi](<../src/app/daftar.tsx>) · [Firestore Rules](<../firestore.rules>) | TC-07A<br>TC-07B | PASS<br>TC-07A PASS<br>TC-07B PASS | WEB-AUTH-01 · WEB-AUTH-01 di lampiran 29.<br>LIVE-SEED · LIVE-SEED di lampiran 29. | BUG-013 |
| SRS-08 | 2 | Navigasi sesuai autentikasi dan peran | Semua | Pemilihan role yang salah ditolak<br>Route privat mengarahkan pengguna yang sudah logout | [Konteks Auth](<../src/context/auth-context.tsx>) · [Login](<../src/app/login.tsx>) | TC-08A<br>TC-08B | PASS<br>TC-08A PASS<br>TC-08B PASS | WEB-AUTH-03 · WEB-AUTH-03 di lampiran 29.<br>WEB-AUTH-02 · WEB-AUTH-02 di lampiran 29. | BUG-013 |
| SRS-09 | 2 | Profil dan logout | Semua | Profil dan identitas bertahan setelah reload<br>Logout memutus sesi antarmuka | [Profil](<../src/app/(tabs)/profil.tsx>) · [Konteks Auth](<../src/context/auth-context.tsx>) | TC-09A<br>TC-09B | PASS<br>TC-09A PASS<br>TC-09B PASS | WEB-AUTH-01 · WEB-AUTH-01 di lampiran 29.<br>WEB-AUTH-02 · WEB-AUTH-02 di lampiran 29. | BUG-013 |
| SRS-10 | 2 | Asisten mengelola kelas dan peserta | Asprak / Aslab | Aksi CRUD kelas dari Asprak dipindahkan dalam Sprint 4<br>Peserta dikelola melalui penempatan Aslab | [Penempatan](<../src/services/lab-assignment-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-10A<br>TC-10B | PASS<br>TC-10A NOT APPLICABLE<br>TC-10B PASS | N-A · Sprint 4 mengganti CRUD master kelas Asprak dengan penempatan Aslab.<br>LIVE-CSV-02 · LIVE-CSV-02 di lampiran 29. | — |
| SRS-11 | 2 | Akun dan kelas dilindungi Rules | Semua | Profil pribadi dilindungi dari Praktikan lain dan anonim<br>Kelas master baca-saja dan role profil diatur oleh kebijakan | [Firestore Rules](<../firestore.rules>) · [Konteks Auth](<../src/context/auth-context.tsx>) | TC-11A<br>TC-11B | PARTIAL<br>TC-11A PASS<br>TC-11B STATIC VERIFIED | LIVE-AUTH-02 · LIVE-AUTH-02 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-009, BUG-013 |
| SRS-12 | 2 | Feedback memuat, kosong, dan gagal pada Beranda, Profil dan kelas | Praktikan / Asprak | Halaman utama dapat dinavigasi pada viewport ponsel web<br>Uji tiap state loading, gagal dan kosong di Beranda, kelas dan profil | [Beranda](<../src/app/(tabs)/home.tsx>) · [Profil](<../src/app/(tabs)/profil.tsx>) | TC-12A<br>TC-12B | PARTIAL<br>TC-12A PASS<br>TC-12B NOT TESTED | WEB-PRAK-01 · WEB-PRAK-01 di lampiran 29.<br>NOT-UI · Alur variasi UI memerlukan regresi dengan fixture Sprint 4. | BUG-015 |
| SRS-13 | 2 | Asisten membuat, mengedit, dan menghapus sesi | Asprak | Buat dan edit sesi mendatang milik sendiri<br>Hapus sesi mendatang dan verifikasi dokumen hilang | [Service sesi](<../src/services/assistant-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-13A<br>TC-13B | PASS<br>TC-13A PASS<br>TC-13B PASS | LIVE-SESSION-01 · LIVE-SESSION-01 di lampiran 29.<br>OLD-DELETE · Hapus sesi mendatang berhasil pada Firebase asli dalam audit awal. Admin SDK mengonfirmasi dokumen hilang. | BUG-008 |
| SRS-14 | 2 | Alasan izin diklasifikasikan dengan penanganan timeout | Asprak | Hasil klasifikasi tersimpan secara terpisah dari keputusan<br>Input tidak dikenal, kosong dan timeout ditangani | [Classifier](<../src/services/ai/classifier.ts>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-14A<br>TC-14B | PASS<br>TC-14A PASS<br>TC-14B PASS | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | — |
| SRS-15 | 2 | Perubahan sesi hanya oleh peran yang sah | Asprak | Asprak lain ditolak membaca sesi uji<br>Peserta yang tidak ditugaskan tidak melihat sesi | [Service sesi](<../src/services/assistant-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-15A<br>TC-15B | PASS<br>TC-15A PASS<br>TC-15B PASS | LIVE-SESSION-01 · LIVE-SESSION-01 di lampiran 29.<br>LIVE-SESSION-02 · LIVE-SESSION-02 di lampiran 29. | BUG-008 |
| SRS-16 | 2 | Asisten memeriksa dan memutuskan izin | Asprak | Izin tersimpan pending dan dapat diterima atau ditolak oleh pemilik<br>Daftar pengajuan dipantau lewat listener sesi | [Izin](<../src/app/izin.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-16A<br>TC-16B | PARTIAL<br>TC-16A PASS<br>TC-16B STATIC VERIFIED | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | — |
| SRS-17 | 2 | Feedback pada sesi, rekap dan izin | Asprak | Jadwal dapat dibuka tanpa overflow horizontal<br>Feedback mutasi rekap dan jadwal dikonfirmasi di HP | [Jadwal](<../src/app/jadwalasisten.tsx>) · [Izin](<../src/app/izin.tsx>) | TC-17A<br>TC-17B | PARTIAL<br>TC-17A PASS<br>TC-17B BLOCKED | WEB-ASPR-01 · WEB-ASPR-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | BUG-015 |
| SRS-18 | 2 | Praktikan mengajukan izin dengan alasan sah | Praktikan | Alasan valid tersimpan dengan status pending<br>Alasan kosong, batas panjang dan konflik aktivitas ditolak pada fixture | [Izin](<../src/app/izin.tsx>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-18A<br>TC-18B | PASS<br>TC-18A PASS<br>TC-18B PASS | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>OLD-RULES · Kasus negatif/izin lulus dalam suite Rules historis pada commit yang sama. | — |
| SRS-19 | 2 | Praktikan melihat status keputusan dan AI | Praktikan | Praktikan membaca keputusan dan hasil klasifikasi terpisah<br>Listener menerima perubahan dan AI gagal tidak menghapus izin | [Izin](<../src/app/izin.tsx>) · [Classifier](<../src/services/ai/classifier.ts>) | TC-19A<br>TC-19B | PASS<br>TC-19A PASS<br>TC-19B PASS | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>OLD-RULES · Kasus negatif/izin lulus dalam suite Rules historis pada commit yang sama. | BUG-015 |
| SRS-20 | 2 | Presensi dan izin terbatas pada akun sendiri | Praktikan / Asprak | Akun tanpa hak tidak membaca profil orang lain<br>Kueri milik sendiri dan larangan perubahan keputusan diuji | [Firestore Rules](<../firestore.rules>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-20A<br>TC-20B | PASS<br>TC-20A PASS<br>TC-20B PASS | LIVE-AUTH-02 · LIVE-AUTH-02 di lampiran 29.<br>OLD-RULES · Kasus negatif/izin lulus dalam suite Rules historis pada commit yang sama. | BUG-009 |
| SRS-21 | 2 | Feedback memuat, kosong, gagal dan terkirim pada praktikan | Praktikan | Riwayat dan Izin dapat diakses dari web<br>Uji loading, cache, error, timeout dan keadaan kosong per layar | [Riwayat Presensi](<../src/app/(tabs)/explore.tsx>) · [Izin](<../src/app/izin.tsx>) | TC-21A<br>TC-21B | PARTIAL<br>TC-21A PASS<br>TC-21B NOT TESTED | WEB-PRAK-01 · WEB-PRAK-01 di lampiran 29.<br>NOT-UI · Alur variasi UI memerlukan regresi dengan fixture Sprint 4. | BUG-015 |
| SRS-22 | 3 | Mengelola nama, lokasi dan radius lab | Aslab | Kelola nama, lokasi dan radius pada scope<br>Lab yang kosong bisa dihapus lewat service sesuai role | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-22A<br>TC-22B | PARTIAL<br>TC-22A PASS<br>TC-22B FAIL | LIVE-LAB-01 · LIVE-LAB-01 di lampiran 29.<br>LIVE-LAB-02 · LIVE-LAB-02 di lampiran 29. | BUG-001, BUG-004 |
| SRS-23 | 3 | Melihat lab dan posisi pengguna di Maps | Praktikan / Asprak | Halaman Maps dapat dibuka di browser<br>Marker lokasi berubah mengikuti posisi pada HP | [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>) · [Validasi lokasi](<../src/utils/attendance-location.ts>) | TC-23A<br>TC-23B | PARTIAL<br>TC-23A PASS<br>TC-23B BLOCKED | WEB-PRAK-01 · WEB-PRAK-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-006 |
| SRS-24 | 3 | Melihat praktikum berlangsung dan mendatang di lab | Semua | Aktivitas berjalan dan mendatang berasal dari sesi dengan lab yang sesuai<br>Popup tetap benar setelah nama lab berubah | [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>) | TC-24A<br>TC-24B | STATIC VERIFIED<br>TC-24A STATIC VERIFIED<br>TC-24B STATIC VERIFIED | MAPS-GAP · Kelas aktif tidak memiliki room. Periksa BUG-006 dan sumber kueri.<br>MAPS-GAP · Kelas aktif tidak memiliki room. Periksa BUG-006 dan sumber kueri. | BUG-006 |
| SRS-25 | 3 | Mendapat pesan ketika izin/GPS/jaringan bermasalah | Praktikan / Asprak | GPS mati dan penolakan izin menghasilkan state yang sesuai<br>Map native menunjukkan offline, akses ditolak, dan retry | [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>) · [Validasi lokasi](<../src/utils/attendance-location.ts>) | TC-25A<br>TC-25B | PARTIAL<br>TC-25A PASS<br>TC-25B BLOCKED | UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-006, BUG-014 |
| SRS-26 | 3 | Membuka layar Presensi | Praktikan | Layar Presensi mengikat detail dan status sesi<br>Masuk dari satu sesi aktif dan konfirmasi presensi lewat tombol | [Service presensi/izin](<../src/services/practitioner-service.ts>) · [Layar Presensi](<../src/components/attendance-screen.tsx>) | TC-26A<br>TC-26B | PARTIAL<br>TC-26A STATIC VERIFIED<br>TC-26B NOT TESTED | STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup.<br>NOT-UI · Alur variasi UI memerlukan regresi dengan fixture Sprint 4. | BUG-015 |
| SRS-27 | 3 | Memeriksa posisi terhadap radius | Praktikan | Posisi dalam radius lulus, di luar radius ditolak<br>Pusat, jarak penuh, akurasi dan usia pengamatan diperiksa | [Validasi lokasi](<../src/utils/attendance-location.ts>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-27A<br>TC-27B | PASS<br>TC-27A PASS<br>TC-27B PASS | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | BUG-001 |
| SRS-28 | 3 | Presensi saat sesi dibuka, dalam radius, sekali | Praktikan | Presensi sesi open di lab bersih lolos satu kali<br>Lab demo seed menerima presensi sah sesuai skema | [Service presensi/izin](<../src/services/practitioner-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-28A<br>TC-28B | PARTIAL<br>TC-28A PASS<br>TC-28B FAIL | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>OLD-LAB · Audit awal pada lab seed Web menolak check-in. Skema tiga lab masih sama dan Rules aktif cocok. | BUG-001, BUG-002, BUG-008 |
| SRS-29 | 3 | Mendapat pesan spesifik saat lokasi bermasalah | Praktikan | Pesan izin, GPS mati, lokasi gagal dan pembatalan dipetakan<br>Permission permanen dan lokasi fisik diuji di perangkat | [Validasi lokasi](<../src/utils/attendance-location.ts>) · [Layar Presensi](<../src/components/attendance-screen.tsx>) | TC-29A<br>TC-29B | PARTIAL<br>TC-29A PASS<br>TC-29B BLOCKED | UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | — |
| SRS-30 | 3 | Memberi izin notifikasi dan menerima push | Praktikan | Payload, UID dan korelasi token diuji<br>Perangkat menerima push foreground, background dan terminated | [Inbox](<../src/services/notification-service.ts>) · [Notifikasi perangkat](<../src/services/notification-device.ts>) | TC-30A<br>TC-30B | PARTIAL<br>TC-30A PASS<br>TC-30B BLOCKED | UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012, BUG-014 |
| SRS-31 | 3 | Scan QR untuk presensi | Praktikan | Kontrak token sesi dipakai pada presensi bersyarat lokasi<br>Scan kamera asli dan permission kamera tervalidasi | [QR dan detail sesi](<../src/app/detail-sesi.tsx>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-31A<br>TC-31B | PARTIAL<br>TC-31A PASS<br>TC-31B BLOCKED | LIVE-QR-01 · LIVE-QR-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-015 |
| SRS-32 | 3 | Memilih lab dan kebijakan radius | Asprak / Aslab | Radius dan grace disalin dari penempatan lab pada sesi<br>Client memakai snapshot, Rules masih membaca koordinat lab aktif | [Service sesi](<../src/services/assistant-service.ts>) · [Manajemen lab](<../features/lab-management/lab-service.ts>) | TC-32A<br>TC-32B | PARTIAL<br>TC-32A PASS<br>TC-32B STATIC VERIFIED | LIVE-SESSION-02 · LIVE-SESSION-02 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-002 |
| SRS-33 | 3 | Mendapat notifikasi sesi dibuka | Praktikan | Worker menerbitkan event perubahan sesi ke open<br>Notifikasi sesi terbuka tiba di HP peserta | [Worker](<../backend/src/notification-worker.mjs>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-33A<br>TC-33B | PARTIAL<br>TC-33A STATIC VERIFIED<br>TC-33B BLOCKED | STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-34 | 3 | Mendapat notifikasi perubahan jadwal | Praktikan | Worker mendeteksi perubahan jadwal dan menghitung penerima<br>Peserta menerima push saat jadwal diedit | [Worker](<../backend/src/notification-worker.mjs>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-34A<br>TC-34B | PARTIAL<br>TC-34A STATIC VERIFIED<br>TC-34B BLOCKED | STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-35 | 3 | Mendapat notifikasi keputusan izin | Praktikan | Keputusan approve dan reject terbaca pada akun Praktikan<br>Push keputusan dan route saat disentuh dibuktikan | [Worker](<../backend/src/notification-worker.mjs>) · [Izin](<../src/app/izin.tsx>) | TC-35A<br>TC-35B | PARTIAL<br>TC-35A PASS<br>TC-35B BLOCKED | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-36 | 3 | Notifikasi dikirim kepada penerima terkait | Praktikan / Asprak | Inbox event milik sendiri, baca lintas UID ditolak<br>Push nyata dari semua event peran sampai perangkat | [Worker](<../backend/src/notification-worker.mjs>) · [Inbox](<../src/services/notification-service.ts>) | TC-36A<br>TC-36B | PARTIAL<br>TC-36A PASS<br>TC-36B BLOCKED | LIVE-NOTIF-01 · LIVE-NOTIF-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-37 | 3 | Asisten menampilkan QR sesi | Asprak | Token dan payload versi 1 diterima<br>QR tampil di layar Asprak lalu dipindai HP Praktikan | [QR dan detail sesi](<../src/app/detail-sesi.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-37A<br>TC-37B | PARTIAL<br>TC-37A PASS<br>TC-37B BLOCKED | LIVE-QR-01 · LIVE-QR-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-015 |
| SRS-38 | 4 | Aslab mengakses mata kuliah yang ditugaskan | Aslab | Akun Aslab dan scope Firebase cocok<br>Aslab dapat membuka Laboratorium dan Distribusi | [Konteks Auth](<../src/context/auth-context.tsx>) · [Firestore Rules](<../firestore.rules>) | TC-38A<br>TC-38B | PASS<br>TC-38A PASS<br>TC-38B PASS | LIVE-SEED · LIVE-SEED di lampiran 29.<br>WEB-ASLAB-01 · WEB-ASLAB-01 di lampiran 29. | BUG-007, BUG-009, BUG-013 |
| SRS-39 | 4 | Aslab mengelola lab dan melindungi histori | Aslab | Buat dan ubah lab dilakukan pada scope<br>Lab kosong dapat dihapus tanpa merusak rujukan | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-39A<br>TC-39B | PARTIAL<br>TC-39A PASS<br>TC-39B FAIL | LIVE-LAB-01 · LIVE-LAB-01 di lampiran 29.<br>LIVE-LAB-02 · LIVE-LAB-02 di lampiran 29. | BUG-001, BUG-004 |
| SRS-40 | 4 | Aslab menambah lab tunggal dan lewat CSV | Aslab | Lab dibuat lewat service form<br>Batch CSV campuran dipreview dan dikomit sebagian melalui form | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [CSV lab](<../features/lab-management/LabCsvImportModal.tsx>) | TC-40A<br>TC-40B | PARTIAL<br>TC-40A PASS<br>TC-40B NOT TESTED | LIVE-LAB-01 · LIVE-LAB-01 di lampiran 29.<br>NOT-UI · Alur variasi UI memerlukan regresi dengan fixture Sprint 4. | — |
| SRS-41 | 4 | Aslab menempatkan praktikan berdasarkan NIM | Aslab | NIM cocok, ganda dan tidak ditemukan diberi status<br>Praktikan masuk penempatan course, class dan lab yang tepat | [Penempatan](<../src/services/lab-assignment-service.ts>) · [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) | TC-41A<br>TC-41B | PASS<br>TC-41A PASS<br>TC-41B PASS | LIVE-CSV-01 · LIVE-CSV-01 di lampiran 29.<br>LIVE-CSV-02 · LIVE-CSV-02 di lampiran 29. | BUG-010 |
| SRS-42 | 4 | Aslab menempatkan Asprak berdasarkan email | Aslab | Asprak yang memenuhi syarat tersimpan pada lab<br>Pencarian akun Asprak via email tersedia, validasi approved belum lengkap | [Penempatan](<../src/services/lab-assignment-service.ts>) · [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) | TC-42A<br>TC-42B | PARTIAL<br>TC-42A PASS<br>TC-42B STATIC VERIFIED | LIVE-CSV-02 · LIVE-CSV-02 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-010, BUG-013 |
| SRS-43 | 4 | Aslab mengunduh tiga contoh template CSV | Aslab | Template Praktikan dan Asprak diunduh dengan header tepat<br>Template lab mandiri tersedia ketika data aktif sudah ada | [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) · [Manajemen lab](<../features/lab-management/lab-service.ts>) | TC-43A<br>TC-43B | PARTIAL<br>TC-43A PASS<br>TC-43B FAIL | WEB-ASLAB-01 · WEB-ASLAB-01 di lampiran 29.<br>OLD-CSV · Ekspor web lab menghasilkan data aktif, bukan template mandiri ketika daftar berisi lab. Kode fallback hanya saat kosong. | — |
| SRS-44 | 4 | Aslab meninjau dan membetulkan baris sebelum simpan | Aslab | Preview membedakan baris sah, ganda, dan hilang<br>Edit dan lewati baris, lalu cek hasil per baris setelah batch campuran | [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) · [CSV lab](<../features/lab-management/LabCsvImportModal.tsx>) | TC-44A<br>TC-44B | PARTIAL<br>TC-44A PASS<br>TC-44B NOT TESTED | LIVE-CSV-01 · LIVE-CSV-01 di lampiran 29.<br>NOT-UI · Alur variasi UI memerlukan regresi dengan fixture Sprint 4. | BUG-010 |
| SRS-45 | 4 | Aslab memindah praktikan atau Asprak antar-lab | Aslab / Asprak | Praktikan dipindah dan audit trail tersimpan<br>Roster sesi baru memakai penempatan terbaru | [Penempatan](<../src/services/lab-assignment-service.ts>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-45A<br>TC-45B | PASS<br>TC-45A PASS<br>TC-45B PASS | LIVE-MOVE-01 · LIVE-MOVE-01 di lampiran 29.<br>LIVE-SESSION-02 · LIVE-SESSION-02 di lampiran 29. | BUG-010 |
| SRS-46 | 4 | Aslab mengatur lokasi dan radius | Aslab | Lokasi valid dan perubahan radius tersimpan<br>Koordinat dan radius tak sah ditolak validator | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [Validasi lokasi](<../src/utils/attendance-location.ts>) | TC-46A<br>TC-46B | PASS<br>TC-46A PASS<br>TC-46B PASS | LIVE-LAB-01 · LIVE-LAB-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | BUG-001 |
| SRS-47 | 4 | Aslab mengatur masa tenggang | Aslab / Asprak | Nilai toleransi disalin dari lab ke sesi<br>Nilai sebelum, tepat, dan sesudah batas dinilai benar | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-47A<br>TC-47B | PASS<br>TC-47A PASS<br>TC-47B PASS | LIVE-SESSION-02 · LIVE-SESSION-02 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | — |
| SRS-48 | 4 | Aslab mencegah input rusak dan penempatan ganda | Aslab | Dua batch sama menghasilkan enam penempatan unik<br>Rujukan lintas entitas dan overwrite perlu validasi otoritatif | [Penempatan](<../src/services/lab-assignment-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-48A<br>TC-48B | PARTIAL<br>TC-48A PASS<br>TC-48B STATIC VERIFIED | LIVE-CSV-02 · LIVE-CSV-02 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-004, BUG-009, BUG-010 |
| SRS-49 | 4 | Aslab menggunakan UI manajemen di ponsel | Aslab | Layar manajemen dan template dapat diakses viewport web 390<br>Picker native, kesalahan per baris dan daftar 20+ baris tervalidasi | [Manajemen lab](<../features/lab-management/lab-service.ts>) · [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) | TC-49A<br>TC-49B | PARTIAL<br>TC-49A PASS<br>TC-49B BLOCKED | WEB-ASLAB-01 · WEB-ASLAB-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | — |
| SRS-50 | 4 | Aslab melihat ringkasan per mata kuliah | Aslab | Ringkasan jumlah lab per mata kuliah tersedia<br>Jumlah praktikan unik mengikuti scope | [Rute Aslab](<../src/app/(aslab)/_layout.tsx>) · [Penempatan](<../src/services/lab-assignment-service.ts>) | TC-50A<br>TC-50B | NOT IMPLEMENTED<br>TC-50A NOT IMPLEMENTED<br>TC-50B NOT IMPLEMENTED | NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun.<br>NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun. | BUG-005 |
| SRS-51 | 4 | Aslab melihat aktivitas aktual lab | Aslab | Dashboard membedakan aktivitas open dan upcoming berdasarkan labId<br>Aktivitas Maps membaca sumber sesi aktual | [Rute Aslab](<../src/app/(aslab)/_layout.tsx>) · [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>) | TC-51A<br>TC-51B | PARTIAL<br>TC-51A NOT IMPLEMENTED<br>TC-51B STATIC VERIFIED | NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun.<br>MAPS-GAP · Kelas aktif tidak memiliki room. Periksa BUG-006 dan sumber kueri. | BUG-005, BUG-006 |
| SRS-52 | 4 | Aslab memfilter riwayat kegiatan per periode | Aslab | Riwayat kegiatan lab dapat dilihat<br>Filter hari, minggu dan bulan berpatokan WIB | [Rute Aslab](<../src/app/(aslab)/_layout.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-52A<br>TC-52B | NOT IMPLEMENTED<br>TC-52A NOT IMPLEMENTED<br>TC-52B NOT IMPLEMENTED | NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun.<br>NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun. | BUG-005 |
| SRS-53 | 4 | Aslab melihat sejarah denda dan pemasukan | Aslab | Riwayat keuangan per course dan lab tersedia<br>Pemasukan memakai paidAt dan status lunas | [Rute Aslab](<../src/app/(aslab)/_layout.tsx>) · [Pembayaran client](<../src/services/payment-service.ts>) | TC-53A<br>TC-53B | NOT IMPLEMENTED<br>TC-53A NOT IMPLEMENTED<br>TC-53B NOT IMPLEMENTED | NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun.<br>NI · Rute Aslab hanya Laboratorium, Distribusi dan Akun. | BUG-005 |
| SRS-54 | 4 | Asprak melihat kelas, jadwal dan sesi penempatan | Asprak | Daftar jadwal pemilik bisa dibuka<br>Sesi lintas penanggung jawab ditolak | [Jadwal](<../src/app/jadwalasisten.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-54A<br>TC-54B | PASS<br>TC-54A PASS<br>TC-54B PASS | WEB-ASPR-01 · WEB-ASPR-01 di lampiran 29.<br>LIVE-SESSION-01 · LIVE-SESSION-01 di lampiran 29. | BUG-008 |
| SRS-55 | 4 | Asprak membuka/menutup sesi dan mengisi roster otomatis | Asprak | Buka sesi yang sah menyalin peserta, radius dan grace<br>Tutup sesi memperbarui listener peserta | [Service sesi](<../src/services/assistant-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-55A<br>TC-55B | PASS<br>TC-55A PASS<br>TC-55B PASS | LIVE-SESSION-02 · LIVE-SESSION-02 di lampiran 29.<br>LIVE-SESSION-03 · LIVE-SESSION-03 di lampiran 29. | BUG-002, BUG-008 |
| SRS-56 | 4 | Asprak melihat rekap tepat waktu, terlambat dan izin | Asprak | Rekap pemilik memuat presensi dengan waktu server<br>Tepat waktu, late, izin dan proses klasifikasi tampil lengkap di HP | [Service sesi](<../src/services/assistant-service.ts>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) | TC-56A<br>TC-56B | PARTIAL<br>TC-56A PASS<br>TC-56B BLOCKED | LIVE-ATT-01 · LIVE-ATT-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | BUG-011 |
| SRS-57 | 4 | Sistem menghitung keterlambatan dari waktu server | Backend / Praktikan | Presensi tepat waktu dievaluasi tanpa tagihan<br>Sesudah batas satu milidetik masuk late | [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) · [Evaluasi waktu](<../backend/src/timeliness.mjs>) | TC-57A<br>TC-57B | PASS<br>TC-57A PASS<br>TC-57B PASS | LIVE-FINE-01 · LIVE-FINE-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | BUG-002, BUG-007, BUG-011 |
| SRS-58 | 4 | Satu presensi terlambat menghasilkan satu tagihan | Backend / Praktikan | Satu presensi terlambat menghasilkan satu tagihan dan event<br>Panggilan paralel idempoten dan memeriksa kepemilikan | [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) · [Pembayaran client](<../src/services/payment-service.ts>) | TC-58A<br>TC-58B | PASS<br>TC-58A PASS<br>TC-58B PASS | LIVE-FINE-02 · LIVE-FINE-02 di lampiran 29.<br>LIVE-FINE-02 · LIVE-FINE-02 di lampiran 29. | BUG-002, BUG-011 |
| SRS-59 | 4 | Izin disetujui dihitung sebagai tidak hadir dengan izin | Asprak / Praktikan | Izin approved terbaca dan tidak membuat kehadiran atau denda<br>Label excused absence tampil konsisten di rekap dan riwayat | [Izin](<../src/app/izin.tsx>) · [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) | TC-59A<br>TC-59B | PARTIAL<br>TC-59A PASS<br>TC-59B BLOCKED | LIVE-PERM-01 · LIVE-PERM-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | — |
| SRS-60 | 4 | Hanya presensi sah menjadi dasar denda | Praktikan / Backend | Presensi sah berlokasi dan memakai QR versi 1 bisa menjadi input backend<br>Rules perlu mewajibkan waktu server dan mencegah field timeliness dari client | [Firestore Rules](<../firestore.rules>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) · [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) | TC-60A<br>TC-60B | PARTIAL<br>TC-60A PASS<br>TC-60B STATIC VERIFIED | LIVE-QR-01 · LIVE-QR-01 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-001, BUG-002, BUG-008, BUG-011 |
| SRS-61 | 4 | Asprak hanya mengelola lingkup operasionalnya | Asprak | Hanya penanggung jawab membaca dan mengelola sesi uji<br>Cakupan baca data lintas penempatan dan tagihan masih terlalu luas | [Service sesi](<../src/services/assistant-service.ts>) · [Firestore Rules](<../firestore.rules>) | TC-61A<br>TC-61B | PARTIAL<br>TC-61A PASS<br>TC-61B STATIC VERIFIED | LIVE-SESSION-01 · LIVE-SESSION-01 di lampiran 29.<br>STATIC · Bukti dari file implementasi. Kriteria runtime terkait belum ditutup. | BUG-009 |
| SRS-62 | 4 | Asprak menyelesaikan alur operasional dari ponsel | Asprak | Jadwal web lolos ukuran viewport yang diuji<br>Status offline, roster panjang, Edit Profil dan flicker diuji pada HP | [Jadwal](<../src/app/jadwalasisten.tsx>) · [Service sesi](<../src/services/assistant-service.ts>) | TC-62A<br>TC-62B | PARTIAL<br>TC-62A PASS<br>TC-62B BLOCKED | WEB-ASPR-01 · WEB-ASPR-01 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | BUG-008 |
| SRS-63 | 4 | Praktikan melihat daftar dan detail tagihan pribadi | Praktikan | Tagihan asli Rp10.000 bisa dibuka dan dibaca pemilik<br>Backend menolak akses tagihan UID lain | [Pembayaran client](<../src/services/payment-service.ts>) · [Detail tagihan](<../src/app/tagihan/[billId].tsx>) | TC-63A<br>TC-63B | PASS<br>TC-63A PASS<br>TC-63B PASS | WEB-PAY-02 · WEB-PAY-02 di lampiran 29.<br>LIVE-PAY-01 · LIVE-PAY-01 di lampiran 29. | BUG-003, BUG-009 |
| SRS-64 | 4 | Praktikan membuka transaksi Midtrans Snap Sandbox | Praktikan / Backend | Checkout Snap Sandbox dibuat dan nominal dari tagihan<br>Halaman checkout provider terbuka | [Pembayaran client](<../src/services/payment-service.ts>) · [Klien Midtrans](<../backend/src/midtrans.mjs>) | TC-64A<br>TC-64B | PASS<br>TC-64A PASS<br>TC-64B PASS | LIVE-PAY-01 · LIVE-PAY-01 di lampiran 29.<br>WEB-SNAP-01 · WEB-SNAP-01 di lampiran 29. | BUG-007 |
| SRS-65 | 4 | Praktikan membuka checkout dan kembali ke aplikasi | Praktikan | Pembayaran diselesaikan dengan simulator resmi<br>Deep link balik aplikasi pada perangkat diverifikasi | [Detail tagihan](<../src/app/tagihan/[billId].tsx>) · [Handler backend](<../backend/server.mjs>) | TC-65A<br>TC-65B | PARTIAL<br>TC-65A PASS<br>TC-65B BLOCKED | WEB-SNAP-02 · WEB-SNAP-02 di lampiran 29.<br>BLOCK-PUSH · Perlu APK Android dan alur callback/deep link dari browser perangkat. | BUG-007 |
| SRS-66 | 4 | Backend memverifikasi webhook Midtrans | Backend | Webhook tanpa signature mendapat 401<br>Webhook resmi dari dashboard Sandbox mencapai endpoint publik | [Handler backend](<../backend/server.mjs>) · [Klien Midtrans](<../backend/src/midtrans.mjs>) | TC-66A<br>TC-66B | PARTIAL<br>TC-66A PASS<br>TC-66B BLOCKED | LIVE-WEBHOOK-01 · LIVE-WEBHOOK-01 di lampiran 29.<br>BLOCK-WEBHOOK · Perlu URL HTTPS publik dan Payment Notification URL Sandbox. | — |
| SRS-67 | 4 | Praktikan melihat status percobaan pembayaran | Praktikan / Backend | Status pending resmi tetap menampilkan tagihan belum lunas<br>Riwayat paymentAttempts milik sendiri dapat dibaca | [Pembayaran client](<../src/services/payment-service.ts>) · [Handler backend](<../backend/server.mjs>) | TC-67A<br>TC-67B | PARTIAL<br>TC-67A PASS<br>TC-67B FAIL | LIVE-PAY-03 · LIVE-PAY-03 di lampiran 29.<br>PAY-RULES · Firestore client mendapat permission-denied pada kueri paymentAttempts dalam LIVE-PAY-01. | BUG-003 |
| SRS-68 | 4 | Tagihan menjadi lunas setelah status diverifikasi | Praktikan / Backend | Status resmi berhasil mengubah bill menjadi lunas<br>Waktu presensi dan status late tetap sama sesudah lunas | [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) · [Handler backend](<../backend/server.mjs>) | TC-68A<br>TC-68B | PASS<br>TC-68A PASS<br>TC-68B PASS | LIVE-PAY-02 · LIVE-PAY-02 di lampiran 29.<br>LIVE-PAY-02 · LIVE-PAY-02 di lampiran 29. | — |
| SRS-69 | 4 | Praktikan melanjutkan atau mengulang checkout secara aman | Praktikan / Backend | Checkout berulang melanjutkan order yang sama<br>Retry, timeout dan downgrade status tercakup pada test logic | [Pembayaran client](<../src/services/payment-service.ts>) · [Klien Midtrans](<../backend/src/midtrans.mjs>) | TC-69A<br>TC-69B | PASS<br>TC-69A PASS<br>TC-69B PASS | LIVE-PAY-01 · LIVE-PAY-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | — |
| SRS-70 | 4 | Praktikan melihat riwayat transaksi dan pembayaran | Praktikan | Tab Riwayat menampilkan percobaan transaksi sendiri<br>Detail percobaan pembayaran punya rujukan dan hak baca pemilik | [Pembayaran client](<../src/services/payment-service.ts>) · [Detail tagihan](<../src/app/tagihan/[billId].tsx>) · [Firestore Rules](<../firestore.rules>) | TC-70A<br>TC-70B | FAIL<br>TC-70A FAIL<br>TC-70B FAIL | WEB-PAY-01 · WEB-PAY-01 di lampiran 29.<br>PAY-RULES · Firestore client mendapat permission-denied pada kueri paymentAttempts dalam LIVE-PAY-01. | BUG-003 |
| SRS-71 | 4 | Praktikan menerima push saat tagihan baru | Praktikan | Event tagihan membuat satu inbox pemilik<br>Push tagihan diterima dan membuka detail di HP | [Worker](<../backend/src/notification-worker.mjs>) · [Inbox](<../src/services/notification-service.ts>) | TC-71A<br>TC-71B | PARTIAL<br>TC-71A PASS<br>TC-71B BLOCKED | LIVE-NOTIF-01 · LIVE-NOTIF-01 di lampiran 29.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-72 | 4 | Praktikan menerima push hasil pembayaran | Praktikan | Pengulangan webhook tidak menggandakan event status sukses<br>Push sukses, pending dan gagal tampak di perangkat | [Worker](<../backend/src/notification-worker.mjs>) · [Pembayaran client](<../src/services/payment-service.ts>) | TC-72A<br>TC-72B | BLOCKED<br>TC-72A BLOCKED<br>TC-72B BLOCKED | LIVE-WEBHOOK-02 · Replay payload Get Status menghasilkan HTTP 401 dua kali. Format/otorisasi callback resmi belum dapat dibuktikan dengan payload ini. Satu event sukses tercatat dari sinkronisasi Status API.<br>BLOCK-DEVICE · Perlu HP fisik dan konfigurasi izin/token native. | BUG-012 |
| SRS-73 | 4 | Otorisasi API pembayaran dan penanganan gangguan | Praktikan / Backend | Backend memberi 401 tanpa token dan 400 untuk body invalid<br>Timeout dan penanganan retry pada checkout diuji | [Handler backend](<../backend/server.mjs>) · [Pembayaran client](<../src/services/payment-service.ts>) | TC-73A<br>TC-73B | PASS<br>TC-73A PASS<br>TC-73B PASS | LIVE-API-01 · LIVE-API-01 di lampiran 29.<br>UNIT · 41 unit lulus, lihat daftar subtes di lampiran. Bukti komponen. | BUG-007, BUG-011, BUG-014 |
| SRS-74 | 4 | Praktikan dapat memakai UI pembayaran di ponsel | Praktikan | Detail tagihan dapat dibuka pada viewport web 390<br>Empty, gagal, pending dan lunas nyaman dipakai pada APK | [Pembayaran client](<../src/services/payment-service.ts>) · [Detail tagihan](<../src/app/tagihan/[billId].tsx>) | TC-74A<br>TC-74B | PARTIAL<br>TC-74A PASS<br>TC-74B BLOCKED | WEB-PAY-02 · WEB-PAY-02 di lampiran 29.<br>BLOCK-UI · Perlu APK preview fisik, termasuk profil web dan sentuhan native yang relevan. | BUG-003, BUG-007 |

## 7. Role Permission Matrix

| Aksi | Praktikan | Asprak | Aslab | Bukti |
| --- | --- | --- | --- | --- |
| Baca profil | Profil sendiri | Profil selain dirinya terbaca jika approved, terlalu luas | Profil untuk pencocokan akun | LIVE-AUTH-02 dan review Rules |
| Ubah role/approval/scope | Pengelola tepercaya | Pengelola tepercaya | Pengelola tepercaya | Rules profil dan scope |
| Kelola lab | Ditolak | Ditolak | Tambah/ubah pada scope, hapus lewat UI bermasalah | LIVE-LAB-01/02 |
| Kelola penempatan | Baca saat login di Rules sekarang | Baca saat login | Tulis sesuai scope | LIVE-CSV-02 dan LIVE-MOVE-01 |
| Buat/edit/hapus sesi mendatang | Ditolak | Pemilik dengan penempatan, sesuai operasi | Baca dalam scope | LIVE-SESSION-01, historis hapus |
| Buka/tutup sesi | Ditolak | Buka hanya lab penempatan, tutup oleh pemilik | Baca dalam scope | LIVE-SESSION-02/03 |
| Presensi dan pengajuan izin | Sendiri dan harus peserta | Rekap dan keputusan sesuai sesi/penempatan | Baca rekap/izin sesuai scope | LIVE-ATT-01 dan LIVE-PERM-01 |
| Tagihan dan transaksi | Baca tagihan sendiri, riwayat transaksi tertolak | Rules tagihan terlalu luas untuk approved Asprak | Baca tagihan scope, UI riwayat belum tersedia | LIVE-PAY-01, WEB-PAY-01, review Rules |
| Perubahan status pembayaran | Memanggil checkout/status sebagai pemilik | Backend saja | Backend saja | LIVE-PAY-01, LIVE-API-01 |
| Notifikasi | Baca inbox sendiri dan menandai dibaca | Inbox sendiri dan izin create terbatas di Rules | Inbox sendiri dan izin create terbatas di Rules | LIVE-NOTIF-01 dan review Rules |

[Rules aktif yang diverifikasi](../firestore.rules)

## 8. Sprint 1 Audit Results

Commit historis `ae27b3d` menutup rangkaian merge fondasi Sprint 1. Git memperlihatkan pilihan identitas, jadwal/detail, rekap, dan data lokal presensi. Data dummy merupakan rancangan sprint tersebut. Audit ulang menilai versi gabungan melalui jadwal web, autentikasi peran, rekap Firebase, dan anti-duplikasi presensi. Pembukaan, penutupan, detail, riwayat dan batas pengujian tercatat dalam matriks SRS-01–06. APK historis tidak dijalankan.

## 9. Sprint 2 Audit Results

Riwayat Git memperlihatkan integrasi Auth/Firestore di `1938231` serta pengembangan izin, presensi realtime dan profil. Dua otorisasi diuji dengan UID berbeda dan akses anonim. Akun demo berjumlah 26 dengan kesesuaian profil dan NIM. Dua izin sintetis diuji sampai approved dan rejected, masing-masing masih tanpa dokumen kehadiran/tagihan. Classifier lokal menyimpan hasil AI dan keputusan tetap dilakukan Asprak. CRUD master kelas dengan Asprak digantikan oleh penempatan Aslab sesuai Sprint 4. [Auth](../src/context/auth-context.tsx) · [Izin](../src/services/practitioner-service.ts)

## 10. Sprint 3 Audit Results

Frontend web membuka Maps pada viewport ponsel, namun hook jadwal popup memakai field `room` yang kosong pada seluruh kelas aktif. Lokasi sintetis diuji di luar radius dan di pusat lab, QR versi 1 dipakai lewat service presensi. Keaslian pembacaan sensor, kamera dan marker bergerak menunggu APK pada perangkat. Event inbox tagihan dilihat pemilik. Notifikasi perangkat membutuhkan token dan build native yang dapat diuji. [Maps web](../src/components/lab-map.web.tsx) · [Validator radius](../src/utils/attendance-location.ts)

## 11. Sprint 4 Audit Results

Aslab berhasil membuat/mengubah lab, unduhan template penempatan terverifikasi sampai header, preview duplikat dibedakan, dan penyimpanan dua batch paralel menyisakan enam penempatan. Pindah Praktikan tercatat dan roster berikutnya tidak menyertakan anggota yang pindah. Hapus lab melalui service gagal pada Rules kueri. Dashboard SRS-50–53 belum tersedia. Asprak berhasil mengatur sesi. Backend mengklasifikasikan satu presensi normal tanpa denda serta satu presensi late dengan Rp10.000, menggunakan waktu tepercaya. Checkout real Sandbox dan status transaksi dijelaskan pada bagian pembayaran.

## 12. Integration Testing Results

| Asal | Tujuan | Protokol dan autentikasi | Data integrasi | Bukti | Hasil |
| --- | --- | --- | --- | --- | --- |
| Expo Web | Firebase Auth | SDK Email/password | Identitas dan role | LIVE-SEED, WEB-AUTH-03 | PASS |
| Aplikasi/SDK client | Firestore | Firebase UID + Rules | Sesi, roster, izin, kehadiran, lab, query milik sendiri | LIVE-SESSION-02/03, LIVE-ATT-01, LIVE-PERM-01 | PASS untuk alur uji |
| Firestore | Listener Praktikan | onSnapshot, UID peserta | Perubahan open ke closed | LIVE-SESSION-03 | PASS |
| Client pengujian | API Node | HTTP loopback, Firebase ID token | Evaluasi presensi dan checkout | LIVE-API-01, LIVE-FINE-02, LIVE-PAY-01 | PASS |
| Aplikasi pada APK | Backend Sandbox | HTTPS dan token | Evaluasi denda dan redirect | BUG-007 | BLOCKED |
| Backend | Firestore | Admin SDK dan transaksi | Status kehadiran, denda, event, invoice | LIVE-FINE-01/02 | PASS |
| Backend | Midtrans Sandbox | HTTPS Basic server credential | Order, redirect, status | LIVE-PAY-01/02/03/04 | PASS untuk create/pending/cancel/settlement |
| Midtrans | Backend publik | HTTPS notifikasi | Validasi webhook dan duplicate event | LIVE-WEBHOOK-01/02, BLOCK-WEBHOOK | PARTIAL pada loopback, BLOCKED pada delivery |
| Worker | Expo Push | HTTPS token perangkat | Event bisnis dan deep link | LIVE-NOTIF-01 + unit | BLOCKED pada delivery |
| Maps Web | Lokasi browser dan data Firestore | Izin browser dan listener | Posisi, marker dan popup | WEB-PRAK-01, LIVE-ATT-01, BUG-006 | PARTIAL |
| Aplikasi izin | Classifier lokal | Model JSON lokal | Alasan, kategori hasil, kegagalan | LIVE-PERM-01, UNIT | PASS untuk classifier lokal |
| Firestore | Riwayat bayar Praktikan | SDK pemilik dan Rules | Attempts berdasarkan UID | WEB-PAY-01 | FAIL |
| Firestore | Dashboard Aslab | Kueri scoped direncanakan | Ringkasan dan paidAt | BUG-005 | NOT IMPLEMENTED |

Timeout backend checkout dan retry diuji pada unit. Parameter API, status dan dampak kegagalan didokumentasikan pada bagian 14. Akses riwayat bayar membutuhkan perubahan Rules dan mekanisme error detail.

## 13. End-to-End Testing Results

| ID | Skenario | Rangkaian dan bukti | Status |
| --- | --- | --- | --- |
| E2E-01 | Siklus praktikum normal | Aslab membuat lab dan penempatan → Asprak membuka → Praktikan hadir → rekap memuat satu → listener menerima closed. SDK + HTTP nyata dan koordinat sintetis. | PASS pada service dan data |
| E2E-02 | Telat sampai pembayaran | QR versi 1 pada sesi uji → backend late dan satu denda → Snap Rp10.000. Provider memberi settlement, API 200 dua kali, tagihan paid, attempt success, dan checkedInAt serta timeliness sama. | PARTIAL, callback APK dan riwayat masih terbuka |
| E2E-03 | Pembayaran gagal | Status cancel nyata disinkronkan menjadi tetap unpaid pada LIVE-PAY-04. Deny kartu, timeout, dan retry live setelah kegagalan belum dicakup. | PARTIAL |
| E2E-04 | Pembayaran pending | Virtual account, Status API pending, bill tetap unpaid. | PASS |
| E2E-05 | Izin diterima | Praktikan mengajukan → pending → classifier → Asprak approve → Praktikan baca, tanpa denda/presensi. | PASS pada service dan data |
| E2E-06 | Izin ditolak | Praktikan lain mengajukan → pending → Asprak reject → hasil terbaca, tanpa denda/presensi. | PASS pada service dan data |
| E2E-07 | Posisi luar radius | Koordinat sintetis di luar batas ditolak oleh service dan percobaan sah berikutnya menyimpan satu baris. | PASS pada service |
| E2E-08 | Bulk insert dan distribusi | Preview tiga baris, dua komit paralel dengan total enam penempatan. Picker dan commit campuran UI belum diuji. | PARTIAL |
| E2E-09 | Pindah praktikan | Aslab pindah satu praktikan dan audit trail, roster baru tidak memasukkannya. Pindah Asprak di Firebase belum diuji ulang. | PARTIAL |
| E2E-10 | Maps dan aktivitas lab | Rute Maps web terbuka. Sumber aktivitas masih classes.room, nol kelas aktif punya field tersebut. | PARTIAL |
| E2E-11 | Jaringan gagal | Unit timeout dan kegagalan penyimpanan dicakup pada komponen. Perangkat/worker recovery belum dibuktikan. | NOT TESTED end-to-end |
| E2E-12 | Pergantian peran | 3 role login dan percobaan peran salah ditolak. Persistensi akun pada device yang sama dan token belum tuntas. | PARTIAL |

## 14. API Testing Results

| Request | Identitas / parameter | Expected | Hasil runtime |
| --- | --- | --- | --- |
| GET /health | Tanpa token, backend loopback | 200, mode sandbox | 200 sandbox |
| POST /api/attendance/process | UID pemilik, attendanceId sah | 200 dan hasil evaluasi | 200 on_time/late, satu tagihan ketika late |
| POST /api/attendance/process | UID lain atau tanpa attendanceId | 403 / 400 | 403 / 400 |
| POST /api/payments/checkout | Pemilik, billId miliknya | 200, tautan Snap Sandbox | 200 dan redirect ke app.sandbox.midtrans.com, order sama saat diulang |
| POST /api/payments/checkout | Anonim, nonpemilik, ID uji tidak ada | 401 / 403 / 404 | 401 / 403 / 404 |
| GET /api/payments/status/:billId | Token pemilik tagihan sandbox uji | 200, sinkron status resmi | 200, pending/cancel tetap unpaid, settlement menjadi paid. |
| POST /api/webhooks/midtrans | Order uji dan notifikasi tanpa signature | 401 | 401 |
| POST /api/webhooks/midtrans | Notifikasi resmi dari Internet | Transaksi dan event sinkron | BLOCKED publik. Replay loopback jika tersedia tercatat di LIVE-WEBHOOK-02. |

ID, kredensial dan tautan order disamarkan. Endpoint menggunakan JSON dan header Bearer untuk operasi milik akun. Verifikasi webhook memakai signature provider. Handler sendiri beroperasi pada loopback saat audit. [Implementasi API](../backend/server.mjs)

## 15. Firebase and Database Audit

| Koleksi | Jumlah awal | Kunci atau relasi utama |
| --- | --- | --- |
| courses / classes | 2 / 4 | Master mata kuliah. Kelas memakai courseId. |
| labs | 4 | courseId, koordinat, radius, grace. Tiga memiliki id tambahan. |
| labAssignments | 46 | courseId_role_uid, referensi lab dan class untuk praktikan. Tidak ditemukan mismatch course/lab/class pada snapshot awal. |
| aslabScopes | 4 | courseId_uid, keterikatan izin Aslab. |
| assignmentMoves | 2 | Rujukan perpindahan, pelaku dan waktu efektif. |
| sessions | 3 | assistantId, labId, courseId, classId, participantIds dan snapshot. Tiga tanpa scheduledEndAt, dua tersimpan open. |
| users | 26 akun demo diverifikasi | Doc ID = UID Auth. role/roles, approvalStatus dan NIM. Total koleksi users tidak diasumsikan 26. |
| attendance / permissionRequests | 0 / 0 | sessionId_uid, waktu server; presensi dan izin saling eksklusif. |
| fineBills / paymentAttempts | 0 / 0 | attendanceId untuk tagihan, orderId untuk attempt, referensi pemilik. |
| notifications / notificationEvents / notificationDeliveries | 0 / 0 / 0 | UID tujuan, ID event dan log pengiriman. |
| matkul | Tidak diukur | Koleksi kompatibilitas Rules lama. |

- Rules aktif `cloud.firestore` didapat dari API Firebase Rules dan cocok dengan file commit, 418 baris. Rilis 11.32.40 WIB pada 1 Desember 2026. Composite indexes bernilai 0. `firebase.json` mendeklarasikan Rules. Kueri sederhana pemilik bekerja dengan index saat ini.
- Web memiliki 21 penempatan kelas B dan satu kelas A. Satu lab Web berisi 20 praktikan. Mobile punya 22 penempatan praktikan tetapi belum ada Asprak pada inventaris awal sebelumnya.
- Admin SDK dipakai untuk inspeksi metadata dan verifikasi data. Semua temuan izin runtime memakai Firebase client dengan UID biasa. [Rules](../firestore.rules) · [Konfigurasi](../firebase.json) · [Panduan kueri Rules](https://firebase.google.com/docs/firestore/security/rules-query)

## 16. Payment Gateway Audit

Backend membentuk tagihan deterministik dari kehadiran late. Satu percobaan checkout memakai nominal invoice dari database dan order ID server. Pemilik memperoleh URL Snap asli. Backend mengembalikan order yang sama saat checkout diulang. Status direkonsiliasi melalui Status API yang koheren dengan webhook pada implementasi.

- **Rusak di aplikasi**. Query `paymentAttempts` tidak memiliki Rule baca untuk UID pemilik. Error detail attempt ditelan, error daftar tampak di Riwayat Bayar.
- **Bukti gateway**. Provider memberi settlement, API 200 dua kali, tagihan paid, attempt success, dan checkedInAt serta timeliness sama.
- **Webhook**. Request tanpa signature ditolak, payload replay ber-signature hanya dinilai bila hasil LIVE-WEBHOOK-02 tersedia. Pengiriman resmi dari dashboard ke server publik serta callback Android masih memerlukan URL dan APK.
- **Batas uji**. Hasil provider cancel berbeda dari deny/capture/expire. Ketiga status tersebut dan jaringan putus di perangkat dicatat sebagai lanjutan. Sandbox menyimpan jejak transaksi sintetis terminal sesuai riwayat layanan. Proyek Firebase menghapus semua dokumen tagihan/transaksi uji.

[Backend pembayaran](../backend/src/payment-processor.mjs) · [Metode Sandbox resmi](https://docs.midtrans.com/docs/testing-payment-on-sandbox) · [Webhook Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks)

## 17. Security Audit

Pemeriksaan dilakukan secara defensif pada fixture sintetis. Akses anonim/Praktikan asing ke profil uji ditolak, Asprak nonpemilik ditolak membaca sesi, Praktikan asing ditolak membaca sesi dan inbox, Praktikan lain tidak bisa mencoba checkout tagihan pemilik uji, dan webhook tanpa signature mendapat 401. Scope baca profil, penempatan dan tagihan lebih lebar daripada kebutuhan fungsi. Validasi waktu presensi dan field evaluasi masih perlu diperketat. Ringkasan daftar otorisasi dan rekomendasi ada di BUG-002/003/009/013.

`npm audit --omit=dev` memberi 16 entri agregat (1 critical, 7 high, 8 moderate). Critical pada saat pemindaian berasal dari jalur dependensi transitive `cross-spawn`. Keterjangkauan kode yang terdampak dalam APK/layanan belum dibuktikan, sehingga temuan ditandai triase dependensi. [Advisori cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

## 18. Performance Audit

- Pengukuran di bawah merupakan durasi dinding satu skenario melalui jaringan nyata dari laptop, termasuk SDK/API dan sebagian langkah verifikasi. Gunakan untuk baseline smoke. Performa APK, CPU/memori, persentil beban, dan ukuran build belum diukur.
- Dua batch penempatan (total percobaan 12 tulis, enam dokumen akhir) dan dua presensi paralel memakai jumlah minimum yang relevan untuk antiduplikasi. Audit menghindari load test terhadap proyek tim.
- Pantau agregasi dashboard dan latensi query dengan fixture periode lengkap di lingkungan yang terisolasi sebelum menambahkan composite index.

| Kasus | Waktu sampel (ms) |
| --- | --- |
| LIVE-SESSION-02 | 528 |
| LIVE-ATT-01 | 1474 |
| LIVE-CSV-02 | 212 |
| LIVE-FINE-02 | 1585 |
| LIVE-PAY-01 | 503 |
| WEB-ASPR-01 | 6078 |

## 19. Reliability and Concurrency Audit

- Dua permintaan presensi sejajar menghasilkan satu transaksi sah. Dua pemrosesan terlambat menghasilkan satu tagihan. Dua batch penempatan identik menghasilkan enam ID unik. Refresh permintaan checkout mengembalikan order yang sama. Ini membuktikan konkurensi kecil pada fixture, sementara dua perangkat berbeda, tab ditutup, beban tinggi, konflik perpindahan, dan worker restart belum lengkap.
- Status UI bergantung jam perangkat pada beberapa jalur. Rule buka sesi memakai jam server. Trigger denda dari client mengabaikan kegagalan, sehingga presensi dan denda dapat tertunda tanpa jalur pemulihan yang terlihat. Worker inbox memakai event idempoten, tetapi replay perubahan bisnis saat worker mati belum terbukti.
- Listener yang diperiksa mengembalikan unsubscribe pada cleanup. Audit belum mengukur jumlah subscription atau heap selama pemakaian lama. [Presensi](../src/services/practitioner-service.ts) · [Pemicu denda](../src/services/payment-service.ts) · [Worker](../backend/src/notification-worker.mjs)

## 20. UI/UX Audit

- Playwright 390 × 844 membuka Praktikan Jadwal, Riwayat, Izin, Maps, dan Tagihan. Aslab mencapai Laboratorium dan Distribusi serta mengunduh dua template penempatan. Jadwal Asprak diuji pada 320, 390, 768 dan 1280 px dan tidak menunjukkan overflow horizontal dalam probe. Status pesan pada tab Riwayat Bayar benar-benar menunjukkan error akses.
- Detail UX belum dibuktikan untuk kamera fisik, izin Android, gesture, keyboard, Edit Profil, scroll daftar panjang, dan transisi native yang dilaporkan flicker. Label form/route lama dari runner histori perlu diselaraskan dengan UI baru.
- Dua template penempatan memiliki header yang cocok. Tombol Ekspor Lab memberikan CSV data aktual bila ada lab. Template lab diimplementasikan sebagai fallback ketika data kosong. [Template](../src/services/csv-template-service.ts)

## 21. Regression Testing Results

- `npm run test:unit` lulus 41/41 pada audit ulang. Enam subtes pembayaran termasuk dalam 41. Daftar kasus unit ada di lampiran. `tsc --noEmit --incremental false` lulus. `npm run lint` selesai dengan 0 error dan 4 warning unused variable pada Maps.
- Bukti historis commit yang sama memberi 40 lulus, 2 gagal, 3 dilewati dari 45 tes Rules. Satu tes mengharapkan 3 dokumen saat fixture sekarang memberi 4 karena sesi kedaluwarsa masih punya peserta. Tes kedua menghapus sesi dengan benar tetapi assertion mencoba membaca dokumen yang sudah hilang memakai rule kepemilikan. Tiga skip mengikuti pergantian penempatan dari input NIM Asprak.
- Enam jalur web historis berhenti lebih dulu di label `1 kelas terdaftar`, NIM 9 digit, pencarian teks Rule lama, atau tombol detail Presensi lama. Uji ulang sekarang menggantinya dengan smoke berbasis rute aktif dan Firebase asli. Suite lama tetap perlu diperbarui agar bisa menjadi regresi yang lengkap. [Tes](../tests)

## 22. Bug and Finding Register

| ID | Severity | Prioritas | Status | Pemilik | Temuan |
| --- | --- | --- | --- | --- | --- |
| BUG-001 | HIGH | P0 | FAIL | Dinda dan Fadhil | Presensi sah ditolak pada lab hasil seed |
| BUG-002 | HIGH | P0 | STATIC VERIFIED | Dinda dan Fadhil | Rules belum menegakkan masa berlaku dan kepemilikan evaluasi |
| BUG-003 | HIGH | P1 | FAIL | Dinda dan Fadhil | Riwayat pembayaran pemilik ditolak |
| BUG-004 | MEDIUM | P1 | FAIL | Dinda | Hapus lab kosong ditolak dan integritas penghapusan belum kuat |
| BUG-005 | HIGH | P1 | NOT IMPLEMENTED | Dinda | Dashboard dan keuangan Aslab belum tersedia |
| BUG-006 | MEDIUM | P1 | STATIC VERIFIED | Dinda | Popup Maps mencari kelas memakai field dan identitas yang tidak cocok |
| BUG-007 | HIGH | P1 | STATIC VERIFIED | PM, Dinda dan Fadhil | APK EAS dan backend belum memakai satu lingkungan demo |
| BUG-008 | MEDIUM | P1 | PARTIAL | Elza dan Dinda | Selisih jam dan sesi legacy mengganggu batas status |
| BUG-009 | HIGH | P0 | STATIC VERIFIED | Dinda dan Elza | Scope pembacaan operasional lebih luas dari peran yang diperlukan |
| BUG-010 | MEDIUM | P2 | STATIC VERIFIED | Dinda | Impor dapat mengubah penempatan tanpa audit trail lintas lab |
| BUG-011 | HIGH | P1 | STATIC VERIFIED | Fadhil | Pemrosesan denda tidak punya pemulihan teruji bila backend offline |
| BUG-012 | MEDIUM | P2 | PARTIAL | Elza | Worker notifikasi tidak menjamin pulih untuk semua transisi |
| BUG-013 | MEDIUM | P2 | STATIC VERIFIED | Dinda | Alur penambahan peran tidak sejajar dengan Rules profil |
| BUG-014 | HIGH | P2 | STATIC VERIFIED | Dinda dan Fadhil | Lockfile memiliki advisori dependensi runtime yang perlu ditriase |
| BUG-015 | MEDIUM | P2 | PARTIAL | Dinda, Elza dan Fadhil | Sebagian regresi terikat label dan schema fixture lama |
| [BUG-016](#bug-016--timeout-lokasi-pada-chrome) | HIGH | P1 | FIX LOCAL · RETEST PERANGKAT | Tim presensi | Timeout lokasi pada Chrome meskipun izin situs sudah diberikan |
| [BUG-017](#bug-017--sesi-bisa-bentrok-pada-lab-yang-sama) | HIGH | P1 | STATIC VERIFIED | Tim penempatan dan sesi | Sesi bisa bertumpuk pada ruangan yang sama |

### BUG-001 — Presensi sah ditolak pada lab hasil seed

**Sprint 3, 4 · SRS 28, 46, 60 · Praktikan · HIGH / P0 · FAIL**

- **Bukti dan langkah verifikasi**. Live sebelumnya menolak presensi sah pada lab Web 20 peserta. Inventaris ulang menemukan field id pada tiga lab aktif. LIVE-ATT-01 pada lab skema form berhasil.
- **Expected**. Presensi sah pada lab demo tersimpan dan tampil di rekap.
- **Penyebab dan dampak**. Rules validLab memeriksa allowlist ketat pada dokumen lab, sementara seed menulis objek lab beserta id. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Normalisasi dokumen lab dengan ID dokumen tetap, selaraskan seed dan validator, uji ketiga lab terdampak. Ulangi presensi sah dan di luar radius pada lab seed, terbitkan rekap satu kali.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda dan Fadhil. [Seed](<../scripts/seed-sprint4.mjs>) · [Firestore Rules](<../firestore.rules>)

### BUG-002 — Rules belum menegakkan masa berlaku dan kepemilikan evaluasi

**Sprint 3, 4 · SRS 28, 55, 57, 60 · Praktikan / Backend · HIGH / P0 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. Review menunjukkan waktu akhir presensi belum digunakan oleh Rules create, field timeliness diterima dari client, dan koordinat Rule berasal dari lab aktif.
- **Expected**. Presensi memakai batas waktu Firestore, snapshot yang sama, dan evaluasi dari backend.
- **Penyebab dan dampak**. Rule mempercayai status yang tersimpan dan allowlist field lebih luas dari kontrak service. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Gunakan batas waktu server, hapus izin tulis field evaluasi client, cek integritas snapshot sesi. Tambahkan tes defensif untuk jam mulai/akhir, konfigurasi lab berubah, dan field server-only.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda dan Fadhil. [Firestore Rules](<../firestore.rules>) · [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) · [Service sesi](<../src/services/assistant-service.ts>)

### BUG-003 — Riwayat pembayaran pemilik ditolak

**Sprint 4 · SRS 63, 67, 70, 74 · Praktikan · HIGH / P1 · FAIL**

- **Bukti dan langkah verifikasi**. LIVE-PAY-01 menerima 200 checkout namun query paymentAttempts pemilik ditolak. WEB-PAY-01 menampilkan Gagal memuat riwayat.
- **Expected**. Pemilik melihat transaksi sendiri. Perubahan status transaksi hanya dari backend.
- **Penyebab dan dampak**. Belum ada match paymentAttempts. Listener detail mengabaikan error daftar percobaan. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Tambahkan baca pemilik dan feedback error detail. Validasi filter dan uji akses antar akun. Uji daftar/detail dengan pending, berhasil, gagal, pemilik lain, serta tanpa login.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda dan Fadhil. [Firestore Rules](<../firestore.rules>) · [Pembayaran client](<../src/services/payment-service.ts>) · [Tagihan](<../src/app/tagihan.tsx>)

### BUG-004 — Hapus lab kosong ditolak dan integritas penghapusan belum kuat

**Sprint 3, 4 · SRS 22, 39, 48 · Aslab · MEDIUM / P1 · FAIL**

- **Bukti dan langkah verifikasi**. LIVE-LAB-02 membuat lab kosong pada scope uji. Guard service mengembalikan permission-denied.
- **Expected**. Lab kosong terhapus. Lab dengan rujukan tetap utuh.
- **Penyebab dan dampak**. Guard melakukan query sessions dengan labId tanpa courseId. Rules delete labs hanya memeriksa scope, bukan rujukan. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Selaraskan kueri dengan scope dan buat pengecekan rujukan melalui jalur tepercaya yang konsisten. Uji lab kosong, lab terpakai, scope berbeda, dan penulisan rujukan bersamaan.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda. [Manajemen lab](<../features/lab-management/lab-service.ts>) · [Firestore Rules](<../firestore.rules>)

### BUG-005 — Dashboard dan keuangan Aslab belum tersedia

**Sprint 4 · SRS 50–53 · Aslab · HIGH / P1 · NOT IMPLEMENTED**

- **Bukti dan langkah verifikasi**. Rute Aslab berisi Laboratorium, Distribusi, Akun. Tidak ditemukan UI ringkasan unik, riwayat periode, atau agregasi paidAt.
- **Expected**. Aslab melihat ringkasan, aktivitas, riwayat dan pemasukan sesuai scope.
- **Penyebab dan dampak**. Implementasi tampilan agregasi dan sumber data belum ada pada commit audit. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Bentuk dashboard ringkas per mata kuliah dan lab dengan kueri berscope. Pisahkan pemasukan terbayar dan tagihan terbuka. Uji dua mata kuliah, empat status pembayaran, label lab sama, dan batas periode WIB.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda. [Rute Aslab](<../src/app/(aslab)/_layout.tsx>) · [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>) · [Tagihan](<../src/app/tagihan.tsx>)

### BUG-006 — Popup Maps mencari kelas memakai field dan identitas yang tidak cocok

**Sprint 3, 4 · SRS 23–25, 51 · Semua · MEDIUM / P1 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. 0 dari 4 kelas awal memiliki room. Hook useLabSessions memakai query classes.room berdasarkan nama lab. WEB-PRAK-01 hanya membuktikan halaman terbuka.
- **Expected**. Aktivitas berjalan dan berikutnya berasal dari sesi aktual dengan labId stabil.
- **Penyebab dan dampak**. Hook lama memakai nama lab dan data master kelas untuk data operasional sesi. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Gunakan pembaca sesi scoped atau proyeksi publik terbatas yang memakai ID dan status efektif. Uji data aktual saat sesi berubah, lab berganti nama, lab kosong dan akses scope.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda. [Hook aktivitas Maps](<../src/hooks/use-lab-sessions.ts>)

### BUG-007 — APK EAS dan backend belum memakai satu lingkungan demo

**Sprint 4 · SRS 38, 57, 64, 73 · Semua · HIGH / P1 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. development dan preview memakai proyek hadirin-f6a98. .env.local tidak memiliki EXPO_PUBLIC_BACKEND_URL. Handler lokal berhasil dengan konfigurasi sementara di proses audit.
- **Expected**. APK Android mengarah ke Firebase Sprint 4 dan backend Sandbox terjangkau dari HP.
- **Penyebab dan dampak**. Konfigurasi cloud build dan lokal memiliki nilai yang berbeda. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Tetapkan konfigurasi Sprint 4, uji /health dari HP dan build ulang APK preview. Simpan kredensial backend di server. Periksa login tiap role pada APK, status /health Sandbox, checkout dan callback.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan PM, Dinda dan Fadhil. [Profil build](<../eas.json>) · [Handler backend](<../backend/server.mjs>) · [Pembayaran client](<../src/services/payment-service.ts>)

### BUG-008 — Selisih jam dan sesi legacy mengganggu batas status

**Sprint 1, 4 · SRS 03, 55, 60 · Asprak / Praktikan · MEDIUM / P1 · PARTIAL**

- **Bukti dan langkah verifikasi**. Uji awal menolak buka dekat batas mulai, kemudian lulus setelah jam server lewat. Sampel ulang menunjukkan mesin 5,8 detik lebih cepat. Tiga sesi awal tanpa scheduledEndAt, dua masih open.
- **Expected**. Aksi buka memiliki feedback sesuai waktu server. Sesi habis tidak menerima presensi.
- **Penyebab dan dampak**. Client menentukan state dari jam lokal. Fungsi sinkron status tersimpan belum memiliki pemanggil pada alur aktif. Dokumen legacy juga belum bermigrasi. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Jadikan Rules dan status server otoritatif, perjelas retry di UI, dan tangani sesi lama. Uji negative/positive sebelum dan sesudah batas, close saat UI mati, dan jadwal legacy.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Elza dan Dinda. [Service sesi](<../src/services/assistant-service.ts>) · [Jadwal](<../src/app/jadwalasisten.tsx>) · [Firestore Rules](<../firestore.rules>)

### BUG-009 — Scope pembacaan operasional lebih luas dari peran yang diperlukan

**Sprint 2, 4 · SRS 11, 38, 48, 61, 63 · Praktikan / Asprak / Aslab · HIGH / P0 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. Review Rules menunjukkan profil luas bagi approved Asprak, riwayat penempatan terbuka bagi setiap akun login, serta fineBills terbuka bagi approved Asprak.
- **Expected**. Pengguna memperoleh field minimum yang diperlukan dalam scope yang disetujui.
- **Penyebab dan dampak**. Izin baca beberapa koleksi memakai role umum tanpa menyertakan pemilik atau penempatan. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Pisahkan field publik dan privat. Persempit query dan Rule bersama proses roster, CSV, dan dashboard. Uji dua role dengan penempatan berbeda, anonim, akses profil privat dan tagihan di luar scope.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda dan Elza. [Firestore Rules](<../firestore.rules>) · [Penempatan](<../src/services/lab-assignment-service.ts>) · [Pembayaran client](<../src/services/payment-service.ts>)

### BUG-010 — Impor dapat mengubah penempatan tanpa audit trail lintas lab

**Sprint 4 · SRS 41, 42, 44, 45, 48 · Aslab · MEDIUM / P2 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. LIVE-CSV-02 membuktikan ID deterministik. LIVE-MOVE-01 mencatat pindah eksplisit. Service batch menyimpan langsung dan tidak memanggil transaksi move.
- **Expected**. Impor ulang tidak menggandakan data. Perpindahan dicatat dan referensinya valid.
- **Penyebab dan dampak**. Jalur bulk bisa menimpa ID yang sama, dengan verifikasi relasi/approved terbatas. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Bedakan insert, skip, konflik, dan pindah. Rute perubahan ke prosedur yang mencatat audit. Uji tujuan sama, tujuan lain, dua impor berlawanan, Asprak pending, referensi tidak sah, dan simpan baris parsial.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda. [CSV penempatan](<../features/aslab/placement/placement-csv.ts>) · [Penempatan](<../src/services/lab-assignment-service.ts>) · [Firestore Rules](<../firestore.rules>)

### BUG-011 — Pemrosesan denda tidak punya pemulihan teruji bila backend offline

**Sprint 4 · SRS 57, 58, 73 · Praktikan / Backend · HIGH / P1 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. Live HTTP berhasil dan idempoten. Pemicu client berhenti jika URL kosong dan menelan error. Tidak ditemukan job aktif yang memindai presensi belum diproses.
- **Expected**. Presensi tersimpan saat gangguan. Evaluasi kembali tanpa denda ganda ketika server pulih.
- **Penyebab dan dampak**. Pemicu hanya best effort dari client. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Gunakan pemroses tahan ulang untuk data belum dievaluasi dan beri state menunggu yang jelas. Putus koneksi backend, simpan presensi, pulihkan backend, lalu periksa satu hasil dan satu event.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Fadhil. [Pemrosesan denda](<../backend/src/attendance-processor.mjs>) · [Service presensi/izin](<../src/services/practitioner-service.ts>) · [Pembayaran client](<../src/services/payment-service.ts>)

### BUG-012 — Worker notifikasi tidak menjamin pulih untuk semua transisi

**Sprint 3, 4 · SRS 30, 33–36, 71, 72 · Praktikan · MEDIUM / P2 · PARTIAL**

- **Bukti dan langkah verifikasi**. LIVE-NOTIF-01 membuat inbox hanya untuk UID uji. Worker memakai snapshot awal sebagai baseline sesi/izin dan mengandalkan event/push token. APK fisik belum diuji.
- **Expected**. Event bisnis tetap ditangani setelah restart, dengan rute aman dan penyampaian ke perangkat yang tepat.
- **Penyebab dan dampak**. Transisi sesi/izin selama worker mati bisa tidak menghasilkan event. Jalur jadwal upcoming juga perlu definisi penerima karena roster awal kosong. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Persistensikan event saat perubahan bisnis, tambah replay retry idempoten, dan uji token pergantian akun. Uji open, reschedule, approve/reject, tagihan/pembayaran, worker restart, serta foreground/background/killed.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Elza. [Worker](<../backend/src/notification-worker.mjs>) · [Inbox](<../src/services/notification-service.ts>) · [Notifikasi perangkat](<../src/services/notification-device.ts>)

### BUG-013 — Alur penambahan peran tidak sejajar dengan Rules profil

**Sprint 2, 4 · SRS 07, 08, 11, 38 · Asprak / Praktikan · MEDIUM / P2 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. Login role salah ditolak di web. Kode addRoleToAccount menulis roles dan approvalStatus, sementara aturan update pribadi menjaga keduanya tetap sama.
- **Expected**. Jalur registrasi/persetujuan jelas dan menghasilkan akun yang bisa login hanya pada peran sah.
- **Penyebab dan dampak**. UI mengarahkan ke daftar ulang sedangkan perubahan peran perlu otoritas lain. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Sepakati registrasi berbasis satu peran atau workflow persetujuan tepercaya. Sesuaikan pesan UI dan verifikasi approved. Uji email baru serta email terdaftar, akun pending, role salah, dan pemulihan profil sesudah kegagalan.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda. [Konteks Auth](<../src/context/auth-context.tsx>) · [Firestore Rules](<../firestore.rules>)

### BUG-014 — Lockfile memiliki advisori dependensi runtime yang perlu ditriase

**Sprint 1–4 · SRS Lintas sprint · Pengembang · HIGH / P2 · STATIC VERIFIED**

- **Bukti dan langkah verifikasi**. npm audit --omit=dev melaporkan 16 entri. cross-spawn dilaporkan critical, 7 high, dan 8 moderate secara agregat.
- **Expected**. Dependency yang dipakai pada runtime ditriase berdasarkan versi, jalur pemanggilan dan dampak.
- **Penyebab dan dampak**. Pohon lockfile memuat paket terdampak advisori. Keterjangkauan setiap jalur dari aplikasi perlu analisis lanjutan. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Verifikasi versi aman yang kompatibel dengan SDK 58 di branch khusus, jalankan regresi, dan audit ulang. Bandingkan audit sebelum/sesudah dan verifikasi build pada Windows serta Android.
- **Keyakinan**. Tinggi untuk hasil scanner, belum dinilai untuk keterjangkauan. Penanggung jawab yang disarankan Dinda dan Fadhil. [Lockfile](<../package-lock.json>)

### BUG-015 — Sebagian regresi terikat label dan schema fixture lama

**Sprint 1, 3 · SRS 01–37 · Pengembang · MEDIUM / P2 · PARTIAL**

- **Bukti dan langkah verifikasi**. 6 runner lama terhalang pada audit awal. 2 tes Rules gagal karena jumlah fixture berubah dan baca dokumen yang sudah dihapus. 41 unit lulus pada audit ulang.
- **Expected**. Runner memakai kontrak dan label saat ini dan membedakan regresi aplikasi dari drift tes.
- **Penyebab dan dampak**. Fixture legacy tidak mengikuti rute, NIM, atau predicate sesi yang berubah. Pengguna terdampak dan modul tercantum pada rujukan.
- **Perbaikan dan regresi**. Perbarui fixture per sprint, assert perubahan data dan perilaku alih-alih label rentan perubahan. Ulangi 6 runner web dan suite Rules hanya di lingkungan terisolasi yang disetujui.
- **Keyakinan**. Tinggi. Penanggung jawab yang disarankan Dinda, Elza dan Fadhil. [Suite Rules](<../tests/firestore.rules.test.mjs>) · [Firestore Rules](<../firestore.rules>)

## 23. Blocked and Untested Features

| Akses atau prasyarat | Tujuan | Kasus yang tertunda |
| --- | --- | --- |
| HP Android fisik dan APK preview terbaru | Izin lokasi/kamera nyata, QR lintas dua perangkat, alur balik Snap, scrolling dan flicker | BLOCK-DEVICE, BLOCK-UI, BLOCK-PUSH |
| Perangkat uji terdaftar pada token Expo milik akun sintetis | Push fore/background/terminated dan tap untuk event sesi/izin/tagihan | BLOCK-DEVICE |
| Backend HTTPS yang dapat dicapai Midtrans serta penetapan Payment Notification URL oleh Fadhil | Bedakan webhook nyata dari request loopback dan sinkron Status API | BLOCK-WEBHOOK |
| Kesempatan pengujian jaringan terputus dan simulasi metode gateway lebih banyak | Bukti retry, terminal deny/expire, gangguan Firestore, replay dan capture | Kriteria NOT TESTED, E2E-03 dan E2E-11 |
| Fixture UI Sprint 4 lengkap | Validasi daftar 20+, tampilan rekap berbagai status, preview CSV edit/skip/partial, route pengajuan dari detail | NOT-UI, BLOCK-UI |

Audit berlanjut pada SDK, browser, backend loopback dan Sandbox dengan akses yang sudah tersedia.

## 24. Recommended Fixes

1. Benahi seed dan kontrak lab agar presensi sah lewat. Lengkapi Rule presensi dengan waktu server, snapshot konsisten dan field evaluasi khusus backend.
2. Kunci cakupan koleksi menurut peran, pemilik dan mata kuliah. Tambah baca pemilik pada `paymentAttempts`. Validasi relasi pindah dan hapus dengan satu jalur tepercaya.
3. Tetapkan satu Firebase Sprint 4 dan satu URL backend HTTPS yang teruji dari HP. Pertahankan nominal dan keputusan bayar pada data tepercaya backend.
4. Tambahkan pemulihan denda tertunda, penanganan event yang tahan restart, serta alur dashboard/Maps sesuai SRS.
5. Perbarui regresi berdasarkan commit gabungan dan jalankan kembali ukuran layar, kondisi jaringan, serta APK fisik setelah perubahan.

## 25. Prioritized Remediation Roadmap

| Urutan | ID | Severity | Pemilik | Rencana | Dependensi | Kompleksitas |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BUG-001 / 002 / 009 | HIGH | Dinda + Fadhil + Elza | Selaraskan skema dan Rules, perketat kepemilikan serta validasi server | Review Rules, persetujuan migrasi data jika diperlukan | Sedang |
| 2 | BUG-003 / 007 / 011 | HIGH | Fadhil + Dinda + PM | Pastikan owner history, pemulihan evaluasi, URL backend dan APK preview | Env Sprint 4, server Sandbox dan APK | Sedang |
| 3 | BUG-004 / 005 / 006 / 008 | HIGH / MEDIUM | Dinda + Elza | Hapus aman, dashboard/Maps, validasi status sesi | Kueri scoped, data legacy dan skema sesi | Sedang–tinggi |
| 4 | BUG-010 / 012 / 013 / 014 / 015 | MEDIUM / HIGH | Tim | Pindah/rollback, replay notifikasi, alur approval, triase advisori dan regresi | Fixture dan perangkat | Sedang |
| 5 | Warning Maps | INFORMATIONAL | Dinda | Bersihkan empat variabel lint dan rapikan bagian nonfungsional | Regresi UI | Rendah |

## 26. Re-test Plan

- **Dinda + Fadhil.** Ulangi TC-28A/B, TC-46A/B, TC-60A/B dan TC-67A/B dengan lab seed yang sudah dinormalisasi dan Rules baru yang terpasang di lingkungan uji.
- **Elza.** Ulangi E2E-01, E2E-05/06/07, TC-55A/B dan TC-62A/B pada HP, termasuk batas jam, QR dan perubahan listener. Periksa apakah status efektif menutup sesi walaupun UI ditinggal.
- **Fadhil.** Ulangi E2E-02/03/04 bersama Dinda, termasuk resume order, pemanggilan ganda, nominal, webhook resmi, status akhir, dan pengaruhnya pada inbox serta riwayat.
- **Dinda.** Ulangi penghapusan lab, scope Aslab, impor ulang/partial, pindah dua role, dan dashboard dengan fixture dua mata kuliah serta batas waktu WIB.
- **PM.** Verifikasi APK dibangun dari commit perbaikan, ID Firebase target, akses `/health` dari HP dan daftar alur penerimaan. Simpan keluaran tes yang disanitasi sebagai pembanding.

## 27. Presentation Readiness Assessment

**Status saat audit. Butuh perbaikan sebelum demo penuh.** Login, akses role, pembuatan lab, penempatan, sesi, rekap/izin, dan evaluasi denda terbukti pada skema yang sesuai. Demo presensi di lab utama akan tertahan selama data seed dan Rules belum selaras. Riwayat bayar dan dashboard Aslab masih punya blokir. Pemilihan konfigurasi build dan uji fisik tetap menjadi prasyarat penerimaan. Gunakan tabel akses pada bagian 23 dan roadmap pada bagian 25.

## 28. Final Verdict

Sprint gabungan sudah membuktikan integrasi inti pada Firebase, tetapi kelayakan demo semua SRS masih tertahan oleh Rules, data legacy, konfigurasi APK, dan bagian fitur yang belum selesai. Bukti runtime dan bukti pemeriksaan kode disajikan terpisah di matriks. Fokus penerimaan berikutnya adalah presensi lab demo, Riwayat Bayar, konfigurasi backend dari HP, dan dashboard Aslab.

## 29. Appendix

### Eksekusi langsung dan kasus lanjutan

Seluruh kasus di tabel berikut dijalankan 1 Desember 2026 WIB kecuali row yang berstatus BLOCKED/NOT TESTED. Pelaksanaan memakai unit/SDK/HTTP/Playwright sesuai kolom metode. Prioritas P0 untuk presensi, otorisasi dan status keuangan, P1 untuk alur role atau kebutuhan demo, P2 untuk kondisi pendukung. SRS dan pemilik terkait ditautkan melalui ID pada matriks.

| ID | Metode | Prasyarat dan data | Pelaksanaan | Expected | Status | Actual dan bukti |
| --- | --- | --- | --- | --- | --- | --- |
| LIVE-SEED | Auth dan Firestore | 2 Aslab, 2 Asprak, 22 Praktikan demo | Login dan cocokkan profil, scope atau penempatan, lalu query sesuai peran | 26 login dan profil cocok. Tidak ada penulisan ke profil. | PASS | {"auth":26,"profiles":26,"aslab":2,"asprak":2,"praktikan":22,"webClassB":21} |
| LIVE-AUTH-01 | Auth dan Firestore | 10 akun sintetis dari 3 peran | Masuk dan baca profil masing-masing | Profil cocok dengan role untuk setiap akun. | PASS | {"roles":10} · 14840 ms |
| LIVE-AUTH-02 | Rules aktif | Anonim dan Praktikan nonpemilik | Baca profil uji milik Praktikan lain | Akses ditolak untuk kedua identitas. | PASS | {"anonymousProfileDenied":true} · 269 ms |
| LIVE-LAB-01 | Service lab dan Rules | Aslab dengan scope sintetis | Tambah lab, baca kembali, ubah radius | Radius 65 meter dan grace satu menit tersimpan. | PASS | {"rate":65,"grace":1} · 170 ms |
| LIVE-LAB-02 | Service lab dan Rules | Lab uji kosong dan Praktikan | Coba ubah sebagai Praktikan, kemudian hapus sebagai Aslab pemilik scope | Tolak Praktikan. Hapus lab kosong lewat aplikasi seharusnya berhasil. | FAIL | {"readWriteRoleDenied":true,"deleteUnusedDenied":true} · 112 ms |
| LIVE-CSV-01 | Parser/preview runtime | Aslab dengan batch sintetis | Jalankan NIM valid, duplikat, dan tidak terdaftar | Satu valid dan dua error. | PASS | {"rows":["valid","error","error"]} · 67 ms |
| LIVE-CSV-02 | Service dan Firestore | Aslab, course dan class sintetis | Kirim dua batch penempatan identik berisi enam anggota secara paralel | Enam ID unik setelah 12 percobaan simpan. | PASS | {"attempted":[6,6],"stored":6,"wallMs":211} · 212 ms |
| LIVE-MOVE-01 | Service dan Firestore | Aslab dan satu Praktikan uji | Pindahkan penempatan ke lab cadangan, baca riwayat | Referensi berubah dan satu catatan perpindahan tersimpan. | PASS | {"history":1} · 178 ms |
| LIVE-API-01 | HTTP backend dan Auth nyata | Scope akun sintetis | Panggil health, checkout anonim, dan evaluasi tanpa ID | 200 Sandbox, 401, lalu 400. | PASS | {"health":200,"mode":"sandbox","badBody":400,"unauthenticated":401} · 142 ms |
| LIVE-SESSION-01 | Service sesi dan Rules | Asprak pemilik dan nonpemilik | Buat, query, edit sesi mendatang dan coba buka dini | Mutasi mendatang lolos. Asprak lain dan buka lebih awal ditolak. | PASS | {"ownersOnly":true,"earlyDenied":true,"ownedRows":1} · 415 ms |
| LIVE-SESSION-02 | Service sesi dan Firestore | Asprak dan Praktikan dari penempatan | Buka setelah jam server mencapai awal dan baca sesi dari beberapa peran | Roster dan snapshot sesuai, Praktikan yang pindah tidak ikut, akun luar ditolak. | PASS | {"participants":4,"moveExcluded":true,"radius":65,"grace":1,"clockOffsetMs":5754,"unassignedDenied":true} · 528 ms |
| LIVE-SESSION-03 | Listener Firestore | Asprak dan Praktikan peserta | Pasang listener Praktikan, tutup sebagai pemilik | Status closed diterima tanpa reload. | PASS | {"listener":true,"status":"closed"} · 135 ms |
| LIVE-ATT-01 | Firestore client dan rekap | Praktikan peserta sesi uji | Coba koordinat luar radius, lalu dua pengiriman sah paralel | Di luar radius ditolak. Tepat satu dokumen dengan waktu server dan rekap satu. | PASS | {"outside":true,"concurrentCommit":1,"hasServerTimestamp":true,"recapRows":1} · 1474 ms |
| LIVE-QR-01 | Parser QR dan Firestore | Praktikan, koordinat sintetis | Ambil token sesi, parse skema versi 1, catat presensi QR | Presensi metode qr tersimpan. | PASS | {"method":"qr","payloadContract":1} · 564 ms |
| LIVE-PERM-01 | Firebase lintas role | Dua Praktikan dan pemilik sesi | Kirim izin, jalankan classifier, approve satu dan reject satu | Pending lalu hasil keputusan dan AI terbaca tanpa attendance/fine. | PASS | {"approval":{"pass":true,"pending":"pending","status":"approved","ai":"success","withoutFine":true},"rejection":{"pass":true,"pending":"pending","status":"rejected","ai":"success","withoutFine":true}} · 1089 ms |
| LIVE-FINE-01 | HTTP backend dan Firestore | Praktikan tepat waktu | Panggil evaluasi memakai kehadiran yang tersimpan | HTTP 200, on_time, tanpa tagihan. | PASS | {"http":200,"timeliness":"on_time","fineAbsent":true} · 201 ms |
| LIVE-FINE-02 | HTTP backend dan Firestore | Praktikan late dan akun lain | Kirim dua evaluasi bersamaan, lalu coba sebagai nonpemilik | Satu tagihan Rp10.000 dan satu event, nonpemilik 403. | PASS | {"amount":10000,"late":["late","late"],"fineCreatedExactly":1,"wrongOwner":403,"eventExists":true} · 1585 ms |
| LIVE-NOTIF-01 | Worker dan inbox Firestore | UID sintetis tanpa token perangkat | Proses event tagihan yang dibuat backend, baca pemilik dan akun lain | Inbox milik sendiri muncul, akses silang ditolak, tanpa push perangkat. | PASS | {"inbox":1,"privateInbox":true,"pushCalls":0,"processor":"no_token"} · 257 ms |
| LIVE-PAY-01 | Backend dan Snap Sandbox | Praktikan pemilik tagihan, nonpemilik | Buat checkout, ulang request, cek akses silang dan bill tidak ada | Order sama di-resume, respons 200/403/404 sesuai identitas. | PASS | {"checkout":200,"redirectHost":"app.sandbox.midtrans.com","repeated":true,"otherOwner":403,"missingBill":404,"clientHistoryDenied":true,"sandboxValid":true} · 503 ms |
| LIVE-PAY-02 | Backend dan Status API | Order Sandbox yang diselesaikan | Sinkron status dua kali, periksa bill, attempt, checkedInAt dan timeliness | Tagihan paid dan transaksi success, data presensi tidak berubah. | PASS | {"provider":"settlement","first":200,"second":200,"bill":"paid","attempt":"success","timelinessSame":true} · 523 ms |
| LIVE-PAY-03 | Backend dan Status API | Order sintetis virtual account | Pilih VA dan periksa status provider serta dokumen tagihan | Gateway pending dan bill unpaid. | PASS | {"provider":"pending","api":200,"bill":"unpaid"} · 612 ms |
| LIVE-PAY-04 | Gateway, backend dan Firestore | Order Sandbox pending | Batalkan lewat API resmi Sandbox dan sinkron ulang | Provider cancel, tagihan unpaid. | PASS | {"provider":"cancel","providerCode":"200","sync":200,"invoice":"unpaid"} · 703 ms |
| LIVE-WEBHOOK-01 | HTTP loopback | Order audit yang terdaftar | Kirim notifikasi uji tanpa signature | 401 dan status pembayaran tidak diterapkan. | PASS | {"http":401} · 6 ms |
| LIVE-WEBHOOK-02 | HTTP loopback dan Firestore | Respons Status API Sandbox untuk order audit | Replay respons jika menyediakan signature dan cek jumlah event | Request berulang tetap idempoten, satu event, tanpa push perangkat. | BLOCKED | Replay payload Get Status menghasilkan HTTP 401 dua kali. Format/otorisasi callback resmi belum dapat dibuktikan dengan payload ini. Satu event sukses tercatat dari sinkronisasi Status API. · 237 ms |
| WEB-ASPR-01 | Chrome dan Firebase | Asprak uji | Login dan buka Jadwal Asprak pada 4 viewport | Tidak ada overflow horizontal pada probe. | PASS | {"overflowPx":{"320":0,"390":0,"768":0,"1280":0}} · 6078 ms |
| WEB-AUTH-01 | Form web dan Auth | Email/identitas sintetis | Daftar dan cek profil setelah navigasi | Akun dan profil tersimpan. | PASS | {"form":true,"profile":true,"authConfirmed":true} |
| WEB-AUTH-02 | Browser dan Auth | Praktikan uji | Keluar, kemudian coba akses profil privat | Kembali ke login. | PASS | {"logout":true,"redirect":"/login"} |
| WEB-AUTH-03 | Browser dan Auth | Asprak uji | Pilih Praktikan ketika login | Pesan peran tidak terdaftar dan tetap di login. | PASS | {"route":"/login"} · 3083 ms |
| WEB-PRAK-01 | Browser dan Firebase | Praktikan uji | Buka Jadwal, Riwayat, Izin, Maps dan Tagihan | Lima rute aktif dapat diakses. | PASS | {"routes":{"jadwal":true,"explore":true,"izin":true,"maps":true,"tagihan":true}} · 10340 ms |
| WEB-PAY-01 | Browser dan Rules | Praktikan uji | Buka Tab Riwayat Bayar | Riwayat milik sendiri dapat dimuat. | FAIL | {"errorVisible":true,"expected":"riwayat sendiri terbaca"} · 1562 ms |
| WEB-PAY-02 | Browser dan Firestore | Praktikan dengan tagihan | Buka detail tagihan milik sendiri | Detail pembayaran tersedia. | PASS | {"detailOpened":true} · 5261 ms |
| WEB-ASLAB-01 | Browser dan Firebase | Aslab dengan scope uji | Buka Laboratorium/Distribusi, unduh dua template | Header Praktikan dan Asprak sesuai. | PASS | {"headers":{"Praktikan":"nim,nama,email","Asprak":"email,nama"}} · 6786 ms |
| WEB-SNAP-01 | Browser dan Snap | Order Sandbox dari backend | Buka URL checkout dan verifikasi host Sandbox | Checkout tampil. | PASS | {"host":"app.sandbox.midtrans.com"} · 1055 ms |
| WEB-SNAP-02 | Browser simulator eksternal | VA sintetis dari Snap Sandbox | Pilih VA dan lanjutkan simulator resmi | Status dapat diselesaikan dan diverifikasi melalui Get Status. | PASS | {"simulatorOpened":true,"virtualAccountFound":true} · 6190 ms |

### Kasus unit

| ID | Kasus dari runner Node | Hasil |
| --- | --- | --- |
| UT-01 | Haversine: pusat lab nol, jarak satu derajat dan antimeridian benar | PASS |
| UT-02 | koordinat/radius invalid ditolak | PASS |
| UT-03 | radius sesi mengoverride radius lab; nilai invalid gagal tertutup | PASS |
| UT-04 | di dalam/di luar radius memakai jarak penuh, bukan pembulatan label | PASS |
| UT-05 | lokasi lama, masa depan, akurasi buruk, null, dan mock ditolak | PASS |
| UT-06 | presensi mensyaratkan open dan evidence lokasi | PASS |
| UT-07 | presensi mewajibkan pembukaan Asprak, jadwal aktif, dan menghormati penutupan manual | PASS |
| UT-08 | parser QR hanya menerima kontrak version 1 yang valid | PASS |
| UT-09 | QR tidak membypass lokasi dan harus cocok dengan sesi/token terkini | PASS |
| UT-10 | lokasi aktual meneruskan timestamp, akurasi, dan flag mock dari perangkat | PASS |
| UT-11 | izin ditolak permanen memberi pesan blocked tanpa prompt berulang | PASS |
| UT-12 | izin yang masih dapat ditanya diminta sekali lalu hasil ditangani | PASS |
| UT-13 | GPS mati berbeda dari koordinat belum tersedia | PASS |
| UT-14 | keluar halaman membatalkan lokasi dan membersihkan subscription | PASS |
| UT-15 | payload notifikasi hanya mengarah ke route yang diizinkan dan pemilik yang cocok | PASS |
| UT-16 | token Expo tervalidasi dan string sembarang bukan push token | PASS |
| UT-17 | registrasi token bersifat idempoten, rotasi mengganti token, logout mencabut token | PASS |
| UT-18 | akun/generation berubah dan token palsu tidak ditulis ke profil | PASS |
| UT-19 | gagal registrasi tetap menyimpan bukti token untuk cleanup; logout gagal tidak menghilangkan cache | PASS |
| UT-20 | token akun lama tidak diam-diam didaftarkan ke akun baru | PASS |
| UT-21 | Android membuat channel sebelum token dan siap hanya setelah token tersimpan | PASS |
| UT-22 | izin notifikasi ditolak atau belum diminta tidak menghasilkan token palsu | PASS |
| UT-23 | request eksplisit meminta izin, kegagalan token ditampilkan sebagai belum siap | PASS |
| UT-24 | browser dan Expo Go memberi status tidak didukung tanpa pendaftaran token | PASS |
| UT-25 | penerima push menangani foreground, tap, cold start, dan cleanup subscription | PASS |
| UT-26 | SRS-57: batas keterlambatan on_time sebelum/tepat batas dan late 1ms sesudahnya | PASS |
| UT-27 | SRS-58 & SRS-59: presensi late membuat tepat 1 tagihan + event, on_time dan izin disetujui tidak buat tagihan | PASS |
| UT-28 | SRS-66 & SRS-67: verifikasi signature SHA-512 Midtrans dan mapping status | PASS |
| UT-29 | SRS-64, SRS-68, SRS-69: resume pending, webhook lunas, anti-downgrade, dan attendance tetap late | PASS |
| UT-30 | SRS-69 & SRS-73: helper retry, resume, dan timeout Snap | PASS |
| UT-31 | SRS-65 & SRS-67: syncBillPaymentStatus menyinkronkan settlement dari Midtrans API ke paid | PASS |
| UT-32 | event membentuk inbox idempoten meskipun penerima belum punya token push | PASS |
| UT-33 | push diterima satu kali dan payload menyertakan deep-link payment yang tervalidasi | PASS |
| UT-34 | hasil gagal dicatat dan percobaan ulang menambah jumlah attempts | PASS |
| UT-35 | event tagihan hanya dikirim kepada pemilik tagihan | PASS |
| UT-36 | sessionMs reads Firestore timestamps preserved by the assistant session listener | PASS |
| UT-37 | sessionMs reads local date-only values and rejects invalid dates | PASS |
| UT-38 | alasan positif diklasifikasikan sebagai positif | PASS |
| UT-39 | alasan negatif diklasifikasikan sebagai negatif | PASS |
| UT-40 | input kosong dan kata tak dikenal disimpan sebagai kegagalan | PASS |
| UT-41 | timeout disimpan sebagai status gagal tanpa melempar error | PASS |

### Bukti historis dipertahankan

- Audit awal pada commit yang sama membuka sesi Web bersama 20 peserta. Check-in di lab hasil seed ditolak, sedangkan lab dengan format form memberi timestamp server, menolak check-in kedua dan memuat satu rekap.
- HTTP lokal Sandbox pada audit awal memberi 200 dari health, 401 pada checkout tanpa token atau dengan token tidak valid, 400 untuk body tanpa ID dan 401 untuk webhook tanpa signature.
- Data baseline awal memuat 4 lab, 3 sesi, 0 presensi, izin, tagihan, pembayaran, event dan inbox. Klasifikasi hasil lama hanya dipakai bila acuan kode dan Rules masih cocok.

### Pembersihan dan kendali perubahan

Lima rangkaian fixture membuat 165 dokumen Firestore dan 50 akun Auth sementara. Satu registrasi UI menambah satu akun dan satu profil. Semua data tersebut dihapus dan diverifikasi per referensi. Empat order Sandbox diakhiri dengan cancel, satu settlement melalui simulator. Riwayat lima order terminal tetap tercatat di Sandbox, tanpa uang asli. Worktree, konfigurasi proses, file checkout, log mentah, dan kredensial sementara lokal dibersihkan setelah verifikasi. Pemeriksaan agregat akhir menunjukkan 0 dokumen beridentitas audit dan 0 akun Auth audit. Jumlah baseline kembali ke 2 mata kuliah, 4 kelas, 4 lab, 46 penempatan, 3 sesi, dan 2 histori perpindahan yang sudah ada. Status semua order diverifikasi via Status API.

Pada audit 1 Desember, Git status dan diff menunjukkan pembaruan pada laporan ini. Bukti log disajikan dalam bentuk agregat tanpa kredensial, token, NIM, email, atau tautan order individu. Perbaikan lokal setelah audit awal dicatat di bawah.

## 30. Pembaruan audit 2 Desember 2026

Pemeriksaan ini memakai `main` commit `31b2f99` dan perubahan lokal pengambilan lokasi web. Perubahan setelah baseline `3576ded` sudah menyentuh Dashboard/Jadwal/Keuangan Aslab, pembacaan kisaran mata kuliah, Firestore Rules, worker notifikasi dan fixture. Gunakan catatan ini untuk menjadwalkan uji ulang. Hasil Firebase dan Midtrans pada bagian sebelumnya tetap menjadi bukti untuk commit dan konfigurasi yang diuji saat itu.

### BUG-016 — Timeout lokasi pada Chrome

**Sprint 3–4 · SRS-26–31 · HIGH / P1 · FIX LOCAL · RETEST PERANGKAT**

- **Gejala.** Di Chrome, pengguna sudah memberi izin lokasi, tetapi **Periksa Lokasi** atau konfirmasi presensi menampilkan “Koordinat belum ditemukan dalam 20 detik”.
- **Pemeriksaan kode.** Hadirin semula menunggu callback dari `expo-location`. Implementasi web paket yang terpasang meneruskan ID pengamat browser ke event, sedangkan callback aplikasi terdaftar dengan ID Expo. Jika kedua ID berbeda, koordinat dapat gagal diteruskan ke callback. Jalur browser paket itu juga tidak meneruskan callback error ke `navigator.geolocation.watchPosition`. Kedua kondisi bisa terlihat sebagai timeout umum. Penyebab pada Chrome pengguna masih perlu dikonfirmasi secara langsung.
- **Perbaikan lokal.** Web memakai API lokasi browser dengan ID pengamat dan callback error yang berpasangan. Aplikasi meminta posisi baru, membersihkan pengamat setelah selesai atau dibatalkan, dan membedakan penolakan izin, posisi tidak tersedia, dan timeout. Jalur Android/iOS memakai Expo Location. Pengecekan akurasi, radius, keanggotaan, dan waktu presensi tetap berlaku.
- **Bukti sekarang.** Chromium terisolasi mengembalikan posisi sintetis terbaru sesudah pengamat lokasi lain dipakai. Simulasi provider browser gagal memberi error `unavailable` dengan pesan spesifik. Suite 48 unit lulus. Validasi terbatas pada modul lokasi di browser dan fixture sintetis.
- **Uji penerimaan.** Ulangi dengan Chrome pengguna pada origin yang sama dan HP fisik di lab. Uji lokasi diizinkan, browser tidak dapat menentukan posisi, izin ditolak, pindah halaman saat proses aktif, serta pengambilan ulang saat konfirmasi. Pastikan data di dalam radius tersimpan sekali dan posisi di luar radius atau tidak akurat ditolak. Catat hasil dan kode error tanpa menyimpan koordinat pribadi.

[Implementasi lokasi](../src/services/device-location.ts) · [Tes lokasi](../tests/device-location.test.mjs) · [Validasi radius](../src/utils/attendance-location.ts)

### BUG-017 — Sesi bisa bentrok pada lab yang sama

**Sprint 4 · terkait SRS-51 dan SRS-54–55 · HIGH / P1 · STATIC VERIFIED**

- **Gejala yang dapat ditelusuri.** Web Kelas A dijadwalkan di Lab Web 1 pukul 09.00–11.00. Web Kelas B bisa dijadwalkan ke `labId` yang sama pukul 10.00–12.00 jika syarat penempatan dan waktunya terpenuhi.
- **Penyebab.** Form memvalidasi jam mulai dan selesai, service memeriksa penempatan dan waktu, lalu Firestore Rules menegakkan syarat role dan sesi. Jalur simpan belum membandingkan interval sesi lain yang memakai ruangan tersebut. Kondisi ini sudah mungkin terjadi pada satu mata kuliah sebelum desain lab bersama diterapkan.
- **Perbaikan yang diminta.** Tampilkan bentrok saat Asprak memilih jam. Saat menyimpan, backend memeriksa dan mencatat reservasi/sesi bersama dalam satu transaksi Firestore yang memakai dokumen jadwal bersama per `labId` dan tanggal WIB. Berlaku untuk buat, ubah, dan pertemuan berulang. Jam bertumpuk jika `mulaiBaru < selesaiLama && selesaiBaru > mulaiLama`. Jam mulai tepat pada jam selesai sesi lain boleh. Saat edit, keluarkan sesi yang diedit dari perbandingan dan ubah reservasi lama serta baru secara atomik.

[Pembuatan dan perubahan sesi](../src/services/assistant-service.ts) · [Form sesi](../features/asisten/components/SessionFormModal.tsx) · [Firestore Rules](../firestore.rules)

### Perubahan rancangan lab dan penempatan

**Status. BACKLOG.** Keputusan ini memperluas rancangan aplikasi saat ini untuk mendukung pemakaian ruangan bersama. Terutama memengaruhi SRS-22, SRS-24, SRS-32, SRS-38–49, SRS-50–56 dan SRS-61. Presensi, denda, riwayat dan notifikasi memerlukan tes regresi karena membaca data sesi, lab atau peserta.

| ID | Saat ini | Target penerimaan |
| --- | --- | --- |
| LAB-01 | Setiap `labs/{labId}` menyimpan satu `courseId`. Ruangan yang didaftarkan ulang memiliki ID berbeda. | Satu ruangan fisik punya satu `labId`. `courseLabs` menyimpan pasangan unik `courseId` dan `labId`. Satu mata kuliah bisa terkait beberapa lab dan satu lab bisa dipakai beberapa mata kuliah. |
| LAB-02 | Form **Kelola Lab → Tambah Laboratorium** meminta mata kuliah. | Hapus dropdown **Pilih Mata Kuliah** pada form tambah dan edit data ruangan. Aslab membuat data fisik lab terlebih dahulu. Di tab **Penempatan**, Aslab memilih mata kuliah dari data master yang sudah disiapkan, memilih satu atau beberapa lab yang tersedia, lalu menautkannya. |
| LAB-03 | Impor lab memilih satu mata kuliah tujuan per batch. | Pertahankan penambahan satu lab dan impor CSV. Pada impor per mata kuliah, simpan konteks mata kuliah pada tautan `courseLabs`. Gunakan kembali ID ruangan jika identitasnya sudah cocok secara tepercaya. Untuk kandidat ganda yang ambigu, tampilkan preview dan minta pengguna memilih. |
| LAB-04 | ID penempatan `courseId_role_uid` membatasi Asprak pada satu lab per mata kuliah. | Aslab bisa menugaskan satu Asprak ke beberapa lab dalam satu mata kuliah, misalnya Elza ke Lab A dan B untuk Web. Setiap penugasan Asprak per kombinasi mata kuliah, UID dan lab unik. Scope Aslab dan Rules memvalidasi tautan dan penugasan. |
| LAB-05 | Form memilih lab dari penempatan Asprak dan saat ini biasanya mendapat paling banyak satu lab per mata kuliah. | Asprak memilih **mata kuliah → kelas → satu lab**. Isi otomatis bila hanya satu lab sah. Jika beberapa lab sah, tampilkan pilihannya. Hanya lab yang terhubung ke mata kuliah dan ditugaskan kepada Asprak yang tersedia. |
| LAB-06 | Penempatan praktikan menyimpan mata kuliah, kelas dan lab. Satu dokumen aktif per praktikan dan mata kuliah. | Setiap praktikan punya satu kelas dan satu lab aktif per mata kuliah. Satu kelas bisa dibagi ke beberapa lab. Saat sesi dibuka, cocokkan `courseId`, `classId`, dan `labId`, lalu salin daftar peserta. Jika tim memerlukan perpindahan seluruh kelas ke ruangan pengganti, tentukan pemisahan kelompok peserta dan ruangan sesi sebelum mengerjakannya. |
| LAB-07 | Cek bentrok belum ada. | Cegah tumpang tindih dengan **satu ID ruangan fisik** dan rentang jam, termasuk antar-mata kuliah. Validasi berlaku pada form dan jalur simpan tepercaya sesuai BUG-017. |

**Integritas perubahan.** Tautkan lab dan penempatan hanya dalam scope Aslab yang sesuai. Tentukan siapa yang boleh mengubah pengaturan fisik lab bersama karena radius dan toleransi dapat dipakai beberapa mata kuliah. Pisahkan pembatalan tautan mata kuliah dari penghapusan ruangan, dan periksa referensi sesi/penempatan sebelum melepas tautan atau menghapus lab. Migrasi perlu membuat tautan dari `labs.courseId` lama, memindahkan penempatan Asprak lama ke format yang mendukung banyak lab, dan menjaga keterbacaan data historis. Kandidat ruangan yang sama perlu identitas yang terverifikasi. Nama yang sama saja tidak cukup untuk menggabungkan data. Pertahankan ID dan snapshot yang dipakai riwayat sesi, presensi, izin, atau tagihan sesuai strategi migrasi.

[Model lab saat ini](../src/types/lab.ts) · [Form tambah lab](../features/lab-management/LabFormModal.tsx) · [Impor lab](../features/lab-management/LabCsvImportModal.tsx) · [Penempatan](../src/services/lab-assignment-service.ts)

### Kasus penerimaan tambahan

| ID | Skenario | Hasil yang harus dibuktikan |
| --- | --- | --- |
| TC-LOC-01 | Izin Chrome diberikan dan posisi tersedia. Ulangi setelah Maps atau fitur lain memakai pengamat lokasi. | Hadirin menerima posisi terbaru. Periksa Lokasi dan Konfirmasi dapat membaca posisi; satu presensi sah jika seluruh syarat terpenuhi. |
| TC-LOC-02 | Browser mengizinkan situs tetapi provider gagal, izin ditolak, atau layar ditinggalkan. | Pesan mengikuti penyebab yang diterima. Pengamat dilepas dan percobaan berikutnya bisa berjalan. Presensi yang belum lolos tidak tersimpan. |
| TC-LAB-01 | Buat Lab A dari Kelola Lab tanpa memilih mata kuliah. Tautkan Lab A ke Web dan Mobile dari Penempatan. | Satu dokumen lab, dua tautan per mata kuliah, nama lab tampil satu kali pada master ruangan. |
| TC-LAB-02 | Impor satu batch untuk Web; lab baru, kandidat ruangan lama dan baris berulang; coba juga sebagai Aslab di luar scope. | Preview membantu membedakan ruangan baru dan tautan. Impor ulang tidak menambah salinan. Tautan di luar scope ditolak. |
| TC-LAB-03 | Tempatkan Elza di Lab A dan B untuk Web. Sediakan Lab C yang tidak ditugaskan. | Pilihan sesi Web terbatas pada A/B. Saat penugasan tersisa satu lab sah, form mengisinya otomatis. Backend dan Rules memeriksa pasangan yang sah. |
| TC-LAB-04 | Ada sesi Web Lab A 09.00–11.00. Buat Mobile Lab A 10.00–12.00, Mobile Lab A 11.00–12.00, dan Mobile Lab B 10.00–12.00. | Sesi pertama ditolak. Sesi kedua dan ketiga boleh jika syarat lain terpenuhi. Ulangi untuk kelas berbeda dalam mata kuliah yang sama. |
| TC-LAB-05 | Dua Asprak memesan Lab A pada interval bertumpuk hampir bersamaan; edit atau seri berulang memiliki satu tanggal yang bentrok. | Maksimal satu reservasi bertumpuk tersimpan. Edit yang gagal mempertahankan reservasi sebelumnya. Perilaku penyimpanan seri dan retry terbukti, termasuk apakah seri atomik atau menampilkan hasil per pertemuan. |
| TC-LAB-06 | Bagi Web Kelas B ke Lab A dan B. Buka sesi Lab B. Coba menempatkan praktikan yang sama dua kali pada Web. | Roster hanya berisi kelompok Lab B. Penempatan aktif tetap satu per praktikan dan mata kuliah melalui alur pindah yang tercatat. |
| TC-LAB-07 | Migrasikan data lama, coba hapus lab terpakai atau lepas tautan yang masih dirujuk, lalu baca riwayat. | Dry-run memperlihatkan rujukan valid dan kasus ambigu. Operasi yang merusak rujukan ditolak. Riwayat sesi, presensi, izin, denda dan pembayaran dapat dibaca. |

### Prioritas audit seluruh proyek

1. **Verifikasi ulang BUG-001 sampai BUG-017 dan 148 kriteria SRS.** Cocokkan hasil lama dengan commit terbaru dan Rules yang benar-benar aktif. Tinjau ulang khususnya BUG-002, BUG-003, BUG-005, BUG-009, BUG-012, dan BUG-015 karena implementasi atau fixture yang relevan berubah setelah audit awal. Tutup temuan setelah mendapatkan bukti yang relevan.
2. **Uji BUG-016 pada Chrome pengguna dan HP fisik.** Pertahankan perubahan lokasi lokal saat memulai pekerjaan dan catat hasilnya. Selesaikan atau telusuri kembali jika gejala berulang.
3. **Kerjakan LAB-01 sampai LAB-07 sebagai satu kontrak data.** Review bersama pemilik Kelola Lab/Penempatan dan pemilik Sesi/Rules sebelum migrasi. Jalankan kasus baru dan suite lama. Cek seluruh pembaca lab atau roster, termasuk Maps, Dashboard, Presensi, pembayaran dan notifikasi.
4. **Tutup blocker demo.** Verifikasi satu konfigurasi Firebase Sprint 4, Rules dan indeksnya, HP dengan APK terbaru, backend yang bisa dijangkau dari HP, Midtrans Sandbox, jalur webhook jika tersedia, serta push di perangkat fisik. Catat blocker beserta akses yang diperlukan dan teruskan tes yang dapat dilakukan secara mandiri.

## 31. Perbaikan dan pengujian ulang 3 Desember 2026

Pemeriksaan dimulai dari `b062ec1`. Relasi `labs.courseId`, penempatan `courseId_role_uid`, dan satu `labId` per sesi tetap dipakai. LAB-01 sampai LAB-06 untuk skema lab bersama tetap backlog. Pengecekan bentrok dan perlindungan penghapusan berlaku pada skema yang dipakai sekarang.

| Temuan | Perbaikan pada workspace | Bukti dan batas pengujian |
| --- | --- | --- |
| BUG-001, BUG-002 | Validasi menerima lab seed lama dengan `id` yang sesuai ID dokumen. Seed baru menyimpan ID pada path. Presensi menggunakan snapshot lab sesi, rentang WIB/Firestore, serta waktu server. Field hasil evaluasi khusus backend. | Rules presensi diuji terisolasi lalu dipublikasikan ke `hadirin-sprint4` dengan persetujuan pemilik. Chrome dengan akun demo menolak titik di luar radius, berhasil menyimpan presensi lokasi dan QR, membaca hasil di Riwayat, dan menolak pengulangan. |
| BUG-003 | Query percobaan pembayaran dibatasi ke pemilik. Detail Praktikan dan Aslab menampilkan status loading/error. Aslab menerima riwayat untuk tagihan dalam scope melalui backend. | Checkout Sandbox berhasil, kembali ke order yang sama, dan akun lain ditolak. UID pemilik membaca percobaan dari Firestore. Endpoint Aslab menampilkan status transaksi tanpa token Snap. |
| BUG-004 | Backend menghapus lab kosong melalui transaksi dan memeriksa referensi sesi serta penempatan. Perubahan jadwal dan penempatan memakai penguncian transaksi pada lab. | Suite integrasi memeriksa lab kosong, lab berujukan, dan Aslab luar cakupan. Backend lokal yang terhubung ke Firebase asli menolak menghapus lab uji yang masih dirujuk. |
| BUG-005 | Ringkasan Aslab mengikuti mata kuliah dan UID unik. Jadwal menampilkan status efektif berdasarkan lab dan sesi. Filter keuangan memakai lab dan kalender WIB, menghitung pemasukan dari `paidAt` tagihan lunas. | Batas WIB diuji pada unit. Endpoint profil dan percobaan pembayaran diperiksa dengan fixture live dan Rules terisolasi. |
| BUG-006 | Popup Maps mendengarkan sesi dari `labId` dengan filter sesuai akun, menampilkan jadwal aktif/mendatang, dan memakai satu dokumen HTML peta dengan pembaruan posisi terpisah. | Kueri dan cakupannya diperiksa di source. Sensor lokasi fisik dan penggunaan WebView Android masih memerlukan APK. |
| BUG-007 | Profil EAS menggunakan konfigurasi klien Firebase Sprint 4 yang cocok dengan `google-services.json`. Endpoint Sandbox lokal terverifikasi. | URL backend publik, pembangunan APK dengan akses akun EAS, jangkauan HP, dan delivery webhook publik menunggu akses. |
| BUG-008 | Frontend memprioritaskan timestamp jadwal, memakai waktu WIB untuk sesi lama, dan menghormati jam akhir. Backend memvalidasi waktu pembukaan serta menutup sesi bertimestamp yang sudah habis. | Batas mulai/akhir dan siklus sesi teruji pada unit serta Rules. |
| BUG-009 | Rules workspace membatasi profil langsung pada akun sendiri. Backend menyediakan identitas minimum untuk roster, penempatan, dan tagihan sesuai scope. Pembacaan percobaan pembayaran tidak dibuka lintas akun. | Tes Rules dan API mencakup Asprak, Aslab, Praktikan lain, dan pengunjung anonim. Rules tambahan yang memerlukan backend matang masih berada di workspace. |
| BUG-010 | Penempatan batch membedakan simpan, sudah sesuai, dan konflik. Perpindahan eksplisit memvalidasi tujuan dan menulis riwayat secara atomik. | Uji ulang impor, konflik, pindah, dan larangan penghapusan lab tujuan. Impor ulang live tidak mengubah penempatan. |
| BUG-011 | Opsi antrean evaluasi ditulis bersamaan dengan presensi. Worker mengulang evaluasi tertunda dan memakai ID tagihan/event tetap. | Uji integrasi menyimpan presensi saat worker mati dan memulainya kemudian. Satu tagihan dan satu event terbentuk. Live API mengembalikan satu evaluasi dan hasil idempoten. |
| BUG-012 | Perubahan jadwal masuk antrean tahan restart. Worker memulihkan pembukaan dan keputusan izin, serta mencoba ulang saat token berubah. | Unit menguji worker, payload, dan pemulihan perubahan jadwal. Kamera dan izin diuji di Chrome. Pengiriman push FCM fore/background/killed masih memerlukan perangkat uji. |
| BUG-013 | Registrasi membuat satu peran awal. Asprak baru pending dan email yang sudah terdaftar dapat masuk dengan peran sah. Halaman login mengarahkan permintaan peran ke pengelola. | Role yang salah dan penulisan profil/role yang tidak sah diuji di Rules. |
| BUG-014 | Dependensi native tak terpakai dihapus. Versi paket transitif rentan diperbarui. ESLint dicatat sebagai dependensi pengembangan. | `npm audit --omit=dev --audit-level=low` melaporkan 0 kerentanan pada lockfile hasil perbaikan. APK fisik masih perlu uji regresi. |
| BUG-015 | Fixture Rules lama diselaraskan dengan kontrak Sprint 4. Tes tambahan memakai dokumen dengan jadwal server, penempatan, snapshot lab, dan scope aktif. | Unit, Rules terisolasi, dan pengujian Chrome dipakai kembali. Tiga tes jalur enrollment NIM lama berstatus skip karena penempatan Aslab menggantikan fitur tersebut. |
| BUG-016 | Presensi Chrome memakai pembacaan posisi dari Geolocation browser dan membersihkan watch pada tiap hasil. Izin situs, provider tidak tersedia, serta timeout dibedakan. | Chrome menguji koordinat sintetis di dalam dan di luar radius. Cek lokasi asli pada HP dan pada jaringan pengguna masih perlu dilakukan. |
| BUG-017 | Backend menyimpan satu atau beberapa sesi dalam transaksi, mendeteksi overlap per `labId`, dan memperbarui jadwal secara atomik. Batas akhir sesi sebelumnya dapat menjadi jam mulai sesi berikutnya. | Live API membuktikan satu dari dua jadwal bertabrakan diterima, jadwal bersebelahan diterima, dan edit bentrok ditolak. Tes terisolasi memeriksa rollback seri dan idempotensi. |

### Firebase aktif dan fixture yang dipertahankan

- Rules presensi aktif pada ruleset `bfa05fbf-fed1-440d-a3ae-cc51d3f2830e`. Ruleset sebelum publikasi `a4c7f618-ac44-4618-9669-f27295bc23b7`. Publikasi mempertahankan jalur operasi lama yang belum bergantung pada backend baru.
- Mata kuliah `[UJI] Regresi Sprint 1–4` memakai ID `qa-web-20261203`, kelas `qa-web-20261203-b`, dan lab `[UJI] Lab Presensi A`. Sesi `qa-web-20261203-lokasi`, `qa-web-20261203-qr`, dan `qa-web-20261203-izin` adalah fixture yang bisa dibuka melalui detail atau riwayat. Data tersebut, termasuk hasil presensi, izin, dan checkout Sandbox uji, sengaja dipertahankan.
- Akun dipakai dari daftar demo pemilik. Lokasi fixture merupakan titik sintetis untuk browser. Untuk mengulang presensi pada HP, buat sesi baru dengan satu akun peserta yang belum presensi dan gunakan lab yang koordinatnya sesuai tempat pengujian.
- Untuk uji lokal, jalankan `npm run backend` dan `npm run web`. Browser pengembangan di `localhost` menggunakan backend port `8787` jika URL khusus belum ditetapkan. Pada HP, `EXPO_PUBLIC_BACKEND_URL` harus menunjuk alamat backend yang bisa dijangkau dari HP. Deploy backend dan indeks Firestore sebelum mengaktifkan Rules lengkap dari workspace. Build Android membawa profil Firebase Sprint 4.

### Cakupan verifikasi

Hasil di atas menggabungkan uji unit, suite Rules pada Firestore loopback, Chrome ber-viewport ponsel, Firebase Auth/Firestore asli, dan API Sandbox yang dipanggil lewat handler Node lokal. Penerimaan APK fisik, sensor GPS nyata, notifikasi FCM lintas lifecycle, dan callback HTTPS dari Midtrans memerlukan akses tersendiri. Bukti ini belum menggantikan kriteria 148 baris yang menunggu perangkat atau koneksi eksternal.

[Rules workspace](../firestore.rules) · [Operasional lab dan jadwal](../backend/src/lab-operations.mjs) · [Antrean presensi](../backend/src/attendance-processor.mjs) · [Suite aturan](../tests/firestore.rules.test.mjs)
