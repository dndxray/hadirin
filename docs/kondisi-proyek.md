# Kondisi Proyek dan Konteks Handoff

Diperiksa dari kode `main` **`1bd53d7`**, 26 November 2026. Ini daftar kondisi implementasi yang perlu dibaca sebelum memulai pekerjaan baru. **Bukan instruksi untuk langsung memperbaiki, menjalankan migrasi, atau mengubah Firebase.**

## 1. Konteks manusia dan pekerjaan

- Pengguna adalah **Caesar**, programmer praktikan, bukan pemilik seluruh konfigurasi layanan tim.
- Sprint 1 membangun prototipe dummy; Sprint 2 menambahkan Firebase/izin; Sprint 3 menambahkan lokasi, lab, Maps, QR, dan notifikasi.
- Pada Sprint 3 PM adalah Fadhil. Dinda mengerjakan lab/Maps dan menyediakan build tim. Caesar mengerjakan Presensi, validasi lokasi, receiver notifikasi, dan scan QR. Elza mengerjakan hubungan lab–sesi, event notifikasi, dan QR asisten.
- Branch fitur Caesar `feature/location-attendance-and-notifications` sudah pernah di-push pengguna dan digabung ke main. Baca branch/status saat ini, jangan menganggap sesi baru masih berada pada branch tersebut.
- Pengguna sudah mempunyai akses Console dan memasang build dari tim, tetapi itu tidak membuktikan konfigurasi server atau modul APK persis sesuai checkout terbaru.
- Dokumentasi ini disiapkan agar sesi percakapan baru dapat memahami proyek tanpa mengulang seluruh chat.

## 2. Keputusan dan preferensi kerja pengguna

1. Pada tahap memahami, cukup baca dan jelaskan; jangan langsung mengubah kode.
2. Untuk implementasi yang kelak diminta, gunakan branch baru dengan nama berbasis fitur seperti branch tim. Jangan push tanpa permintaan. Commit fitur pernah diminta dalam pekerjaan sebelumnya, tetapi tugas membaca baru bukan izin membuat commit.
3. Pengujian manual didahulukan di web memakai konfigurasi yang ada, lalu HP untuk kemampuan native. Jangan otomatis membuat akun/data demo atau menyalakan emulator agar terlihat berhasil.
4. Perubahan Firebase bersama, koleksi/field baru, Rules, deployment, dan kredensial harus dikoordinasikan. Izin menambah data pada tugas terdahulu bukan otorisasi permanen untuk sesi AI baru.
5. Jangan mengganti tampilan atau workflow di luar permintaan tanpa alasan/bukti yang dibahas. Pengguna pernah mengalami perubahan tambahan yang merusak alur Home/Riwayat.
6. `.gitignore`, `ai/`, dan `belajar/` dapat berisi pekerjaan pribadi. Baca `git status`; jangan memasukkan semuanya dengan `git add .`, menghapus, atau membatalkan perubahan yang tidak terkait.
7. Artefak ekspor/log uji besar sudah dibersihkan sebelumnya. Sumber tes kecil tetap dipertahankan; jangan menghasilkan bundle/screenshot besar tanpa kebutuhan.

## 3. Yang ada pada kode

Auth email/password, profil dan pemilihan role, halaman pending, CRUD kelas/peserta, pemetaan NIM–UID, CRUD/kontrol sesi, rekap real-time, presensi transaksi, Riwayat, pengajuan/keputusan izin, classifier lokal, CRUD lab, Maps native, halaman Presensi khusus, GPS/radius, scanner/penampil QR, registrasi push token, receiver native, serta notifikasi kegiatan Firestore tersedia sebagai jalur kode.

Kata **ada** tidak berarti seluruh bagian cocok atau telah diuji produksi. Berikut batas penting yang dapat ditelusuri dari pembaca/pemanggil aktif.

## 4. Temuan terbuka dari kode

Prioritas di bawah adalah usulan untuk membaca risiko, bukan backlog perbaikan yang sudah diperintahkan pengguna. “Statis” berarti bukti berasal dari kode; bukan reproduksi pada Firebase/HP.

| ID | Prioritas | Kondisi dan dampak | Sumber utama/batas bukti |
| --- | --- | --- | --- |
| K01 | Tinggi | Form/service asisten menulis `radiusM`, validator/Rules memakai `attendanceRadiusMeters` atau radius lab. Radius pilihan sesi belum pasti efektif. | `SessionFormModal`, `assistant-service`, `sessionRadius`, Rules. Statis. |
| K02 | Tinggi | QR asisten `{app,type:presensi,sessionId}` berbeda dari parser aktif yang memerlukan tipe/version/token. Scan dari penampil sekarang ditolak parser. | `SessionQRModal`, `attendance-screen`, `attendance-qr-scanner`, `parseAttendanceQr`. Statis; kamera fisik belum diuji di dokumentasi. |
| K03 | Tinggi | Popup aktivitas lab memakai data contoh `lab-a`/`lab-b`, belum sesi Firestore. Jadwal nyata tidak memperbarui aktivitas popup. | `lab-info-sheet`, `lab-dummy-data`. Statis. |
| K04 | Tinggi | Event membuat dokumen Firestore, receiver membuat notifikasi lokal. Belum ditemukan sender Expo/FCM remote pada jalur ini. | `notification-service`, `notification-listener`. Tidak membuktikan push saat aplikasi ditutup. |
| K05 | Menengah | Jenis/payload notifikasi kegiatan berbeda dari router push; notifikasi lokal tidak membawa payload routing tersebut. Dua modul mengatur handler foreground. | `notification-routing`, `notification-device`, `notification-listener`. Perlu uji native setelah integrasi disepakati. |
| K06 | Tinggi | File Rules berisi dua definisi `validLab` serta dua blok lab. Perlu konsolidasi dan verifikasi compiler/deployment. | `firestore.rules`. Tidak ada bukti bahwa isi file ini persis aturan aktif di Console atau sudah berhasil di-publish. |
| K07 | Kritis | `isAsisten()` memeriksa role tanpa `approved`; pengguna dapat mengubah daftar roles melalui jalur yang perlu ditinjau. UI pending belum menjamin otorisasi server. Pembatasan mata kuliah UI juga tidak otomatis berlaku pada seluruh mutasi Rules. | `auth-context`, `roles`, Rules. Risiko eskalasi hak harus ditelaah, bukan diloloskan dengan read/write publik. |
| K08 | Menengah | Profil menawarkan Ubah NIM, tetapi Rules tidak membolehkan NIM terisi diganti. Format UI 14 angka, pencarian/Rules masih mendukung legacy. | Profil, `nim.ts`, enrollment, Rules. Tidak boleh mengklaim edit NIM pasti berhasil. |
| K09 | Tinggi | Kebutuhan API AI pengajar belum dipenuhi: klasifikasi memakai model lokal dan prioritas kata kunci. Worker berada pada client asisten, bukan server selalu aktif. | `services/ai`, `processPendingPermissionAi`, `AsistenContext`. API/kontrak pengajar belum tersedia pada kode. |
| K10 | Tinggi | Label status berdasar jam dapat berbeda dari `status` tersimpan yang diwajibkan Presensi/Rules. Sinkronisasi bergantung pemanggilan client asisten, bukan scheduler backend. | `session-status`, `syncSessionStatuses`, Home/detail, service presensi. |
| K11 | Menengah | Home memfilter minggu/status dan Timestamp; error beberapa listener hanya masuk console sehingga kosong dapat membingungkan. Profil AuthContext tidak live-listen setiap perubahan persetujuan/peran. | Home, `asisten-home`, `auth-context`. Jangan menyimpulkan semua daftar kosong masalah jaringan. |
| K12 | Menengah | Master `courses` dan `matkul`/`matkul_diampu` masih dua jalur. Fallback courses dapat menyembunyikan data kosong/error. | `src/lib/courses.ts`, halaman Kelas. |
| K13 | Menengah | Hapus lab terpakai dicegah UI/query, bukan referential integrity server. Tidak ada cascade otomatis; snapshot membantu Riwayat tetapi tidak memperbaiki referensi aktif. | Service CRUD lab, class-sync, Rules. |
| K14 | Tinggi untuk operasi | Utilitas audit/backfill membaca kredensial Firebase CLI dan dapat mengakses server; mode penerapan dapat mengubah data/peran. Dry-run bukan sepenuhnya lokal. | `scripts/audit-session-participants.mjs`, `backfill-user-roles.mjs`. Jangan mengeksekusi saat onboarding; nilai kredensial tidak perlu disalin. |
| K15 | Menengah | Plugin lokasi/kamera tercantum ganda. APK lama bisa tidak memuat modul/config terbaru; remote push masih memerlukan kredensial layanan. | `app.json`, `app.config.ts`, `eas.json`, package. Ini kebutuhan review, bukan bukti semua build pasti gagal. |

Komponen scanner alternatif dan modal presensi manual ada, tetapi pencarian pemakai belum menemukannya terhubung pada route aktif. Jangan memasukkannya sebagai workflow selesai atau menganggapnya jalan pintas sah melewati GPS.

## 5. Ketidakpastian yang tidak dapat dijawab dari file lokal

| Hal | Bukti tambahan yang diperlukan bila diminta |
| --- | --- |
| Project Firebase efektif pada perangkat | Konfigurasi build/Metro yang benar, tanpa menyebarkan secret. |
| Rules aktif | Pemeriksaan Console/deployment oleh pihak berwenang. |
| Isi koleksi/UID/roster di server | Pembacaan yang diizinkan, bukan data dummy yang diciptakan AI. |
| APK Dinda cocok dengan checkout | Identitas build/dependency native dan hasil runtime. |
| Peta/provider benar pada HP | Konfigurasi layanan peta dan uji perangkat. |
| Token dan remote push sampai | Kredensial sender, payload, receipt, serta uji perangkat. |
| API AI pengajar | URL/kontrak yang benar, format request–response, dan cara autentikasi yang aman. |

Tidak perlu meminta password, token Expo, service-account key, atau refresh token untuk menjelaskan arsitektur. Ketiadaan akses Console tidak boleh diganti dengan klaim bahwa server sudah diperiksa.

## 6. Status bukti verifikasi

- Dokumen dibuat melalui pembacaan repo dan riwayat Git; tidak ada perubahan data Firebase, deployment Rules, sender push, atau build cloud.
- Pada perapihan 26 November 2026, pemeriksaan 14 file Markdown (root README/PROMPT dan docs) lulus untuk link relatif, anchor daftar isi, tabel, fence diagram, dan karakter kontrol/encoding.
- `npx tsc --noEmit` selesai dengan exit code 0. `npx expo lint` selesai dengan exit code 0: tidak ada error, satu warning baseline dependency `currentUser` pada `src/app/(tabs)/kelas.tsx:207`. Tidak ada perubahan source aplikasi pada perapihan dokumentasi ini.
- Ada laporan unit/Rules/UI terisolasi dari branch Caesar sebelum merge. Itu bukti historis untuk snapshot tersebut, bukan jaminan `main` sekarang telah lulus seluruh suite.
- Tes SDK mock bukan bukti GPS/kamera fisik atau push background sudah lulus. Export JavaScript bukan APK/IPA.
- Status dependency audit produksi tidak diverifikasi ulang oleh penulisan dokumentasi ini. Jangan mengubah mayor package dengan `audit fix --force` tanpa review.

## 7. Cara melanjutkan pada sesi baru

1. Baca [PROMPT.md](PROMPT.md), `AGENTS.md`, lalu indeks dan rujukan kondisi terkini.
2. Cocokkan `HEAD` serta perubahan lokal dengan snapshot dokumentasi.
3. Tunjukkan pemahaman alur dan hubungan data dengan bukti file; pisahkan kebutuhan tugas, implementasi, dan hasil uji.
4. Jika pengguna hanya meminta memahami, berhenti pada penjelasan dan temuan. Jangan langsung menutup K01–K15 dengan modifikasi.
5. Jika kemudian diminta perubahan, pastikan lingkup, branch, kontrak tim, dampak data, dan verifikasi yang diizinkan. Pembaruan server/koleksi/field bukan efek samping yang boleh diasumsikan.

Dokumen ini menggantikan asumsi dalam percakapan panjang. Ia tidak mengalahkan permintaan terbaru pengguna atau pemeriksaan source terbaru.
