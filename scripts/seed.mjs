import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';

const serviceAccount = JSON.parse(fs.readFileSync('./service-account.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });

const auth = getAuth();
const db = getFirestore();

const PASSWORD = 'password123';
const COURSES_PER_PRAKTIKAN = 3; // jumlah matkul yang diikuti tiap praktikan // sama untuk SEMUA akun (akun lama juga di-update)

// ---------------------------------------------------------------
// 1. MATA KULIAH
// ---------------------------------------------------------------
const courses = [
  { id: 'strukdat', code: 'STRUKDAT', name: 'Struktur Data' },
  { id: 'daspro', code: 'DASPRO', name: 'Dasar Pemrograman' },
  { id: 'sisop', code: 'SISOP', name: 'Sistem Operasi' },
  { id: 'ppk', code: 'PPK', name: 'PPK' },
  { id: 'basdat', code: 'BASDAT', name: 'Basis Data' },
  { id: 'dasis', code: 'DASIS', name: 'Dasar Sistem' },
  { id: 'ml', code: 'ML', name: 'Pembelajaran Mesin' },
];

// ---------------------------------------------------------------
// 2. KELAS: A, B, C, D untuk tiap mata kuliah (id: strukdat-a, dst)
// ---------------------------------------------------------------
const classLetters = ['a', 'b', 'c', 'd'];
const classes = courses.flatMap((c) =>
  classLetters.map((l) => ({
    id: `${c.id}-${l}`,
    courseId: c.id,
    name: `Kelas ${l.toUpperCase()}`,
  }))
);

// ---------------------------------------------------------------
// 3. LAB FISIK A-D. App mewajibkan 1 dokumen lab = 1 courseId, jadi tiap lab
//    fisik dibuat sebagai 1 dokumen per matkul (nama & koordinat sama).
//    Koordinat = area Kos Caesar, Semarang. Ganti lewat halaman Maps kalau perlu.
// ---------------------------------------------------------------
const physicalLabs = [
  { key: 'a', name: 'Lab A', courseIds: ['strukdat', 'daspro'], latitude: -7.057634, longitude: 110.442365 },
  { key: 'b', name: 'Lab B', courseIds: ['sisop', 'ppk'], latitude: -7.057680, longitude: 110.442420 },
  { key: 'c', name: 'Lab C', courseIds: ['basdat', 'dasis'], latitude: -7.057590, longitude: 110.442310 },
  { key: 'd', name: 'Lab D', courseIds: ['ml'], latitude: -7.057720, longitude: 110.442470 },
];
const labs = physicalLabs.flatMap((pl) =>
  pl.courseIds.map((courseId) => ({
    id: `lab-${pl.key}-${courseId}`, // contoh: lab-a-strukdat
    name: pl.name,
    courseId,
    locationLabel: 'Kos Caesar',
    latitude: pl.latitude,
    longitude: pl.longitude,
    radiusMeters: 300,
    graceMinutes: 10,
  }))
);
const labOfCourse = Object.fromEntries(labs.map((l) => [l.courseId, l.id]));

// ---------------------------------------------------------------
// 4. USER
// ---------------------------------------------------------------
const users = [
  // --- ASLAB (2 lama + 5 baru) ---
  { nim: '24060124140165', name: 'Dinda Isyariani', email: 'dindai@gmail.com', role: 'aslab' },
  { nim: '24060124120051', name: 'Caesar Ferdiana Suwandi', email: 'caesarfs@gmail.com', role: 'aslab' },
  { nim: '24060123120011', name: 'Bima Aditya Pratama', email: 'bimaap@gmail.com', role: 'aslab' },
  { nim: '24060123130012', name: 'Citra Lestari Dewi', email: 'citrald@gmail.com', role: 'aslab' },
  { nim: '24060123140013', name: 'Dimas Arya Nugraha', email: 'dimasan@gmail.com', role: 'aslab' },
  { nim: '24060123120014', name: 'Eka Putri Maharani', email: 'ekapm@gmail.com', role: 'aslab' },
  { nim: '24060123130015', name: 'Farhan Maulana Yusuf', email: 'farhanmy@gmail.com', role: 'aslab' },

  // --- ASPRAK (2 lama + 5 baru = 7, satu per mata kuliah) ---
  { nim: '24060124130065', name: 'Elza Khoirisma Carrynda', email: 'elzakc@gmail.com', role: 'asprak' },
  { nim: '24060124140169', name: 'Fadhil Yaafi Widodo', email: 'fadhilyw@gmail.com', role: 'asprak' },
  { nim: '24060123140021', name: 'Gita Savitri Ananda', email: 'gitasa@gmail.com', role: 'asprak' },
  { nim: '24060123120022', name: 'Hendra Wijaya Kusuma', email: 'hendrawk@gmail.com', role: 'asprak' },
  { nim: '24060123130023', name: 'Intan Permata Sari', email: 'intanps@gmail.com', role: 'asprak' },
  { nim: '24060123140024', name: 'Joko Santoso Aji', email: 'jokosa@gmail.com', role: 'asprak' },
  { nim: '24060123120025', name: 'Kirana Dewi Anggraeni', email: 'kiranada@gmail.com', role: 'asprak' },

  // --- PRAKTIKAN ---
  { nim: '24060124120043', name: 'Syifa Aeni Mudrikah', email: 'syifaam@gmail.com', role: 'praktikan' },
  { nim: '24060124140155', name: 'Revalina Salwa Aliya W. P.', email: 'revalinasawp@gmail.com', role: 'praktikan' },
  { nim: '24060124140190', name: 'Mohammad Andhika Ramadhan', email: 'mohammadar@gmail.com', role: 'praktikan' },
  { nim: '24060124140128', name: 'Ida Bagus Ngurah Yudistira Kemenuh', email: 'idabnyk@gmail.com', role: 'praktikan' },
  { nim: '24060124120008', name: 'Amelia Aristianti', email: 'ameliaa@gmail.com', role: 'praktikan' },
  { nim: '24060124120001', name: 'Rizky Saefirdaus', email: 'rizkys@gmail.com', role: 'praktikan' },
  { nim: '24060124130122', name: 'Ridho Tri Saputra', email: 'ridhots@gmail.com', role: 'praktikan' },
  { nim: '24060124120020', name: 'Raffi Arditama', email: 'raffia@gmail.com', role: 'praktikan' },
  { nim: '24060124130058', name: 'Muhammad Abhista Pratama Sava', email: 'muhammadaps@gmail.com', role: 'praktikan' },
  { nim: '24060124130115', name: 'Rafif Setya Imaduddin', email: 'rafifsi@gmail.com', role: 'praktikan' },
  { nim: '24060124130057', name: 'Naufal Akbar Nugroho', email: 'naufalan@gmail.com', role: 'praktikan' },
  { nim: '24060124130106', name: 'Shofwan Fikrul Huda', email: 'shofwanfh@gmail.com', role: 'praktikan' },
  { nim: '24060124120042', name: 'Akmal Kafli Anan', email: 'akmalka@gmail.com', role: 'praktikan' },
  { nim: '24060124140124', name: 'Aqiatillah Rezi Zhafran', email: 'aqiatillahrz@gmail.com', role: 'praktikan' },
  { nim: '24060124170001', name: 'Damar Ilham Adhitama', email: 'damaria@gmail.com', role: 'praktikan' },
  { nim: '24060124140207', name: 'Hadrian Shandhy Yudha', email: 'hadriansy@gmail.com', role: 'praktikan' },
  { nim: '24060124140170', name: 'Naufal Rayan Attallah', email: 'naufalra@gmail.com', role: 'praktikan' },
  { nim: '24060124130119', name: 'Hasta Putra Wildantara', email: 'hastapw@gmail.com', role: 'praktikan' },
  { nim: '24060124120039', name: 'Izzatu Khoirul Fata', email: 'izzatukf@gmail.com', role: 'praktikan' },
  { nim: '24060124120044', name: 'Jordan Tenggara', email: 'jordant@gmail.com', role: 'praktikan' },
  { nim: '24060124130083', name: 'Maulana Ghazzam Adil Al Faiq', email: 'maulanagaaf@gmail.com', role: 'praktikan' },
  { nim: '24060124140183', name: 'Hanif Ihsanul Huda', email: 'hanifih@gmail.com', role: 'praktikan' },
  { nim: '24060124120061', name: 'Lutfi Hakim Ramadhani', email: 'lutfihr@gmail.com', role: 'praktikan' },
  { nim: '24060124130062', name: 'Mutiara Annisa Putri', email: 'mutiaraap@gmail.com', role: 'praktikan' },
  { nim: '24060124140063', name: 'Nadhif Fauzan Alfarizi', email: 'nadhiffa@gmail.com', role: 'praktikan' },
  { nim: '24060124120064', name: 'Olivia Rahma Salsabila', email: 'oliviars@gmail.com', role: 'praktikan' },
  { nim: '24060124130066', name: 'Putra Dwi Wicaksono', email: 'putradw@gmail.com', role: 'praktikan' },
  { nim: '24060124140067', name: 'Qonita Zahra Lubis', email: 'qonitazl@gmail.com', role: 'praktikan' },
  { nim: '24060124120068', name: 'Rendra Bayu Saputra', email: 'rendrabs@gmail.com', role: 'praktikan' },
  { nim: '24060124130069', name: 'Salsabila Nur Aini', email: 'salsabilana@gmail.com', role: 'praktikan' },
];

// helper: tulis hanya kalau dokumen belum ada (supaya hasil edit/pindah kelas dari app tidak ketimpa)
async function setIfMissing(ref, data) {
  const snap = await ref.get();
  if (!snap.exists) await ref.set(data);
}

async function ensureAuthUser(u) {
  try {
    const rec = await auth.createUser({ email: u.email, password: PASSWORD, displayName: u.name });
    return rec.uid;
  } catch (e) {
    if (e.code === 'auth/email-already-exists') {
      const existing = await auth.getUserByEmail(u.email);
      await auth.updateUser(existing.uid, { password: PASSWORD, displayName: u.name });
      return existing.uid;
    }
    throw e;
  }
}

async function seed() {
  console.log('Mulai seeding... 🚀');

  for (const c of courses) {
    await db.collection('courses').doc(c.id).set({ name: c.name, code: c.code }, { merge: true });
  }
  console.log(`✅ ${courses.length} matkul`);

  for (const cls of classes) {
    await db.collection('classes').doc(cls.id).set(cls, { merge: true });
  }
  console.log(`✅ ${classes.length} kelas`);

  for (const l of labs) {
    await db.collection('labs').doc(l.id).set(l, { merge: true });
  }
  console.log(`✅ ${labs.length} lab`);

  const aslabUids = [];
  const asprakUids = [];
  const praktikanList = [];

  for (const u of users) {
    let uid;
    try {
      uid = await ensureAuthUser(u);
    } catch (e) {
      console.error(`Gagal buat auth ${u.email}:`, e.message);
      continue;
    }

    await db.collection('users').doc(uid).set(
      {
        nim: u.nim,
        name: u.name,
        email: u.email,
        role: u.role,
        roles: [u.role],
        approvalStatus: 'approved',
      },
      { merge: true }
    );

    if (u.role === 'aslab') aslabUids.push(uid);
    else if (u.role === 'asprak') asprakUids.push(uid);
    else praktikanList.push({ ...u, uid });
  }
  console.log(`✅ ${users.length} user (Auth + Firestore)`);

  // ASLAB: semua aslab memegang semua matkul
  for (const uid of aslabUids) {
    for (const c of courses) {
      await setIfMissing(db.collection('aslabScopes').doc(`${c.id}_${uid}`), { uid, courseId: c.id });
    }
  }
  console.log('✅ aslabScopes');

  // ASPRAK: asprak ke-i memegang matkul ke-i, di lab yang sesuai
  for (let i = 0; i < asprakUids.length; i++) {
    const uid = asprakUids[i];
    const course = courses[i % courses.length];
    await setIfMissing(db.collection('labAssignments').doc(`${course.id}_asprak_${uid}`), {
      uid,
      role: 'asprak',
      courseId: course.id,
      labId: labOfCourse[course.id],
      effectiveAt: new Date(),
    });
  }
  console.log('✅ assignment asprak');

  // PRAKTIKAN: tiap praktikan ikut beberapa matkul (1 dokumen assignment per matkul).
  // Praktikan ke-i ambil matkul i, i+1, i+2 (mod 7); kelas A-D bergantian.
  for (let i = 0; i < praktikanList.length; i++) {
    const p = praktikanList[i];
    for (let k = 0; k < COURSES_PER_PRAKTIKAN; k++) {
      const course = courses[(i + k) % courses.length];
      const letter = classLetters[(i + k) % classLetters.length];
      await setIfMissing(db.collection('labAssignments').doc(`${course.id}_praktikan_${p.uid}`), {
        uid: p.uid,
        role: 'praktikan',
        courseId: course.id,
        classId: `${course.id}-${letter}`,
        labId: labOfCourse[course.id],
        effectiveAt: new Date(),
      });
    }
  }
  console.log('✅ assignment praktikan');

  console.log(`\n🎉 SELESAI. Semua akun password: ${PASSWORD}`);
  console.log(`Aslab: ${aslabUids.length}, Asprak: ${asprakUids.length}, Praktikan: ${praktikanList.length}`);
  console.log('\nnim,nama,email (praktikan)');
  praktikanList.forEach((p) => console.log(`${p.nim},${p.name},${p.email}`));
}

seed().catch((e) => console.error('❌ Gagal seeding:', e));