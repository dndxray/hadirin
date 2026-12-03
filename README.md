# Hadirin

Aplikasi praktikum React Native + Expo untuk asisten dan praktikan, dikembangkan bertahap sampai Sprint 3. Firebase Authentication menangani akun; Cloud Firestore menyimpan data. Lokasi, Maps, QR, dan infrastruktur notifikasi sudah ditambahkan, dengan beberapa integrasi yang masih perlu diselaraskan.

## Mulai memahami proyek

- **Sesi AI baru:** baca [panduan konteks Hadirin](docs/gambar/database/PROMPT.md). Tugas awalnya hanya memahami, bukan mengubah atau menjalankan migrasi.
- **Dokumentasi tim:** mulai dari [docs/README.md](docs/README.md).
- **Struktur kode:** [Arsitektur](docs/arsitektur.md).
- **Skema/relasi data:** [Database Firestore](docs/database-firestore.md).
- **Bahan presentasi database:** [Diagram, PNG/SVG, dan panduan](docs/gambar/database/visualisasi-database.md).
- **Konfigurasi dan cara menjalankan:** [Firebase dan setup](docs/firebase-dan-setup.md).
- **Alur fitur aktif:** [Integrasi dan alur](docs/integrasi-dan-alur.md).
- **Batas implementasi:** [Kondisi proyek](docs/kondisi-proyek.md).

Sejarah tugas umum tersedia pada [Sprint 1](docs/sprint-1.md), [Sprint 2](docs/sprint-2.md), dan [Sprint 3](docs/sprint-3.md). Catatan kontribusi Caesar dipisahkan pada indeks agar tidak disalahartikan sebagai kontrak final seluruh tim.

## Menjalankan untuk pengujian manual

Gunakan konfigurasi Firebase tim yang sah pada `.env.local`, lalu:

```bash
npm install
npx expo start --web --clear
```

Untuk HP dengan development build terbaru yang cocok:

```bash
npx expo start --dev-client --tunnel --clear
```

Scan QR Metro dan buka Hadirin, bukan Expo Go. Ini berbeda dari QR sesi yang dipindai dari halaman Presensi. Operasi aplikasi pada Firebase tim dapat menulis data nyata; jangan membuat/menghapus data pengujian tanpa otorisasi.

## Aturan pengembangan

Baca [AGENTS.md](AGENTS.md) sebelum perubahan. Cocokkan API/dependensi dengan versi Expo pada `package.json`; utamakan mobile dan Expo Router. Jangan menjalankan reset-project, skrip administrasi, seed, deployment Rules, atau fixture hanya untuk memahami repo.

Lint dan typecheck:

```bash
npx tsc --noEmit
npx expo lint
```

Dokumentasi acuan disusun dari `main` `1bd53d7` pada 26 November 2026. Periksa source terbaru jika checkout berbeda. Source lokal tidak membuktikan Rules aktif di Console, konfigurasi APK, API AI pengajar, atau push produksi sudah bekerja.
