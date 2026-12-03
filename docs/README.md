# Pusat Dokumentasi Hadirin

Acuan kondisi kode: `main` **`1bd53d7`**, diperiksa 26 November 2026. Jika checkout sudah berubah, baca kode terbaru sebelum memakai kesimpulan dokumen ini. Dokumentasi tidak membuktikan isi Firebase Console, deployment Rules, atau keadaan APK yang terpasang.

## Mulai dari mana?

- **AI pada sesi percakapan baru:** baca [panduan konteks Hadirin](PROMPT.md). Tugas awalnya hanya memahami, bukan memperbaiki.
- **Ingin mengerti proyek sekarang:** baca enam rujukan utama di bawah secara berurutan.
- **Ingin mempelajari perkembangan tugas:** baca dokumentasi per sprint di bawah, termasuk rencana Sprint 4.
- **Ingin menjelaskan kontribusi Caesar:** gunakan catatan kontribusi, bukan menjadikannya kontrak integrasi terbaru.

## Presentasi database

Gunakan [visualisasi database](gambar/database/visualisasi-database.md) untuk lima diagram PNG/SVG, tabel seluruh relasi, contoh dokumen, dan bahan jawaban presentasi. [Halaman presentasi offline](gambar/database/visualisasi-database.html) dapat dibuka langsung di browser. Gambar menggambarkan skema berdasarkan kode.

## Rujukan utama kondisi terkini

| Urutan | Dokumen | Menjawab pertanyaan |
| --- | --- | --- |
| 1 | [Arsitektur](arsitektur.md) | Aplikasi ini dibuat dengan apa, halamannya di mana, provider dan service berhubungan bagaimana? |
| 2 | [Database Firestore](database-firestore.md) | Koleksi/field apa yang dipakai, apa arti UID/NIM, bagaimana data saling terkait? |
| 3 | [Firebase dan setup](firebase-dan-setup.md) | Apa beda Auth, Firestore, Expo/EAS, APK, Metro, env, dan Rules? Bagaimana menjalankannya? |
| 4 | [Integrasi dan alur](integrasi-dan-alur.md) | Apa yang terjadi dari klik pengguna sampai data tersimpan, GPS/QR diperiksa, dan notifikasi ditampilkan? |
| 5 | [Kondisi proyek](kondisi-proyek.md) | Fitur mana yang ada, integrasi mana yang belum cocok, apa batas bukti pengujian? |
| 6 | Halaman ini | Bagaimana memilih rujukan, dan catatan lama dipindahkan ke mana? |

Untuk mencegah dua versi penjelasan, skema menjadi tanggung jawab `database-firestore.md`, setup/otorisasi menjadi tanggung jawab `firebase-dan-setup.md`, dan daftar temuan terkini ber-ID ada pada `kondisi-proyek.md`. Dokumen alur menjelaskan urutan kerja, bukan menetapkan skema baru.

## Dokumentasi per sprint

| Dokumen | Cakupan | Cara memperlakukannya |
| --- | --- | --- |
| [Sprint 1 umum](sprint-1.md) | SRS-01–06, identitas dummy, UI, state, navigasi, alur kedua peran. | Historis; tidak mengharapkan Firebase/GPS. |
| [Sprint 2 umum](sprint-2.md) | SRS-01–21, akun, kelas, sesi, presensi, izin, AI, Rules. | Menjelaskan evolusi dan batas implementasi Firebase. |
| [Sprint 3 umum](sprint-3.md) | SRS-22–37, lab, Maps, GPS, QR, notifikasi. | Penjelasan tugas lengkap pada snapshot 26 November; temuan aktif dilacak di `kondisi-proyek.md`. |
| [Sprint 4 umum](sprint-4.md) | SRS-38–74, Aslab, penempatan lab, presensi, denda, Midtrans Sandbox, dan push. | Rencana sprint. Pemilik dan kriteria selesai setiap SRS ada di [dokumen pembagian Sprint 4](Hadirin-Pembagian-Sprint-4.md). |

## Kontribusi Caesar

| Dokumen | Isi khusus |
| --- | --- |
| [Sprint 1 Caesar](sprint-1-caesar.md) | SRS-05/06, data lokal, modal, state/ref, riwayat sendiri, dan commit historis. |
| [Sprint 2 Caesar](sprint-2-caesar.md) | Migrasi presensi/riwayat ke Firestore, izin, UID, Rules, feedback, dan integrasi NIM. |
| [Sprint 3 Caesar](sprint-3-caesar.md) | Halaman Presensi, GPS/radius, penerimaan push, scanner QR, dan batas kepemilikan. |

Ketiga dokumen ini menjelaskan siapa mengerjakan apa. Jangan menganggap kontrak awal suatu branch mengalahkan kode yang kemudian digabungkan.

## Catatan yang digabungkan/dihapus

| Nama lama | Alasan tidak dipakai lagi | Penggantinya |
| --- | --- | --- |
| `firebase-nim-setup.md` | Mencampur setup lama, NIM contoh lama, dan Home berbasis kelas yang sudah berubah. | Skema/pemetaan NIM pada Database; setup/error pada Firebase; sejarah pada Sprint 2. |
| `izin-navigation.md` | Laporan pemulihan navigasi pada satu commit, bukan kondisi aktif. | Arsitektur route dan alur pengajuan/pemeriksaan izin. |
| `TUGAS_SPRINT1_ASISTEN.md` | Prompt penugasan historis dengan batas file/Git yang bukan aturan proyek saat ini. | Sprint 1 umum; aturan operasional tetap `AGENTS.md`. |
| `PRD Perbaikan Aplikasi Presensi Praktikum.md` | Rencana perbaikan lama berisi contoh koleksi/aturan yang berbeda dari implementasi. | Pemetaan SRS per sprint dan daftar temuan berdasarkan kode. |
| `ai/README_AI.md` | Contoh aplikasi sentimen terpisah dan perintah latihan yang berkasnya tidak tersedia pada direktori itu. | Bagian AI pada Integrasi; lokasi model aktif tetap `src/services/ai`. |

Versi lama yang sudah dilacak Git dapat diperiksa lewat riwayat Git. Tidak ada kode aplikasi, model, dataset, atau data Firebase yang ikut dihapus. `docs/ai/requirements.txt` tetap sebagai artefak daftar dependensi Python historis, **bukan dependensi menjalankan aplikasi mobile**.

## Hierarki sumber kebenaran

1. Permintaan pengguna saat ini dan aturan kerja yang berlaku pada `AGENTS.md`.
2. Checkout dan kode yang benar-benar dibaca, beserta `package.json`, konfigurasi, dan file Rules.
3. Bukti runtime/deployment yang tersedia dan diizinkan untuk diperiksa.
4. Dokumentasi kondisi terkini di atas.
5. Dokumen sprint/commit historis.

Untuk keadaan server, file lokal bukan pengganti bukti Console. Jika dokumentasi dan kode berbeda, laporkan perbedaannya; jangan mengubah aplikasi hanya agar sesuai teks.

## Cara menjaga dokumentasi

- Setelah perubahan disetujui, perbarui dokumen pemilik topik dan status temuan yang terkait.
- Cantumkan tanggal/commit bukti. Jangan menyalin hasil tes lama sebagai hasil pengujian baru.
- Jangan menaruh password, isi env asli, token perangkat, refresh token, atau private key pada dokumen.
- Gunakan diagram teks agar bisa dibaca tanpa ekstensi Mermaid.
- `docs` ditujukan sebagai konteks tim dan boleh dilacak Git; `belajar/` adalah catatan pribadi yang tetap di-ignore.
