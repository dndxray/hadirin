# Pembagian kerja Sprint 4

**Hadirin · 28 November 2026 · SRS-38 sampai SRS-74**

Hadirin menambah peran Aslab, penempatan lab, pemantauan sesi, serta denda dan pembayaran Sandbox. Dokumen ini memberi setiap SRS satu penanggung jawab, batas pekerjaan, dan cara memeriksa hasilnya.

**Aslab (Asisten Laboratorium)** mengelola lab dan penempatan pengguna dalam mata kuliah yang ditugaskan. **Asprak (Asisten Praktikum)** mengelola pelaksanaan sesi, presensi, dan izin di lab yang ditugaskan.

> **Caesar sebagai PM**
>
> Membagi SRS dan tugas lanjutan, mencatat keputusan pemandu, menyepakati waktu perpindahan proyek bersama tim, dan menerima bukti uji. Dinda, Elza, dan Fadhil mengerjakan setup teknis, implementasi, pengujian, dan PR masing-masing.

| Programmer | SRS yang dipegang | Cakupan dan kaitan dengan sprint sebelumnya |
| --- | --- | --- |
| **Dinda** · [Manajemen](#role-aslab-dan-impor-data) · [Dashboard](#dashboard-aslab) | **38–53** · 16 SRS | Modul Aslab dari Auth dan setup Firebase, lab dan penempatan, tiga impor, sampai dashboard baca-saja. Melanjutkan Auth dan kelas Sprint 2 serta lab dan Maps Sprint 3. |
| **Elza** · [Sesi Asprak](#kelas-jadwal-dan-sesi-asprak) · [Rekap, izin, dan push](#rekap-izin-dan-notifikasi) | **54–56, 59, 61–62, 71–72** · 8 SRS | Operasional Asprak dan satu jalur push untuk kegiatan serta pembayaran. Melanjutkan sesi, izin, lonceng, dan notifikasi Sprint 3. |
| **Fadhil** · [Presensi, denda, dan checkout](#validasi-denda-dan-checkout) · [Status dan histori](#status-histori-dan-pemulihan) | **57–58, 60, 63–70, 73–74** · 13 SRS | Presensi tervalidasi, keterlambatan, tagihan, checkout, webhook, dan histori. Melanjutkan rekap dan Rules Sprint 1–2. Midtrans adalah pekerjaan baru. |

Jumlah SRS menunjukkan cakupan. Dinda menggunakan kembali komponen preview dan validasi untuk tiga impor. Porsi Elza juga meliputi pembuktian push pada perangkat, dan Fadhil memegang integrasi backend Sandbox.

1. [Transisi fitur Asisten](#transisi-fitur-asisten-sprint-3-ke-sprint-4) menyebut menu yang pindah, diganti, atau dipertahankan.
2. [Pekerjaan Sprint 3 yang dibawa](#pekerjaan-sprint-3-yang-dibawa-minggu-ini) mencatat sisa integrasi dan cek regresi minggu ini.
3. [Cara mulai paralel](#mulai-tanpa-menunggu-modul-lain) dan tabel tiap SRS memuat batas PR.
4. [Database baru](#database-baru-dan-batas-data), [kontrak antarmodul](#sambungan-dan-kewenangan), dan [uji gabungan](#uji-terpisah-lalu-uji-satu-alur) menjadi acuan integrasi.


## Transisi fitur Asisten Sprint 3 ke Sprint 4

Acuan transisi adalah `main` **`c89d925`** pada 28 November 2026. Role lama `asisten` menjadi Asprak untuk pekerjaan operasional. Aslab mendapat kewenangan pengelolaan pada mata kuliah yang ditugaskan.

| Fitur Asisten di Sprint 3 | Perlakuan di Sprint 4 | PIC |
| --- | --- | --- |
| **Kelola Lab dari Maps** · tambah, ubah, hapus lab, atur koordinat dan radius | Pindah ke pengelolaan **Aslab**. Cabut tombol dan kewenangan tulis dari Maps Asprak. Asprak tetap dapat melihat lokasi lab dalam cakupannya. | Dinda · SRS-38–40, 46, 48 |
| **Tambah/hapus peserta dari Kelola Kelas lewat NIM** dan daftar peserta pada dokumen kelas | Pindah ke **Distribusi Aslab**. Gunakan penempatan UID per mata kuliah, kelas, dan lab untuk praktikan. Asprak melihat roster sesi tanpa aksi tambah/hapus. Form tunggal, preview CSV, dan pemindahan memakai penempatan yang sama. Jalur lama yang menyalin peserta dari dokumen kelas ke sesi diganti dengan pembacaan penempatan saat sesi dibuka. | Dinda · SRS-41–45, 48 |
| **CRUD master kelas** dari menu Kelola Kelas | Keluarkan aksi buat, ubah, dan hapus master kelas dari Asprak. Dinda menyiapkan data referensi mata kuliah dan kelas pada proyek baru. Daftar kelas Asprak menjadi baca-saja dan bersumber dari penempatan. UI CRUD master kelas baru berada di luar cakupan SRS ini. | Dinda · master kelas. Elza · daftar Asprak SRS-54 |
| **Jadwal dan detail sesi** · buka/tutup, rekap, izin, tampilkan QR | Pertahankan di **Asprak** sesuai kelas/lab yang ditugaskan. Asprak membuka pada jam yang sah dan sesi berakhir sesuai jadwal. Aksi edit jadwal yang sudah ada hanya untuk sesi `upcoming` di cakupannya. Ganti aksi hapus sesi yang sudah berjalan atau selesai dengan penutupan dan riwayat. | Elza · SRS-54–56, 59, 61–62 |
| **Pemilihan lab dan radius ketika membuat sesi** | Batasi pilihan lab pada penempatan Asprak. Ganti pengaturan radius sesi dari form dengan salinan radius dan grace period yang ditetapkan Aslab ketika sesi dibuka. | Elza · penulisan sesi SRS-55. Dinda · konfigurasi lab SRS-46–47 |
| **Popup aktivitas lab di Maps dan pemantauan kegiatan** | Pemantauan lintas lab menjadi dashboard **Aslab**. Gunakan `labId` dan `courseId` untuk aktivitas lab. Tampilan Maps yang dipakai Asprak dan praktikan mendapat hasil sesuai aksesnya. | Dinda · SRS-50–52 |
| **Edit profil, lonceng Beranda, dan Riwayat Izin** dari update Elza | Pakai kembali komponen dan pola tampilan. Sesuaikan rute/akses dengan peran baru. Lonceng dipakai lagi oleh satu alur notifikasi kegiatan dan pembayaran. | Dinda · Auth dan rute. Elza · izin dan notifikasi |
| **Presensi praktikan melalui lokasi/QR dan Riwayat** | Pertahankan aksi Presensi yang sudah ada. Tambahkan validasi snapshot sesi, keterlambatan, dan tagihan. Waktu presensi dan histori dibaca terpisah dari status pembayaran. | Fadhil · SRS-57–58, 60, 63–70, 73–74 |

Referensi layar dan data lama. [Kelola Kelas](<../src/app/(tabs)/kelas.tsx>) · [Maps](<../src/app/(tabs)/maps.tsx>) · [Form sesi](../features/asisten/components/SessionFormModal.tsx) · [Detail sesi](../src/app/detail-sesi.tsx) · [Validasi peran](../src/utils/roles.ts)

## Pekerjaan Sprint 3 yang dibawa minggu ini

Push perangkat menjadi prioritas karena pembuktian end-to-end masih dibutuhkan. Dua masalah integrasi lain terlihat langsung di source. Poin yang solusi awalnya sudah masuk diperiksa ulang setelah alur Sprint 4 tersambung. Kerjakan pada modul target di bawah.

| Status di `main` | Pekerjaan minggu ini dan kriteria selesai | PIC |
| --- | --- | --- |
| **Push belum terbukti pada perangkat.** Lonceng, inbox Firestore, registrasi token, penerima, dan pemanggilan Expo Push sudah ada. Pengiriman masih dipanggil dari aplikasi dan hasil kirim belum dipantau. | Pindahkan pengiriman kegiatan dan pembayaran ke satu pengirim backend Elza di Sprint 4. Uji buka sesi, perubahan jadwal, dan keputusan izin lebih dulu memakai akun proyek Sprint 4. Periksa token, hasil kirim, penerimaan foreground dan saat aplikasi ditutup, serta tap ke akun/rute yang benar. Baru uji event tagihan dan pembayaran. [Pengiriman saat ini](../src/services/notification-service.ts) · [Penerima push](../src/context/notification-context.tsx) | **Elza** · terkait SRS-30, 33–36, 71–72 |
| **Pemetaan lab dan kelas belum stabil.** Popup Maps mengambil `classes` dengan `room == labName`, bukan sesi berdasarkan ID lab. | Ganti sumber aktivitas di dashboard dan popup sekali di Sprint 4. Uji dua lab dengan nama yang sama atau nama diganti. Kelas A/B dan Lab 1/2 tampil sesuai ID dan penempatan fixture. [Pembaca Maps saat ini](../src/hooks/use-lab-sessions.ts) | **Dinda** · SRS-51–52, lanjutan SRS-24 |
| **Kontrak radius sesi belum sinkron.** Form/service menulis `radiusM`. Validator dan Rules memakai `attendanceRadiusMeters` atau fallback ke lab. | Pakai `attendanceRadiusMeters` pada sesi yang sudah dibuka sebagai nama snapshot final. Fadhil memeriksa hasil lokasi di dalam dan di luar batas dengan sesi contoh. Elza mengisi field itu melalui alur buka sesi SRS-55. [Service sesi](../src/services/assistant-service.ts) · [Validator](../src/utils/attendance-location.ts) · [Rules](../firestore.rules) | **Fadhil** · penerimaan validasi SRS-60, lanjutan SRS-32 |
| **QR dan GPS perlu satu uji fisik.** Pembuat dan pemindai QR sudah ada di source. Catatan tim sebelumnya belum membuktikan scan dari sesi yang memiliki lab pada perangkat. | Uji QR asli yang keluar dari sesi, lokasi valid, token sesi lain, lokasi di luar radius, dan percobaan kedua. Lakukan pada build perangkat dan akun demo. Satu kontrak QR dipakai untuk pembuat di sesi dan pemindai. [Pembuat QR](../src/app/detail-sesi.tsx) · [Pemindai dan presensi](../src/components/attendance-screen.tsx) | **Fadhil** · SRS-60, lanjutan SRS-31/37 |
| **Akses cepat Presensi dan pemilihan otomatis sudah ada di source.** Beranda punya tombol Presensi dan satu sesi aktif dipilih langsung. | Pertahankan pada data Sprint 4. Uji nol, satu, dan beberapa sesi aktif milik praktikan. Saat pilihan tunggal, satu tap dari Beranda langsung membuka sesi yang benar. [Beranda](<../src/app/(tabs)/home.tsx>) · [Pemilihan sesi](../src/components/attendance-screen.tsx) | **Fadhil** · SRS-60 |
| **Scrollable peserta, jadwal, dan profil perlu cek ulang pada alur baru.** Roster lama sudah memakai ScrollView. Flicker jadwal masih berupa laporan dan butuh reproduksi di ponsel. | Dinda uji scroll dengan 20+ baris di preview CSV. Elza uji kunjungan ulang ke Jadwal, roster sesi 20+ peserta, batas buka/tutup, Edit Profil, dan alur izin. Perbaiki flicker bila muncul pada Jadwal Sprint 4. [Daftar lama](<../src/app/(tabs)/kelas.tsx>) · [Jadwal Asisten](../src/app/jadwalasisten.tsx) | **Dinda** · preview SRS-44. **Elza** · operasional SRS-54–56, 62 |

Pemisahan login berdasarkan peran sudah diperbaiki di `c89d925`. Dinda memasukkannya sebagai cek regresi Auth Sprint 4 bersama uji akun Asprak pending dan penolakan lintas mata kuliah. Rules lama masih menerima hak `isAsisten()` berdasarkan role tanpa syarat persetujuan, sehingga aturan hak akses baru masuk pekerjaan SRS-38/48/61. Model AI izin yang dipakai sampai Sprint 3 tetap menjadi pendukung UI izin. Elza menindaklanjuti API pengajar bila pemandu masih mewajibkannya sebagai sisa Sprint 2. [Aturan lama](../firestore.rules) · [Catatan AI izin](sprint-2.md)

## Mulai tanpa menunggu modul lain

Sepakati field dan contoh dokumen pada hari pertama. Masing-masing programmer bisa mulai dengan fixture atau mock yang mengikuti kontrak. Uji login dan integrasi memakai akun Firebase nyata yang disiapkan khusus di proyek Sprint 4.

| PIC | Mulai mandiri | Wilayah PR dan serah terima |
| --- | --- | --- |
| **Dinda** | Mulai Auth tiga peran, CRUD lab dan tiga template dari data contoh. Gunakan mock sesi dan ringkasan tagihan untuk dashboard. Setup proyek dapat berjalan bersamaan dengan pengerjaan fitur. | Auth, konfigurasi proyek, modul Aslab, lab/Maps, master dan penempatan, dashboard, serta Rules dan navigasi root. Serahkan fixture scope, lab, kelas dan penempatan. |
| **Elza** | Mulai daftar kelas dan sesi dari fixture penempatan. Bangun pengirim push dari payload contoh sesi, izin, tagihan, dan hasil bayar. Uji registrasi build/perangkat saat proyek siap. | Modul operasional Asprak, jadwal, sesi, izin, rekap, inbox, token, pengirim push dan rute tap. Serahkan fixture sesi terbuka, keputusan izin dan modul handler push. |
| **Fadhil** | Mulai validator dan kalkulasi dari fixture sesi/izin, lalu verifikasi satu checkout Midtrans Sandbox dengan data contoh. Gunakan respons gateway tiruan untuk uji status dan retry. | Presensi praktikan, denda, UI/endpoint pembayaran, webhook dan entrypoint backend. Serahkan ringkasan tagihan untuk Dinda dan payload event untuk Elza. |

Dinda menggabungkan Rules dan rute root. Elza dan Fadhil menyerahkan rute, kebutuhan akses, serta kasus uji per koleksi kepada Dinda. Fadhil mendaftarkan handler push yang diserahkan Elza di entrypoint backend. Masing-masing PIC menguji alur yang dimilikinya.

Dahulukan fondasi akun dan penempatan, satu sesi yang bisa dibuka, satu checkout Sandbox, dan push kegiatan pada perangkat. Dashboard, halaman pembayaran, dan event bisa dikerjakan dari fixture sambil menunggu integrasi.

Branch yang disarankan adalah `feature/aslab-lab-management`, `feature/lab-operations-and-notifications`, dan `feature/attendance-fines-and-payments`.

## Role Aslab dan impor data

**Dinda · bagian 1/3**

Dinda memakai kembali bagian Auth dan form lab yang masih sesuai, lalu menambahkan cakupan mata kuliah, penempatan UID, serta tiga alur impor.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-38** | **Akun dan hak Aslab**<br>Tambahkan peran aslab pada Auth, profil, dan navigasi. Kenali Asprak pada proyek baru. Penetapan peran dan mata kuliah dilakukan oleh pengelola berwenang. | Aslab membuka manajemen untuk mata kuliah yang ditugaskan. Praktikan, Asprak tanpa peran Aslab, dan Aslab mata kuliah lain ditolak oleh Rules. |
| **SRS-39** | **CRUD laboratorium**<br>Kelola nama, informasi lokasi, koordinat, dan radius lab pada mata kuliah yang dipilih. Simpan ID mata kuliah. Pertahankan rujukan sesi yang sudah tercatat. | Tambah, lihat, ubah, dan hapus lab yang belum dirujuk. Lab yang masih dirujuk dilindungi. Penghapusan lab tidak menyeret sesi atau histori pengguna. |
| **SRS-40** | **Tambah lab secara tunggal dan massal**<br>Gunakan form tunggal dan impor CSV khusus lab. Aslab memilih satu mata kuliah untuk seluruh batch. Pakai validasi data yang sama untuk dua jalur. | Satu lab bisa dibuat lewat form. Satu file dapat menambah beberapa lab ke mata kuliah pilihan. Baris bermasalah punya alasan yang dapat diperbaiki. |
| **SRS-41** | **Penempatan praktikan**<br>Buat form tunggal dan impor CSV praktikan terpisah. Cocokkan NIM dengan akun praktikan secara unik lalu simpan UID, courseId, dan labId penempatan. | Akun yang cocok masuk ke lab tujuan. NIM kosong, tidak ditemukan, ganda, atau sudah punya penempatan yang berkonflik tampil jelas di preview. |
| **SRS-42** | **Penempatan Asprak**<br>Buat form tunggal dan impor CSV Asprak terpisah. Cocokkan akun Asprak yang sudah ada, misalnya lewat email akun. Simpan peran pada penempatan. | Asprak yang disetujui dapat ditempatkan ke lab yang dikelola Aslab. Akun dengan peran berbeda atau target di luar cakupan ditolak. |
| **SRS-43** | **Tiga template unduhan**<br>Sediakan CSV UTF-8 untuk lab, praktikan, dan Asprak. Jelaskan kolom wajib dan sertakan contoh sintetis. NIM diproses sebagai teks. | Ketiga tombol mengunduh template masing-masing. Setiap template bisa dibaca oleh importernya sendiri dan menampilkan baris di preview. |

> **Batas impor akun**
>
> Dinda menyiapkan akun Firebase Auth demo sekaligus di proyek Sprint 4 sebelum demo. CSV mencocokkan NIM ke UID akun yang sudah tersedia, lalu menyimpan penempatan lab. Sandi demo disiapkan di luar file CSV.

Siapkan minimal 20 baris praktikan demo, utamakan Kelas B. Usulan kolomnya `nim`, `nama`, dan `email` demo. Semua praktikan dalam CSV memiliki akun yang bisa login. Uji login beberapa akun yang mewakili skenario demo. Uji login dengan akun Firebase yang disiapkan di proyek Sprint 4. Gunakan daftar Kelas B yang ditetapkan pemandu dan alamat akun demo yang disetujui tim.

| File template | Kolom awal | Acuan konfirmasi |
| --- | --- | --- |
| Laboratorium | `nama_lab`, `lokasi`, `latitude`, `longitude`, `radius_meter` | Satu mata kuliah dipilih di layar untuk batch tersebut. |
| Praktikan | `nim`, `nama`, `email` | Mata kuliah, kelas, dan lab tujuan dipilih di layar. NIM adalah kunci pencocokan akun. Nama dan email membantu verifikasi saat preview. |
| Asprak | `email`, `nama` | Mata kuliah dan lab tujuan dipilih di layar. Cocokkan email dengan akun Asprak yang sudah disetujui. |

Kolom contoh menjadi kontrak awal Dinda. Sandi disiapkan terpisah dan preview menampilkan alasan baris yang belum bisa ditempatkan.

## Validasi, pemindahan, dan UI

**Dinda · bagian 2/3**

Penempatan berpusat pada UID. CSV adalah masukan untuk proses yang sama dengan form tunggal. Data yang sudah terkait dengan histori dipertahankan.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-44** | **Review baris sebelum simpan**<br>Tampilkan daftar yang bisa di-scroll untuk menerima, melewati, mengedit, dan melengkapi baris. Validasi ulang saat konfirmasi. Tampilkan hasil per baris. | Baris yang dilewati atau belum valid tidak tersimpan. Baris yang diterima dan valid tersimpan setelah konfirmasi. Kegagalan sebagian dapat ditangani per baris. |
| **SRS-45** | **Perpindahan penempatan antar-lab**<br>Aslab dapat memindahkan praktikan atau Asprak antar-lab dalam mata kuliah yang sama. Catat lab asal, lab tujuan, dan waktu efektif. | Jadwal tetap. Penempatan baru berlaku untuk sesi yang belum dibuka. Sesi yang sedang berjalan tetap dapat ditutup oleh Asprak yang tercatat sebagai penanggung jawab. Riwayat sesi tetap utuh. |
| **SRS-46** | **Lokasi dan radius presensi**<br>Aslab mengatur latitude, longitude, informasi lokasi, dan radius meter pada lab yang dikelola. Validasi bentuk dan rentang. Elza mengambil nilainya untuk sesi. | Koordinat di luar rentang dan radius tidak valid ditolak. Konfigurasi lab valid dapat dipakai saat sesi baru dibuka dan dibaca validator presensi. |
| **SRS-47** | **Grace period**<br>Tambahkan pengaturan toleransi dalam menit. Rencana ini menaruhnya di lab agar dapat dikonfigurasi Aslab. Elza menyalin nilai berlaku ke sesi saat dibuka. | Nilai 0 dapat disimpan. Nilai negatif atau format tidak valid ditolak. Konfigurasi baru berlaku untuk sesi berikutnya, sesuai acuan yang ditetapkan. |
| **SRS-48** | **Validasi, duplikasi, dan Rules**<br>Validasi single dan bulk, batasi penulisan per role dan mata kuliah, dan cegah penempatan ganda saat dua request bersamaan. Dinda menggabungkan perubahan Rules tim. | Ulang impor tidak menggandakan data. Aslab tidak dapat menulis di luar mata kuliahnya atau mengubah role sendiri. Pengujian Rules memakai data sintetis. |
| **SRS-49** | **Finalisasi UI manajemen**<br>Rapikan layar lab, distribusi, detail validasi per baris, serta konfigurasi presensi. Sediakan umpan balik saat memuat, kosong, validasi, sukses, dan gagal. | Aslab bisa menyelesaikan alur di layar ponsel. Kesalahan satu baris mudah ditemukan. Tombol simpan memberi status jelas selama proses. |

> **Serah terima Dinda**
>
> Sediakan fixture scope Aslab, master, lab dan penempatan, tiga template CSV, serta dashboard baca-saja yang memakai kontrak sesi dan tagihan. Uji satu skenario pemindahan, satu impor ulang, dan akses lintas mata kuliah. Data yang dibutuhkan Elza tercantum pada [Database baru](#database-baru-dan-batas-data) dan [Kontrak antarmodul](#sambungan-dan-kewenangan).

## Dashboard Aslab

**Dinda · bagian 3/3**

Dinda memegang seluruh pemantauan Aslab bersama modul pengelolaan. Mulai dari contoh penempatan, `sessions`, dan `fineBills`. Dashboard memakai cakupan mata kuliah Dinda, sesi Elza, dan tagihan Fadhil.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-50** | **Ringkasan Aslab per mata kuliah**<br>Tampilkan jumlah lab dan jumlah UID praktikan unik dari penempatan aktif dalam cakupan mata kuliah Aslab. | Ringkasan mengikuti mata kuliah yang dipilih. Praktikan tidak terhitung dua kali. Data mata kuliah lain tidak masuk hasil. |
| **SRS-51** | **Aktivitas aktual per lab**<br>Tampilkan praktikum, kelas, lokasi, waktu, kegiatan berjalan, dan jadwal mendatang dari sesi Firestore berdasarkan labId dan courseId. | Dashboard membedakan sesi open dan upcoming. Perubahan sesi muncul dari listener. Lab dengan nama sama tetap dibedakan lewat ID. |
| **SRS-52** | **Riwayat kegiatan dan filter periode**<br>Tampilkan riwayat sesi lab. Sediakan filter hari, minggu, dan bulan berdasarkan jadwal sesi dengan zona WIB. | Sesi pada batas periode tampil di periode yang tepat. Riwayat dapat dibuka walau peserta telah dipindahkan ke lab lain. |
| **SRS-53** | **Riwayat keuangan Aslab**<br>Baca tagihan dan hasil bayar dari data ringkas Fadhil berdasarkan courseId dan labId. Tampilkan nominal, status, dan periode. Hitung pemasukan dari tagihan berhasil. | Aslab bisa membaca daftar dan filter. Pemasukan memakai paidAt. Tagihan belum dibayar atau gagal tidak menambah total pemasukan. |

Dinda menghubungkan aktivitas di Maps ke sumber sesi yang sama sesuai kewenangan tiap peran. Riwayat pemasukan menggunakan `paidAt`. Daftar tagihan dapat difilter menurut tanggal tagihan.

## Kelas, jadwal, dan sesi Asprak

**Elza · bagian 1/2**

Elza menyesuaikan daftar dan aksi sesi warisan Asisten. Gunakan penempatan Dinda untuk menentukan akses. Sesi dibuka dengan tindakan Asprak yang sah pada jam terjadwal. Setelah akhir jadwal, status efektif selesai dan presensi ditolak, termasuk saat layar Asprak ditutup.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-54** | **Daftar kelas, jadwal, dan sesi Asprak**<br>Lingkupi daftar sesuai penempatan lab dan tanggung jawab sesi. Gunakan classId dan labId. Sumber akses berasal dari identitas dan penempatan. | Asprak membaca daftar yang ditugaskan. Kueri dan rute sesi di luar kewenangan juga ditolak ketika diuji langsung. |
| **SRS-55** | **Buka dan tutup sesi real-time**<br>Kelola status upcoming, open, dan closed. Saat buka, validasi penempatan, peserta, waktu terjadwal, dan salin kebijakan lab yang berlaku ke sesi. | Aksi Asprak yang sah mengubah status milik sesi. Praktikan menerima status lewat listener dan presensi segera mengikuti kondisi open atau closed. |

## Rekap, izin, dan notifikasi

**Elza · bagian 2/2**

Rekap menggabungkan sumber data tiap peserta. Notifikasi pembayaran membaca event yang dihasilkan setelah backend menyimpan perubahan.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-56** | **Rekap presensi Asprak**<br>Gabungkan peserta sesi, attendance, dan hasil izin untuk rekap. Tampilkan waktu check-in, tepat waktu, terlambat, dan tidak hadir dengan izin. | Tampilan mengacu data tersimpan. Selama hitung keterlambatan berjalan, tampilkan status dalam proses. Asprak tidak mengedit waktu server atau hasil hitung denda. |
| **SRS-59** | **Izin disetujui sebagai excused absence**<br>Gunakan hasil keputusan izin pada pasangan sesi dan praktikan. Tampilkan disetujui sebagai tidak hadir dengan izin pada rekap dan riwayat yang relevan. | Izin disetujui tidak membuat dokumen attendance hadir dan tidak menghasilkan denda. Status izin ditolak atau menunggu tidak tampil sebagai disetujui. |
| **SRS-61** | **Pembatasan hak Asprak**<br>Terapkan filter akses pada sesi, rekap, dan keputusan izin berdasar penempatan dan tanggung jawab sesi. Siapkan kasus uji untuk Rules yang digabung Dinda. | Asprak hanya mengelola sesi dalam cakupannya. Setelah dipindah, akses untuk menutup sesi lama hanya berlaku pada sesi yang masih berjalan dan mencatatnya sebagai penanggung jawab. Mutasi penempatan, lab, konfigurasi presensi, atau pembayaran ditolak. |
| **SRS-62** | **Finalisasi UI operasional**<br>Elza memegang penerimaan akhir lintas layar dan mengerjakan jadwal, sesi, izin, serta rekap pada modul Asprak. Dinda menyelesaikan dashboard dan pemantauan denda pada modul Aslab. Gunakan status memuat, kosong, offline, gagal, dan coba lagi. | Layar berfungsi di ponsel. Data kosong dibedakan dari kegagalan akses. Layar keuangan berhenti pada pemantauan baca-saja. |
| **SRS-71** | **Push saat tagihan baru dibuat**<br>Konsumsi event tagihan baru yang ditulis Fadhil. Gunakan pengirim backend yang juga melayani event kegiatan, dengan UID tujuan, format pesan, kanal perangkat, dan tujuan buka detail tagihan. | Event ulangan memakai catatan pengiriman yang sama. Hanya pemilik tagihan menerima pesan. Alur tap teruji dengan build perangkat yang sesuai. |
| **SRS-72** | **Push status pembayaran**<br>Konsumsi event hasil verifikasi backend. Siapkan pesan untuk berhasil, gagal, atau perlu tindakan. Gunakan ID event dan status untuk mencegah pengulangan yang sama. | Push mengikuti perubahan status yang valid. Callback berulang tidak memicu event yang sama lagi. Gagal kirim tidak mengubah status transaksi. |

> **Serah terima Elza**
>
> Berikan fixture sesi lengkap, keputusan izin, dan payload uji tap. Satu pengirim backend Elza menangani kegiatan dan pembayaran serta memakai token perangkat milik UID tujuan. Inbox dan push mengambil sumber event yang sama.

## Validasi, denda, dan checkout

**Fadhil · bagian 1/2**

Fadhil memegang satu jalur dari presensi yang sah sampai checkout. Perhitungan menggunakan waktu server dan kebijakan yang sudah tersimpan untuk sesi tersebut.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-57** | **Hitung keterlambatan**<br>Bandingkan checkedInAt tepercaya dengan scheduledStartAt ditambah graceMinutes dari sesi. Kerjakan aturan dan uji batas waktu di backend. | Sebelum dan tepat di batas hasilnya on_time. Sesudah batas hasilnya late. Waktu perangkat dan waktu asisten menekan Buka tidak menentukan hasil. |
| **SRS-58** | **Satu tagihan per keterlambatan**<br>Gunakan attendanceId yang stabil sebagai kunci tagihan. Simpan UID, sesi, lab, mata kuliah, nominal tetap IDR, dan ringkasan yang diperlukan riwayat. | Pengulangan pemrosesan menghasilkan satu tagihan. On_time dan izin disetujui tidak membuat tagihan. Saat tagihan tercatat, tulis event untuk Elza. |
| **SRS-60** | **Validasi presensi yang dipakai denda**<br>Pertahankan otorisasi peserta, sesi open, posisi/radius, validasi QR bila metode QR, dan anti-duplikasi. Backend menghitung dari presensi yang sah. | Aplikasi praktikan tidak dapat menetapkan checkedInAt, hasil keterlambatan, atau denda sendiri. Validasi lokasi tetap jalan dan pengulangan aman. |
| **SRS-63** | **Daftar dan detail tagihan praktikan**<br>Baca tagihan milik UID login. Tampilkan sesi, tanggal tagihan, nominal, dan status. Pakai ringkasan sesi dari tagihan untuk riwayat. | Pemilik melihat datanya. UID lain ditolak. Tagihan belum dibayar, sudah dibayar, dan keadaan kosong dibedakan jelas. |
| **SRS-64** | **Buat transaksi Midtrans Snap Sandbox**<br>Sediakan endpoint backend untuk membuat atau melanjutkan checkout. Verifikasi akun, baca tagihan dan nominal dari Firestore, lalu buat transaksi Snap Sandbox. | Checkout berhasil dibuat dari tagihan valid. Tagihan lunas atau milik UID lain tidak bisa dibayarkan melalui endpoint. |
| **SRS-65** | **Buka checkout dan kembali ke aplikasi**<br>Arahkan aplikasi ke URL checkout Snap yang diteruskan backend. Tampilkan keadaan saat kembali dan muat ulang status tersimpan dari backend atau Firestore. | Praktikan bisa membuka dan melanjutkan proses bayar. Kembali dari checkout atau menutup halaman tidak otomatis membuat status sukses. |
| **SRS-66** | **Verifikasi webhook**<br>Terima webhook pada backend. Verifikasi sumber dan status sesuai kontrak Midtrans. Cocokkan order, tagihan, serta nominal yang tercatat sebelum mutasi. | Webhook sah diproses. Data yang gagal verifikasi tidak mengubah pembayaran. Pengulangan dan notifikasi yang datang tidak berurutan tertangani. |

Mulai dengan fixture sesi dan uji batas waktu. Jalankan pembuktian checkout dan webhook di Sandbox sejak awal sprint agar penggabungan tidak menunggu akses layanan pada akhir sprint.

## Status, histori, dan pemulihan

**Fadhil · bagian 2/2**

Status tagihan dan percobaan pembayaran disimpan terpisah. Tampilan praktikan dan dashboard Aslab membaca hasil backend yang sama sesuai hak akses.

| SRS | Cakupan pekerjaan | Kriteria selesai |
| --- | --- | --- |
| **SRS-67** | **Status percobaan pembayaran**<br>Petakan hasil gateway ke pending, success, dan failed. Tampilkan instruksi lanjutan bila metode pembayaran masih menunggu tindakan. | Aplikasi merefleksikan status terverifikasi. Tombol kembali dari checkout, refresh, dan buka ulang aplikasi tidak mengganti status server. |
| **SRS-68** | **Tagihan lunas setelah verifikasi**<br>Simpan percobaan sukses dan tagihan paid secara konsisten. Simpan paidAt dan rujukan percobaan agar dashboard dan riwayat membaca hasil yang sama. | Tagihan lunas ketika status berhasil terverifikasi. Attendance, waktu hadir, dan label late tetap seperti sebelum pembayaran. |
| **SRS-69** | **Lanjutkan, retry, dan pencegahan duplikasi**<br>Lanjutkan percobaan aktif. Buat percobaan baru ketika status lama sudah mengizinkan retry. Tangani klik bersamaan dan webhook berulang. | Satu tagihan tidak memiliki dua checkout aktif. Notifikasi gagal yang terlambat tidak menurunkan tagihan paid. Riwayat percobaan lama tetap tersedia. |
| **SRS-70** | **Riwayat transaksi dan pembayaran**<br>Tampilkan sesi, tanggal tagihan, nominal, waktu transaksi, dan status. Simpan setiap percobaan valid dan baca lewat UID pemilik. | Riwayat tetap muncul setelah aplikasi ditutup. Percobaan gagal atau tertunda dan percobaan yang berhasil dapat dilihat sesuai data tersimpan. |
| **SRS-73** | **Otorisasi dan penanganan gangguan**<br>Verifikasi Firebase Auth untuk endpoint pengguna. Simpan kunci Midtrans di backend. Tangani timeout, respons tak pasti, dan kegagalan verifikasi. | Pemilik saja bisa memulai checkout. Gangguan tidak menandai lunas. Kunci dan data sensitif tidak dikirim ke app atau dicatat di log klien. |
| **SRS-74** | **Finalisasi UI pembayaran**<br>Rapikan layar tagihan, checkout, status, dan riwayat. Tampilkan aksi yang tersedia untuk tiap status serta keadaan loading, kosong, gagal, dan retry. | Praktikan dapat membedakan lanjutkan checkout dan coba ulang. Umpan balik jelas pada layar ponsel, termasuk saat verifikasi belum selesai. |

> **Serah terima Fadhil**
>
> Berikan tipe dan contoh ringkasan tagihan untuk Dinda, riwayat per UID dan kontrak checkout, serta event pembayaran yang stabil untuk Elza. Uji hasil Sandbox dan pengulangan webhook sebelum demo tim.

## Database baru dan batas data

**Status saat pembagian** · desain dan tugas setup. **Dinda** memegang setup proyek, model dasar, data demo, dan integrasi Rules. **Elza** dan **Fadhil** membuat koleksi modul masing-masing saat alurnya menulis data. Caesar mencatat keputusan, memastikan anggota mendapat akses melalui pemilik proyek, dan menerima bukti tiap tahap. Firebase lama menjadi arsip Sprint 1–3 setelah perpindahan disepakati. Data Sprint 4 dimulai dari seed demo baru.

### Urutan setup dan bukti

| Langkah | PIC | Bukti siap |
| --- | --- | --- |
| 1. Siapkan proyek Firebase terpisah. Aktifkan Auth Email/Password, buat Firestore dengan Rules awal terbatas, dan pilih lokasi database bersama tim. | **Dinda** | Project ID dan lokasi dicatat di tempat internal tim. Pemilik memberi hak yang diperlukan kepada tiap programmer. [Pemisahan proyek Firebase](https://firebase.google.com/docs/projects/dev-workflows/general-best-practices) |
| 2. Daftarkan konfigurasi app dan pasang nilai proyek baru pada profil pengembangan Sprint 4. Siapkan Rules dan indeks versi repo untuk target baru. Pada pemindahan, pastikan app dan backend membaca project ID yang sama. | **Dinda** | Aplikasi bisa login dengan akun proyek Sprint 4. Permintaan lintas role/lab ditolak. Daftar kueri penting dan indeksnya bisa dibuat ulang. [Variabel yang dipakai aplikasi](../.env.example) · [Indeks Firestore](https://firebase.google.com/docs/firestore/query-data/indexing) |
| 3. Isi master dan siapkan akun demo Firebase Auth beserta dokumen `users/{uid}`. Seed awal berisi dua mata kuliah, dua lab dalam satu mata kuliah, satu lab luar cakupan, kelas A/B, satu Aslab berscope, Asprak yang ditempatkan, dan minimal 20 praktikan dengan prioritas Kelas B. | **Dinda** | Semua baris demo cocok ke UID yang bisa login. Gunakan CSV distribusi untuk memasukkan peserta ke lab saat demo. Simpan sandi melalui jalur tim. Sertakan contoh CSV sintetis di repo dan distribusikan daftar asli Kelas B lewat jalur yang disetujui tim. [Pengelolaan akun Firebase Auth](https://firebase.google.com/docs/auth/admin/manage-users) |
| 4. Sambungkan backend, HTTPS checkout dan webhook Midtrans Sandbox ke Auth/Firestore baru. Siapkan akses backend dan simpan kunci di konfigurasi server. | **Fadhil** | Satu tagihan demo dapat di-checkout, dibayar di Sandbox, dan diperbarui oleh webhook sah. Jalur pembayaran memakai UID dari proyek Sprint 4. [Webhook Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks) |
| 5. Jalankan build pengembangan dengan konfigurasi Expo/FCM yang cocok untuk build dan registrasikan ulang token pada akun proyek baru. | **Elza** | Minimal satu perangkat Android fisik dengan development build mendaftar token, menerima push kegiatan dan pembayaran, serta bisa membuka tujuan ketika pesan diketuk. [Konfigurasi push Expo](https://docs.expo.dev/push-notifications/push-notifications-setup/) |
| 6. Jalankan uji gabungan sebelum perpindahan, lalu arsipkan proyek dan konfigurasi Sprint 1–3. | **Caesar** mencatat hasil. **Dinda** memimpin pengecekan target konfigurasi dan Rules. | Seluruh akun/perangkat uji diarahkan ke proyek Sprint 4. Tim mencatat hasil lulus/gagal, lokasi arsip, dan commit acuan lama. |

### Skema Firestore dan kontrak penulisan

Nama di bawah adalah kontrak usulan Sprint 4. Tiap modul memakai ID dokumen yang sama pada fixture dan hasil integrasi. Field jam kejadian memakai Firestore Timestamp, filter dashboard memakai WIB, dan nominal menggunakan integer rupiah.

| Dokumen | Field inti dan hubungan | Pemilik penulisan |
| --- | --- | --- |
| `users/{uid}`, `aslabScopes/{scopeId}` | Profil memakai UID dari Firebase Auth. Simpan `name`, `email`, `roles` dengan pilihan `aslab`, `asprak`, `praktikan`, `nim` untuk praktikan, dan status persetujuan Asprak. `aslabScopes` mengikat `uid` ke `courseId` yang ditugaskan. `scopeId` stabil untuk pasangan itu. | **Dinda**. Pengelola berwenang menetapkan peran istimewa dan scope. Pemilik akun hanya mengedit field profil yang diizinkan. |
| `matkul/{courseId}`, `classes/{classId}`, `labs/{labId}` | Kelas punya `courseId` dan `name`. Lab punya `courseId`, `name`, `locationLabel`, `latitude`, `longitude`, `radiusMeters`, `graceMinutes`, dan status arsip bila diperlukan. Lab dan kelas terhubung lewat `courseId`, dengan `classId` dan `labId` bersama pada sesi. | **Dinda**. Aslab menulis lab pada scope-nya. Master kelas/mata kuliah disiapkan lewat proses seed. |
| `labAssignments/{assignmentId}`, `assignmentMoves/{moveId}` | Satu dokumen aktif per `courseId + role + uid`. Field `uid`, `role`, `courseId`, `labId`, `classId` untuk praktikan, dan `effectiveAt`. Pindah mengubah penempatan yang sama dan mencatat `fromLabId`, `toLabId`, `movedByUid`, dan waktu pada riwayat dalam satu transaksi. | **Dinda**. Aslab menempatkan pengguna lewat alur berwenang, dengan validasi ulang saat simpan. |
| `sessions/{sessionId}` | `courseId`, `classId`, `labId`, `assistantId`, `participantIds`, `scheduledStartAt`, `scheduledEndAt`, `status`. Saat buka, simpan `openedAt`, lokasi lab, `attendanceRadiusMeters`, `graceMinutes`, dan `qrToken`. Jam terjadwal mendasari batas presensi; potret peserta dan kebijakan saat buka menjadi acuan riwayat. | **Elza**. Data awal dibaca dari penempatan Dinda. Perubahan sumber setelah sesi mulai berlaku pada sesi yang belum dibuka. |
| `permissionRequests/{sessionId}_{uid}` | `sessionId`, `practitionerId`, alasan, `createdAt`, `status`, `decidedAt`, dan `decidedByUid`. Rekap membaca izin yang disetujui sebagai tidak hadir dengan izin. | **Elza**. Praktikan terdaftar mengajukan. Asprak berwenang memutuskan. |
| `attendance/{sessionId}_{uid}` | `sessionId`, `practitionerId`, `checkedInAt`, metode, bukti lokasi, dan `timeliness` dengan nilai `on_time` atau `late` setelah dihitung. Attendance mengacu ke snapshot sesi; attendance dan izin diperiksa agar tidak tercatat ganda untuk pasangan sesi dan peserta yang sama. | **Fadhil**. Presensi dari peserta yang sah memakai waktu server. Backend menetapkan `timeliness`. |
| `fineBills/{attendanceId}`, `paymentAttempts/{orderId}` | Tagihan menyimpan `attendanceId`, `sessionId`, `practitionerId`, `courseId`, `labId`, ringkasan sesi, `amountIdr`, `status`, `createdAt`, `paidAt` saat berhasil, `latestPaymentStatus` untuk dashboard, serta rujukan checkout aktif bila ada. Percobaan menyimpan `billId`, UID pemilik, nominal, waktu, dan status verifikasi. `orderId` cocok dengan ID Midtrans. | **Fadhil**. Backend menulis tagihan, percobaan, dan hasil bayar. Dinda membaca ringkasan yang dibutuhkan dashboard. |
| `notificationEvents/{eventId}` | `type`, `recipientId`, `createdAt`, `sessionId` atau `billId`, dan identitas transisi. Gunakan ID stabil per jenis, penerima, sumber, dan transisi agar pengulangan aman. | **Elza** menerbitkan event kegiatan dari perubahan sesi/izin yang sah. **Fadhil** menerbitkan event pembayaran dari backend. |
| `users/{uid}/pushTokens/{installationId}`, `notifications/{eventId}`, `notificationDeliveries/{deliveryId}` | Token terhubung ke UID/perangkat dan bisa dicabut. Inbox menyimpan `recipientId`, tipe/sumber, judul/pesan, waktu, dan `read`. Catatan pengiriman mengikat `eventId` ke perangkat dan menyimpan hasil, waktu, serta status retry. | **Elza**. Pemilik memasang/mencabut token sendiri dan menandai inbox sendiri sebagai dibaca. Backend membentuk inbox dan mengirim push. |

Contoh hubungan. Kelas `ppk-b` dan Lab `ppk-lab-2` sama-sama berada di mata kuliah `ppk`. Penempatan praktikan mengikat UID, kelas `ppk-b`, dan lab tersebut. Saat Asprak membuka sesi `sesi-01` untuk kelas dan lab itu, aplikasi mengambil UID dari penempatan aktif lalu menyimpannya di `participantIds`. Presensi UID tersebut masuk ke `attendance/sesi-01_{uid}`. Jika hasilnya terlambat, ID presensi tersebut juga menjadi ID tagihan.

```mermaid
flowchart LR
    U["Firebase Auth UID"] --> P["users dan aslabScopes"]
    M["matkul"] --> K["classes"]
    M --> L["labs"]
    P --> A["labAssignments"]
    K --> A
    L --> A
    A --> S["sessions · potret peserta saat dibuka"]
    L --> S
    S --> H["attendance"]
    S --> I["permissionRequests"]
    H -->|terlambat| B["fineBills"]
    B --> T["paymentAttempts"]
    S --> N["notificationEvents"]
    I --> N
    B --> N
    T --> N
    N --> D["inbox dan push perangkat"]
```

Sediakan indeks berdasarkan kueri nyata. Uji minimal penempatan per mata kuliah/lab/role, sesi per lab dan jam mulai, sesi praktikan berdasarkan UID peserta, riwayat bayar Aslab berdasarkan mata kuliah dan periode, serta tagihan/percobaan per UID praktikan. Pakai filter kueri yang sesuai Rules sejak awal. [Kueri dan Security Rules](https://firebase.google.com/docs/firestore/security/rules-query)

## Sambungan dan kewenangan

| Dari → ke | Yang harus tersedia untuk modul penerima |
| --- | --- |
| **Dinda → Elza** | Penempatan memberi `uid`, `role`, `courseId`, `classId` praktikan, dan `labId`. Saat membuka sesi, Elza mengambil UID praktikan dari kelas dan lab yang sama serta penanggung jawab Asprak yang ditugaskan. Ia menyimpan snapshot peserta dan kebijakan. Penempatan baru berlaku untuk sesi yang belum dibuka. |
| **Elza → Dinda** | `sessions` menyediakan mata kuliah, kelas, lab, jadwal, dan status. Elza mendefinisikan status efektif untuk sesi yang melewati jam selesai. Dinda memakainya di dashboard dan Maps. |
| **Elza → Fadhil** | Sesi sah memuat `participantIds`, `scheduledStartAt`, `scheduledEndAt`, `attendanceRadiusMeters`, `graceMinutes`, koordinat snapshot dan `qrToken`. Validasi memakai waktu server dan status `open`. Izin dan presensi memakai pasangan sesi dan UID yang sama. |
| **Fadhil → Dinda** | Ringkasan `fineBills` memuat mata kuliah, lab, nominal, `createdAt`, `status`, `latestPaymentStatus`, dan `paidAt`. Dashboard membaca ringkasan sesuai cakupan. Detail checkout berada di jalur pembayaran. |
| **Fadhil → Elza** | Setelah tagihan atau perubahan status disimpan, backend Fadhil menerbitkan `notificationEvents` dengan `eventId` stabil, `recipientId`, `billId`, dan jenis/status. Elza memakainya untuk inbox, push, dan tap ke detail tagihan pada rute yang diberikan Fadhil. |

### Status dan hak perubahan

| Data | Status dan pemilik perubahan |
| --- | --- |
| Sesi | `upcoming`, `open`, `closed`. Asprak berwenang membuka sesuai jam dan menutup sesi. Lewat `scheduledEndAt`, sesi diperlakukan sebagai selesai. Asprak yang dipindah tetap boleh menutup sesi berjalan yang mencatat dirinya sebagai penanggung jawab. |
| Kehadiran dan izin | `on_time`, `late` dari backend. `pending`, `approved`, `rejected` untuk izin. Izin disetujui ditampilkan sebagai tidak hadir dengan izin. |
| Tagihan dan pembayaran | `unpaid`, `paid` pada tagihan. `pending`, `success`, `failed` pada percobaan. Backend menetapkan status pembayaran setelah verifikasi Midtrans. |

Aslab mengelola lab dan penempatan serta membaca dashboard sesuai mata kuliah. Asprak mengelola sesi, rekap, dan keputusan izin sesuai penempatan dan tanggung jawab sesi. Praktikan membaca data sendiri dan mengajukan presensi, izin, serta checkout. Rules membatasi penulisan sesuai peran dan data rujukan. Jalur backend memverifikasi identitas dan cakupan sebelum menulis perubahan.

## Uji terpisah, lalu uji satu alur

Masing-masing programmer menyiapkan fixture yang bisa dipakai ulang. Pakai dua mata kuliah, dua lab dalam satu mata kuliah untuk perpindahan, dan satu lab di luar cakupan untuk uji akses.

| Skenario | Hasil yang diharapkan | PIC uji |
| --- | --- | --- |
| Impor dan distribusi | Tiga template terbaca. File demo memuat minimal 20 baris yang terhubung ke akun yang bisa login. Ada baris valid, ganda, ditolak, dan bisa diedit. Impor ulang tidak menggandakan penempatan. Uji login beberapa akun praktikan yang sudah ditempatkan. | Dinda |
| Hak akses | Aslab lintas mata kuliah dan Asprak lintas lab ditolak. Praktikan lain tidak bisa membaca atau membayar tagihan orang lain. | Dinda, Elza, Fadhil |
| Pindah lab dan status sesi | Aslab dapat memindahkan praktikan atau Asprak dalam mata kuliah yang dikelolanya. Jadwal tetap. Sesi yang belum dibuka memakai penempatan baru. Sesi terbuka masih bisa ditutup oleh penanggung jawab yang tercatat. Histori tetap utuh. | Dinda dan Elza |
| On-time, terlambat, dan izin | Sesi contoh 08.00 WIB dengan toleransi 10 menit. 08.10 tepat waktu. 08.10.01 terlambat dan menghasilkan satu tagihan. Izin disetujui menghasilkan tidak hadir dengan izin dan tanpa tagihan. | Fadhil dan Elza |
| Checkout, webhook, dan histori | Sandbox menyelesaikan pembayaran. Ulang webhook dan klik bayar bersamaan tidak menggandakan pembayaran. Tagihan paid, histori tampil ulang, presensi tetap late. | Fadhil |
| Push kegiatan dan pembayaran | Event sesi, jadwal, izin, tagihan, dan hasil bayar sampai ke perangkat uji. Cek penerimaan saat aplikasi terbuka dan ditutup, tap, serta pengulangan event. | Elza |
| Dashboard | Aktivitas muncul pada lab dan periode yang tepat. Pemasukan tagihan lunas masuk pada periode `paidAt`. | Dinda |

### Urutan integrasi

1. Kunci kontrak dan data contoh. Mulai dari fixture atau mock per modul. Dinda menyiapkan akses proyek, Fadhil mulai uji Sandbox dan webhook, Elza menyiapkan build pada perangkat.

2. Gabungkan fondasi role dan data Dinda, sambungkan sesi Elza, lalu pasang tagihan dan checkout Fadhil. Ganti fixture dashboard dengan sumber aktual, daftarkan handler push Elza di backend, dan hubungkan rute.

3. Uji alur gabungan pada proyek Sprint 4 dan build perangkat yang sesuai. Jalankan lint, typecheck, uji Rules, serta uji Sandbox. Programmer melaporkan hasil dan kasus yang belum lolos kepada Caesar.

Nominal dan waktu pada fixture adalah nilai uji. Nominal denda demo ditetapkan bersama sebelum skenario akhir.

## Yang dikunci sebelum penggabungan

Keputusan di bawah menjadi acuan kerja tim. Caesar menyampaikan perubahan arahan dari pemandu kepada PIC terkait.

| Topik | Keputusan dan asumsi kerja |
| --- | --- |
| Peran yang dipindah pada SRS-45 | Tim memilih praktikan dan Asprak. Brief menyebut Aslab pada kalimat perpindahan, sementara penempatan per lab dijelaskan untuk Asprak dan Aslab mengelola lab dalam cakupan mata kuliah. Ini interpretasi kerja tim. |
| CSV dan akun peserta | Tiga template CSV UTF-8. Dinda menyiapkan akun yang bisa login untuk seluruh peserta demo, minimal 20 praktikan dengan prioritas Kelas B. Pembuatan akun adalah bagian persiapan demo. Impor hanya menyimpan penempatan. |
| Aturan denda dan akses layanan | Grace period per lab, dinilai dari jam terjadwal. Nominal tetap rupiah disepakati tim. Dinda menyiapkan akses Firebase Sprint 4, Fadhil memastikan Sandbox dan webhook, Elza memastikan build dan push perangkat. |
| Penempatan dan jadwal lama | Usulan satu penempatan aktif per role dan mata kuliah. Pindah lab berlaku untuk sesi mendatang. Konfirmasi jika Asprak harus aktif di beberapa lab sekaligus. |

### Acuan pembayaran Midtrans

Fadhil memverifikasi email akun Midtrans dan memilih Sandbox sampai labelnya terlihat di dashboard. Untuk Sprint 4, gunakan Snap Redirect. Backend membuat transaksi dari tagihan Firestore dan meneruskan URL checkout ke aplikasi. Hasil bayar diperbarui setelah verifikasi webhook di backend.

### Bukti pembagian dan rujukan teknis

Sumber cakupan adalah brief Sprint 4 dari pemandu dan draft SRS-38 sampai SRS-74 yang dilampirkan. Riwayat kontribusi diambil dari docs/sprint-2.md dan docs/sprint-3.md.

Acuan implementasi Sprint 3 adalah `main` `c89d925`. Bukti source per alur ditautkan pada [tabel transisi](#transisi-fitur-asisten-sprint-3-ke-sprint-4) dan [pekerjaan lanjutan](#pekerjaan-sprint-3-yang-dibawa-minggu-ini).

- [Firebase · Memisahkan proyek dan lingkungan](https://firebase.google.com/docs/projects/dev-workflows/general-best-practices)
- [Firebase · Pengelolaan akun Auth dari backend](https://firebase.google.com/docs/auth/admin/manage-users)
- [Panduan pemandu · Persiapan akun dan Sandbox](https://github.com/Doctor3131/ppk-rn-expo-58/blob/main/docs/Pertemuan%204/Payment%20Gateway.md)
- [Midtrans · Integrasi Snap Redirect](https://docs.midtrans.com/docs/snap-snap-integration-guide)
- [Midtrans · Verifikasi webhook pembayaran](https://docs.midtrans.com/docs/https-notification-webhooks)
- [Expo · Pengiriman push dari backend](https://docs.expo.dev/push-notifications/sending-notifications/)
