# Handoff perbaikan Hadirin Sprint 1–4

**Pembaruan 3 Desember 2026 (lanjutan).** Seluruh perubahan lokal dipindahkan ke branch `fix/sprint-1-4-perbaikan` (belum commit dan belum push; `main` tetap pada HEAD `b062ec1`). Fixture bertanda `[UJI]` / `qa-web-20261203*` sudah dibersihkan dari Firebase `hadirin-sprint4` dan diganti data dummy realistis (`demo-*`) memakai 26 akun tim yang diberikan pengguna.`.gitignore`, `README.md`, sejumlah perubahan dokumen, dan perbaikan awal `device-location.ts` sudah ada sebelum putaran ini. Cocokkan diff per file sebelum staging.

Lihat [catatan audit tambahan BUG-001 sampai BUG-017](Audit-Sprint-1-4.md#31-perbaikan-dan-pengujian-ulang-3-desember-2026) untuk rincian perubahan. Relasi mata kuliah, lab, kelas, penempatan, dan peserta sesi yang sekarang masih berlaku. Rancangan `courseLabs`, penghapusan pilihan mata kuliah dari Kelola Lab, dan penempatan multi-lab untuk satu Asprak per mata kuliah tetap backlog sesuai arahan pengguna. Fixture dummy dipertahankan atas permintaan pengguna.

## Pekerjaan yang sudah dilakukan

- **Presensi.** Pertahankan pembacaan Geolocation Chrome yang memakai watch dan callback browser sendiri. Rules menerima dokumen lab seed dengan `id` yang cocok, mengecek waktu server, menggunakan snapshot lab sesi, dan menahan perubahan field ketepatan waktu dari client. Konfirmasi menunggu Firestore, lalu Riwayat menerima record. [Lokasi](../src/services/device-location.ts) · [Service presensi](../src/services/practitioner-service.ts) · [Rules](../firestore.rules)
- **Jadwal dan lab.** Backend menangani buat/ubah jadwal, seri atomik, bentrok per ID lab, pembukaan sesi dengan roster scoped, penutupan otomatis, dan penghapusan lab kosong. Konflik muncul sebagai pesan di modal saat menyimpan. Backend juga menangani simpan/pindah penempatan melalui transaksi dan mencatat riwayat pindah. [Operasi backend](../backend/src/lab-operations.mjs) · [Form sesi](../features/asisten/components/SessionFormModal.tsx) · [Entry point backend](../backend/server.mjs)
- **Hak akses, dashboard, dan Maps.** Rules workspace membatasi profil langsung pada pemilik. API memberi data profil minimum sesuai scope. UI Aslab memfilter mata kuliah/lab, menghitung UID unik, menampilkan aktivitas sesi, serta memakai kalender WIB dan `paidAt` pada keuangan. Popup Maps mengambil jadwal dari `labId` dan role yang aktif. [Direktori scoped](../backend/src/user-directory.mjs) · [Dashboard](<../src/app/(aslab)/dashboard.tsx>) · [Keuangan](<../src/app/(aslab)/keuangan.tsx>) · [Maps](../src/hooks/use-lab-sessions.ts)
- **Auth, pembayaran, dan notifikasi.** Registrasi baru punya satu peran dan Asprak baru menunggu persetujuan. Checkout dan riwayat diperiksa per pemilik. Pencatatan `evaluationPending` membuat worker dapat memulihkan denda saat backend menyala kembali. Perubahan jadwal ditulis ke antrean tahan restart. [Auth](../src/context/auth-context.tsx) · [Worker presensi](../backend/src/attendance-processor.mjs) · [Worker notifikasi](../backend/src/notification-worker.mjs)
- **Build dan dependensi.** EAS development, preview, dan production memakai profil Firebase Sprint 4 bersama. `firebase.json` merujuk file indeks. Dependensi native yang tidak dipakai dihapus. `npm audit --omit=dev --audit-level=low` melaporkan 0 kerentanan. [Build](../eas.json) · [Dependencies](../package.json) · [Indeks](../firestore.indexes.json)

## Yang sudah aktif di Firebase

Hanya paket Rules presensi & kompatibilitas (`bfa05fbf-fed1-440d-a3ae-cc51d3f2830e`) yang aktif di `hadirin-sprint4` agar pengujian langsung dari web/HP tetap berjalan meski server backend lokal tidak selalu menyala. **Seluruh 9 indeks komposit di `firestore.indexes.json` sudah berhasil di-deploy ke `hadirin-sprint4`.** Rilis Rules sebelumnya `a4c7f618-ac44-4618-9669-f27295bc23b7`.

Rules lengkap di [firestore.rules](../firestore.rules) menutup penulisan langsung `sessions`, penghapusan `labs`, penulisan `labAssignments`, dan pembacaan profil orang lain karena dipindahkan ke backend (`backend/server.mjs`). Publikasikan penuh [firestore.rules](../firestore.rules) ke `hadirin-sprint4` **hanya setelah** `backend/server.mjs` di-host pada URL HTTPS publik dan `EXPO_PUBLIC_BACKEND_URL` terpasang pada konfigurasi app/`eas.json`. Sementara backend belum dijalankan terus-menerus, client mencoba endpoint backend lebih dulu lalu otomatis fallback aman ke Firestore selama Rules kompatibilitas masih aktif.

Data dummy bersih di `hadirin-sprint4` (seluruh fixture `[UJI]` / `qa-web-20261203*` sudah dihapus):
- Mata kuliah aktif (`ppk`, `strukdat`, `daspro`, `basdat`, `dasis`, `sisop`, `ml`) dengan `aslabScopes` untuk `caesarfs@gmail.com` dan `dindai@gmail.com`.
- Penempatan `Elza Khoirisma Carrynda` & `Fadhil Yaafi Widodo` (Asprak), serta 22 akun Praktikan di kelas/lab `ppk` (`Lab B`, `Lab E PPK (FSM)`, `Lab Cadangan Kosong`).
- Sesi contoh (`demo-ppk-open-ontime`, `demo-strukdat-qr-late`, `demo-daspro-fadhil-open`, `demo-ppk-outside-radius`, `demo-ppk-upcoming-fadhil`, `demo-ppk-closed-history`) beserta contoh presensi, izin pending/approved, tagihan belum lunas (`Raffi` Rp10.000) & lunas (`Rizky` Rp10.000 `HDR-DEMO-PAID-001`), dan notifikasi inbox. Kredensial Firebase Admin dan Midtrans Sandbox tersedia di konfigurasi lokal yang diabaikan Git.

## Bukti terakhir

| Pemeriksaan | Hasil |
| --- | --- |
| Unit | 54 lulus, 0 gagal (termasuk 3 test baru di [tests/placement-csv.test.mjs](../tests/placement-csv.test.mjs)). |
| Rules/operasional Firestore loopback | 55 test (`tests/firestore.rules.test.mjs` di emulator `demo-hadirin`): 52 lulus, 0 gagal, 3 skip untuk enrollment NIM lama Asprak yang sudah digantikan oleh penempatan. |
| Typecheck dan lint | `npx tsc --noEmit` dan `npx expo lint` selesai dengan exit code 0. |
| Expo export Android/Web | Export berhasil ke `%TEMP%\hadirin-verified-20261203-export`. Android menghasilkan bundle Hermes dan web menghasilkan halaman serta bundle JS. |
| Chrome UI live `hadirin-sprint4` (tanpa backend berjalan) | Lulus: penempatan `/distribusi` langsung memuat mata kuliah & profil praktikan tanpa `Failed to fetch`, `/keuangan` menampilkan nama mata kuliah (`Lab B · PPK`), klik tagihan membuka [keuangan-detail/[billId]](<../src/app/keuangan-detail/[billId].tsx>) tanpa mental ke `/dashboard`, tambah & hapus lab kosong `/labs` berjalan bersih, serta data `[UJI]` sudah bersih. |
| Chrome & Firebase asli (dengan handler Sandbox) | Lulus: seluruh 26 akun login (`password123`), presensi lokasi dalam/luar radius, sesi tutup, riwayat presensi, pengajuan & review izin, `/tagihan` & detail tagihan, checkout Snap Sandbox, serta kontrol sesi/kelas/izin Asprak. |
| Settlement, webhook, dan perangkat | Checkout Sandbox tercipta dan tersimpan. Settlement resmi melalui webhook publik, rollout penuh `firestore.rules` (setelah backend HTTPS aktif), GPS fisik, kamera lintas HP, dan FCM foreground/background/terminated menunggu koneksi publik & APK di HP fisik. |

Server tes Metro, backend loopback, dan Firestore loopback yang diluncurkan pada putaran ini sudah dihentikan. Data uji di Firebase masih ada. Screenshot dan skrip sesi uji ada di `%TEMP%` dengan nama `hadirin-live-regression`, `hadirin-live-roles-retest-20261203.py`, `hadirin-live-api-20261203.mjs`, dan `hadirin-regression-seed-20261203.mjs`.

## Lanjutan perbaikan dan titik menunggu koneksi/perangkat

Tambahan perbaikan yang telah diselesaikan pada branch `fix/sprint-1-4-perbaikan` (belum commit/push):
- Guard peran `asprak` diselaraskan pada [AsistenContext.tsx](../features/asisten/AsistenContext.tsx) dan [(asisten)/_layout.tsx](<../src/app/(asisten)/_layout.tsx>).
- Profil praktikan pada [profil.tsx](<../src/app/(tabs)/profil.tsx>) dan [edit-profile-modal.tsx](../src/components/edit-profile-modal.tsx>) mengunci NIM yang sudah terisi (`readonly`, tanpa tombol `Ubah NIM`).
- Modal impor CSV lab ([LabCsvImportModal.tsx](../features/lab-management/LabCsvImportModal.tsx)) menyediakan tombol unduh `Template CSV`.
- Preview impor CSV penempatan ([placement-csv.ts](../features/aslab/placement/placement-csv.ts), [PlacementPreview.tsx](../features/aslab/placement/PlacementPreview.tsx), [PlacementScreen.tsx](../features/aslab/placement/PlacementScreen.tsx), [lab-assignment.ts](../src/types/lab-assignment.ts)) menandai konflik penempatan lain sebagai `error` (menu Pindah) serta menyediakan toggle lewati/ikutkan baris; mata kuliah awal `PlacementScreen` juga tidak lagi di-hardcode `'web'` melainkan mengikuti scope Aslab aktif.
- Fallback backend aman + deteksi host dev LAN (`expo-constants`) pada [backend-client.ts](../src/services/backend-client.ts), [profile-directory.ts](../src/services/profile-directory.ts), [lab-service.ts](../features/lab-management/lab-service.ts) (termasuk filter `courseId` sesuai Rules saat cek referensi hapus lab), [lab-assignment-service.ts](../src/services/lab-assignment-service.ts), dan [assistant-service.ts](../src/services/assistant-service.ts).
- Detail tagihan Aslab dipindah dari grup `(aslab)` Tabs ke root Stack [keuangan-detail/[billId].tsx](<../src/app/keuangan-detail/[billId].tsx>) dan [keuangan.tsx](<../src/app/(aslab)/keuangan.tsx>) menampilkan nama mata kuliah pada filter lab.
- Copy non-peserta di [detail-sesi.tsx](../src/app/detail-sesi.tsx), opsi peran `'asprak'` di [daftar.tsx](../src/app/daftar.tsx), serta guard `Stack.Protected` di [_layout.tsx](../src/app/_layout.tsx) diselaraskan.

Langkah berikutnya yang masih menunggu koneksi/perangkat:
1. Sediakan URL HTTPS publik untuk `backend/server.mjs` (`EXPO_PUBLIC_BACKEND_URL` dan Midtrans Sandbox Notification URL), lalu publikasikan penuh [firestore.rules](../firestore.rules) ke `hadirin-sprint4`.
2. Build Android via EAS (`eas.json` profil `firebase-sprint4`) dan uji di HP Android fisik untuk GPS, kamera QR lintas perangkat, deep link Snap `hadirin://tagihan/...`, webhook settlement Midtrans, serta push FCM lintas lifecycle.
