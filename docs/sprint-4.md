# Sprint 4 — Aslab, Presensi, Denda, dan Pembayaran

Dokumentasi umum tim Hadirin untuk **SRS-38 sampai SRS-74**. Rancangan ini memakai `main` **`c89d925`** sebagai acuan kode pada 28 November 2026. Role Aslab, penempatan per lab, penagihan, dan pembayaran di bawah ini adalah pekerjaan Sprint 4. Status implementasi dan hasil uji perlu dicatat setelah masing-masing bagian dikerjakan.

Untuk pemilik, batas pekerjaan, dan kriteria selesai **setiap SRS**, gunakan [dokumen pembagian Sprint 4](Hadirin-Pembagian-Sprint-4.md). Untuk memahami fitur yang diwarisi, baca [Sprint 3](sprint-3.md) dan cek codebase sesuai commit acuan.

## Daftar isi

1. [Tujuan dan peran](#1-tujuan-dan-peran)
2. [Peta SRS dan tanggung jawab](#2-peta-srs-dan-tanggung-jawab) · [Transisi Asisten dan pekerjaan bawaan](#transisi-asisten-dan-pekerjaan-bawaan)
3. [Firebase dan hubungan data](#3-firebase-dan-hubungan-data)
4. [Impor dan perpindahan penempatan](#4-impor-dan-perpindahan-penempatan)
5. [Sesi, presensi, dan denda](#5-sesi-presensi-dan-denda)
6. [Pembayaran Sandbox dan push](#6-pembayaran-sandbox-dan-push)
7. [Kerja paralel dan uji gabungan](#7-kerja-paralel-dan-uji-gabungan)
8. [Keputusan tim dan asumsi terbuka](#8-keputusan-tim-dan-asumsi-terbuka)

## 1. Tujuan dan peran

Sprint 4 menghubungkan manajemen lab dengan pelaksanaan praktikum. Penempatan menentukan siapa yang mengikuti dan mengelola sesi. Presensi yang sah menyediakan waktu untuk menentukan keterlambatan. Jika terlambat, praktikan mendapat satu tagihan yang dapat dibayar melalui Midtrans Sandbox.

| Peran | Tanggung jawab di aplikasi |
| --- | --- |
| **Aslab** (Asisten Laboratorium) | Mengelola lab, cakupan presensi, toleransi terlambat, dan penempatan praktikan serta Asprak pada mata kuliah yang ditugaskan. Memantau kegiatan dan riwayat keuangan dalam cakupan tersebut. |
| **Asprak** (Asisten Praktikum) | Melihat kelas dan jadwal yang ditugaskan, membuka dan menutup sesi, memeriksa rekap serta memutuskan izin pada lab yang menjadi tanggung jawabnya. |
| **Praktikan** | Melihat sesi yang diikuti, melakukan presensi atau mengajukan izin, serta melihat dan membayar tagihan sendiri. |

Kode acuan masih mengenal `asisten` dan `praktikan`. Form lab sudah dapat menyimpan koordinat dan radius. Presensi sudah memakai transaksi Firestore, ID sesi dan UID, serta waktu server. Maps sudah membaca data kelas dari Firestore, sementara dashboard Sprint 4 perlu membaca pertemuan aktual dari `sessions` berdasarkan `labId`. [Peran saat ini](../src/utils/roles.ts) · [Presensi saat ini](../src/services/practitioner-service.ts) · [Pembacaan data Maps](../src/hooks/use-lab-sessions.ts)

## 2. Peta SRS dan tanggung jawab

**Caesar adalah PM.** Caesar membagi SRS, mencatat keputusan pemandu dan waktu perpindahan proyek, serta menerima laporan dan bukti uji. Dinda, Elza, dan Fadhil mengerjakan setup teknis, implementasi, pengujian, serta PR masing-masing.

| SRS | PIC | Fokus |
| --- | --- | --- |
| **38–53** | **Dinda** · 16 SRS | Modul Aslab dari Auth, setup Firebase, lab, tiga impor CSV dan pemindahan sampai dashboard kegiatan/keuangan baca-saja. Melanjutkan Auth, kelas, lab dan Maps. |
| **54–56, 59, 61–62, 71–72** | **Elza** · 8 SRS | Operasional Asprak, kelas dan jadwal, sesi dan rekap, izin, serta satu pengirim push untuk kegiatan dan pembayaran. Melanjutkan sesi terkait lab dan notifikasi Sprint 3. |
| **57–58, 60, 63–70, 73–74** | **Fadhil** · 13 SRS | Presensi tervalidasi, penentuan keterlambatan, penagihan, UI praktikan, backend checkout, webhook, dan riwayat pembayaran. Melanjutkan pekerjaan rekap dan Rules serta menangani integrasi Midtrans yang baru. |

### Transisi Asisten dan pekerjaan bawaan

Kelola Lab, pengaturan radius, dan distribusi peserta lewat NIM pindah ke Aslab. CRUD master kelas dilepas dari Asprak. Dinda menyediakan referensi kelas di database baru, sedangkan Elza menyediakan daftar kelas Asprak yang dibatasi penempatan. Asprak tetap mengelola buka/tutup sesi, rekap, dan keputusan izin dalam cakupannya. Tombol edit profil dan lonceng Beranda dari Sprint 3 dapat dipakai kembali. [Daftar transisi per fitur dan PIC](Hadirin-Pembagian-Sprint-4.md#transisi-fitur-asisten-sprint-3-ke-sprint-4)

Pekerjaan yang perlu ditutup mencakup **push di perangkat** oleh Elza, **aktivitas Maps berbasis ID lab** oleh Dinda, dan **sinkronisasi radius serta uji QR/lokasi** oleh Fadhil. Tombol cepat Presensi dan pemilihan otomatis satu sesi sudah ada. Keduanya diuji ulang bersama kelancaran jadwal dan scroll daftar peserta pada data Sprint 4. [Rincian status, bukti kode, dan kriteria selesai](Hadirin-Pembagian-Sprint-4.md#pekerjaan-sprint-3-yang-dibawa-minggu-ini)

## 3. Firebase dan hubungan data

Rencana tim memakai **proyek Firebase Sprint 4 terpisah** untuk Auth dan Firestore dengan seed demo baru. Proyek lama menjadi arsip Sprint 1–3 setelah tim menyepakati perpindahan. Dinda menyiapkan proyek, master, akun, Rules, dan indeks. Fadhil menyambungkan backend dan Sandbox. Elza memverifikasi build dan push perangkat. [Urutan setup dan bukti siap](Hadirin-Pembagian-Sprint-4.md#urutan-setup-dan-bukti)

### Alur data

```text
Mata kuliah → kelas dan lab
UID akun + lab + mata kuliah → penempatan praktikan dan Asprak
Kelas + lab + kebijakan → sesi dan daftar UID peserta
Sesi + UID praktikan → presensi atau pengajuan izin
Presensi terlambat → satu tagihan → percobaan pembayaran
Tagihan baru atau hasil bayar terverifikasi → event push ke UID pemilik
```

| Data | Hubungan yang dibutuhkan |
| --- | --- |
| Profil dan cakupan Aslab | UID menjadi identitas akun. Aslab hanya bisa mengelola mata kuliah yang ditugaskan. Penetapan peran dan cakupan lewat pengelola berwenang. |
| Lab dan penempatan | Lab memiliki `courseId`, koordinat, radius, dan usulan `graceMinutes`. Penempatan menghubungkan UID pengguna dengan mata kuliah dan lab. Untuk praktikan, kelas juga menjadi konteks sesi. |
| Sesi dan presensi | Sesi menyimpan `classId`, `labId`, `assistantId`, `participantIds`, waktu terjadwal, dan status. Saat buka, alur berwenang mengambil peserta dari penempatan kelas dan lab lalu menyalin daftar UID serta kebijakan lab. Presensi dan izin mengacu ke pasangan sesi dan UID. |
| Tagihan, percobaan pembayaran, dan event | Tagihan mengacu ke presensi, UID, sesi, mata kuliah, dan lab. Percobaan pembayaran mengacu ke tagihan serta ID order gateway. Event membawa ID tagihan, jenis perubahan, dan UID penerima. |

Nama koleksi, field, pemilik penulisan, dan diagram hubungan tersedia di [kontrak data Sprint 4](Hadirin-Pembagian-Sprint-4.md#skema-firestore-dan-kontrak-penulisan). [Kamus Firestore lama](database-firestore.md) tetap menjadi rujukan untuk data Sprint 1–3.

## 4. Impor dan perpindahan penempatan

Aslab mendapat tiga alur impor **CSV UTF-8** dengan template terpisah. Form tunggal dan impor memakai aturan validasi yang sama untuk masing-masing jenis data.

| Template | Konteks yang dipilih Aslab | Yang dihasilkan |
| --- | --- | --- |
| Laboratorium | Mata kuliah | Satu atau beberapa dokumen lab dengan informasi lokasi dan radius. |
| Praktikan | Lab tujuan | Penempatan UID praktikan setelah NIM pada CSV cocok dengan satu akun. |
| Asprak | Lab tujuan | Penempatan UID akun yang memiliki peran Asprak. |

Setelah file dibaca, aplikasi menampilkan preview yang bisa di-scroll. Aslab dapat menerima, melewati, memperbaiki, dan melengkapi tiap baris. Saat konfirmasi, sistem memvalidasi ulang identitas, cakupan, dan duplikasi sebelum menyimpan baris yang diterima.

Untuk demo, Dinda menyiapkan **minimal 20 akun praktikan yang bisa login** di proyek Firebase Sprint 4, dengan prioritas Kelas B. Simpan NIM sebagai teks. Saat demo, Aslab mengimpor CSV untuk menempatkan UID akun tersebut ke lab. Sandi disiapkan dalam langkah terpisah di luar CSV. Uji login dan akses sesi pada beberapa akun yang mewakili skenario demo.

**SRS-45.** Aslab memindahkan praktikan atau Asprak antar-lab dalam mata kuliah yang dikelolanya. Tanggal dan jam sesi tetap sama. Penempatan baru berlaku untuk sesi yang belum dibuka. Sesi berjalan tetap dapat ditutup oleh Asprak penanggung jawab yang tercatat, dan riwayat tetap utuh.

## 5. Sesi, presensi, dan denda

1. **Buka sesi.** Asprak membuka sesi sesuai penempatan dan tanggung jawabnya. Elza menyelaraskan UID peserta dengan data Dinda dan menyimpan salinan kebijakan yang berlaku untuk sesi. Listener praktikan mengikuti status `upcoming`, `open`, atau `closed`. Presensi berhenti setelah jam selesai meski layar Asprak ditutup.
2. **Validasi presensi.** Fadhil mempertahankan pemeriksaan kepesertaan, status `open`, radius, validasi QR jika metode QR dipakai, serta anti-duplikasi. Waktu kehadiran tepercaya berasal dari server.
3. **Nilai keterlambatan.** Batasnya adalah `scheduledStartAt + graceMinutes`. Jika sesi dijadwalkan pukul 08.00 dengan toleransi 10 menit, contoh check-in pukul 08.10.00 masih tepat waktu. Pukul 08.10.01 sudah terlambat.
4. **Buat tagihan.** Backend membuat satu tagihan nominal tetap untuk setiap presensi yang terlambat. Gunakan ID presensi yang stabil agar pemrosesan ulang tidak menggandakan tagihan.
5. **Catat izin disetujui.** Rekap menampilkan praktikan sebagai **tidak hadir dengan izin** berdasarkan keputusan Asprak. Skenario ini bebas denda keterlambatan dan tidak membuat catatan hadir.

Elza menampilkan hasilnya pada rekap Asprak. Dinda membangun dashboard Aslab dari sesi Elza dan ringkasan tagihan Fadhil. Dashboard menggunakan sesi aktual untuk aktivitas berlangsung dan mendatang, serta filter hari, minggu, dan bulan untuk riwayat. Pemasukan pada riwayat keuangan dihitung dari tagihan yang terverifikasi lunas, dengan `paidAt` sebagai acuan periode bayar.

## 6. Pembayaran Sandbox dan push

**Fadhil** menyiapkan akun Midtrans yang terverifikasi dan memilih **Sandbox** di dashboard. Rancangan Hadirin memakai **Snap Redirect**. [Panduan pemandu](https://github.com/Doctor3131/ppk-rn-expo-58/blob/main/docs/Pertemuan%204/Payment%20Gateway.md) · [Panduan Snap](https://docs.midtrans.com/docs/snap-snap-integration-guide)

1. Praktikan membuka tagihan sendiri. Backend memeriksa UID pemilik dan mengambil nominal tagihan dari Firestore. Server Key dipakai di backend.
2. Backend membuat atau melanjutkan percobaan yang masih aktif, lalu mengembalikan URL checkout untuk dibuka aplikasi.
3. Midtrans mengirim webhook. Backend memverifikasi hasil dan mencocokkan ID order serta nominal sebelum memperbarui percobaan pembayaran dan tagihan. Status yang tampil di aplikasi berasal dari hasil verifikasi yang disimpan. [Verifikasi webhook Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks)
4. Pembayaran berhasil mengubah tagihan menjadi `paid`. Waktu hadir dan status keterlambatan tetap utuh. Riwayat menampilkan sesi, tanggal tagihan, nominal, waktu transaksi, dan status setelah aplikasi dibuka ulang.
5. Fadhil menerbitkan event setelah tagihan dibuat atau hasil bayar terverifikasi. **Elza** memproses push ke pemilik tagihan melalui pengirim backend yang sama dengan event sesi dan izin. Event berulang memakai ID yang sama untuk mencegah pemrosesan ganda. [Pengiriman push Expo](https://docs.expo.dev/push-notifications/sending-notifications/)

Status sesi, hasil presensi, status tagihan, dan status percobaan pembayaran disimpan terpisah. Satu tagihan hanya boleh punya satu checkout aktif pada satu waktu. Percobaan baru dapat dibuat ketika status percobaan sebelumnya sudah mengizinkan percobaan ulang.

## 7. Kerja paralel dan uji gabungan

Sepakati kontrak ID, field, dan status di awal. Masing-masing programmer dapat mulai memakai fixture atau mock. Pengujian login dan integrasi memakai akun Firebase di proyek Sprint 4.

| PIC | Mulai dengan | Serah terima |
| --- | --- | --- |
| Dinda | Akun tiga peran, master dan CSV contoh, serta data tiruan sesi dan tagihan. | Firebase, cakupan Aslab, kebijakan lab, penempatan, dashboard, Rules dan rute utama. |
| Elza | Data contoh penempatan, sesi, izin, dan event. | Sesi dengan UID peserta dan kebijakan tersimpan, keputusan izin, rekap, serta handler dan rute push. |
| Fadhil | Contoh sesi terbuka, presensi, dan respons gateway tiruan. | Tagihan, percobaan pembayaran, endpoint checkout, ringkasan keuangan untuk Dinda, event untuk Elza, dan entrypoint backend. |

Pada uji gabungan, periksa impor akun demo dan login beberapa praktikan, perpindahan praktikan dan Asprak tanpa mengubah jadwal, penolakan akses lintas mata kuliah atau lab, presensi tepat di batas toleransi, satu keterlambatan sampai dibayar, dan satu izin yang disetujui. Ulangi webhook pembayaran untuk memastikan tagihan dan event tidak diproses ganda. Uji penerimaan dan tap push memakai perangkat serta build yang sesuai. [Kriteria uji per SRS](Hadirin-Pembagian-Sprint-4.md#uji-terpisah-lalu-uji-satu-alur)

## 8. Keputusan tim dan asumsi terbuka

| Topik | Status |
| --- | --- |
| **SRS-45** | Tim memilih praktikan dan Asprak. Brief menyebut Aslab pada kalimat perpindahan, tetapi penempatan per lab dijelaskan untuk Asprak. Interpretasi tim mengikuti pembagian peran tersebut. |
| **Akun praktikan demo** | Semua praktikan yang diimpor untuk demo memiliki akun yang bisa login. Dinda menyiapkan minimal 20 akun tersebut sebelum impor, dengan prioritas Kelas B. |
| **Kebijakan denda** | Rancangan memakai toleransi per lab yang disalin ke sesi dan nominal tetap dalam rupiah. Tim menyepakati nilai demo sebelum uji gabungan. |
| **Cakupan penempatan Asprak** | Usulan awal satu penempatan aktif per mata kuliah. Konfirmasi kebutuhan penempatan di beberapa lab sebelum menetapkan skema. |

Catatan keputusan dan rujukan tugas tersedia di [bagian akhir dokumen pembagian](Hadirin-Pembagian-Sprint-4.md#yang-dikunci-sebelum-penggabungan).
