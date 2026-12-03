import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';

const serviceAccount = JSON.parse(fs.readFileSync('./service-account.json', 'utf8'));

initializeApp({
  credential: cert(serviceAccount),
});

const auth = getAuth();
const db = getFirestore();

const PASSWORD = 'password123';

// 1. DATA MATA KULIAH
const courses = [
  { id: 'web', name: 'Pemrograman Web' },
  { id: 'mobile', name: 'Pemrograman Mobile' },
];

// 2. DATA KELAS
const classes = [
  { id: 'web-a', courseId: 'web', name: 'Kelas A' },
  { id: 'web-b', courseId: 'web', name: 'Kelas B' },
  { id: 'mobile-a', courseId: 'mobile', name: 'Kelas A' },
  { id: 'mobile-b', courseId: 'mobile', name: 'Kelas B' },
];

// 3. DATA LAB
const labs = [
  { id: 'lab-web-1', courseId: 'web', name: 'Lab Web 1', locationLabel: 'Gedung A', latitude: -6.200000, longitude: 106.816666, radiusMeters: 100, graceMinutes: 15 },
  { id: 'lab-web-2', courseId: 'web', name: 'Lab Web 2', locationLabel: 'Gedung A', latitude: -6.200100, longitude: 106.816700, radiusMeters: 100, graceMinutes: 15 },
  { id: 'lab-mobile-1', courseId: 'mobile', name: 'Lab Mobile 1', locationLabel: 'Gedung B', latitude: -6.201000, longitude: 106.817000, radiusMeters: 50, graceMinutes: 10 },
];

// 4. DATA USER DENGAN NIM ASLI
const users = [
  // --- ASLAB ---
  { nim: '24060124140165', name: 'Dinda Isyariani', email: 'dindai@gmail.com', role: 'aslab' },
  { nim: '24060124120051', name: 'Caesar Ferdiana Suwandi', email: 'caesarfs@gmail.com', role: 'aslab' },

  // --- ASPRAK ---
  { nim: '24060124130065', name: 'Elza Khoirisma Carrynda', email: 'elzakc@gmail.com', role: 'asprak' },
  { nim: '24060124140169', name: 'Fadhil Yaafi Widodo', email: 'fadhilyw@gmail.com', role: 'asprak' },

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
];

async function seed() {
  console.log('Mulai proses seeding data... 🚀');

  try {
    for (const c of courses) {
      await db.collection('courses').doc(c.id).set({ name: c.name });
    }
    console.log('✅ Matkul siap.');

    for (const cls of classes) {
      await db.collection('classes').doc(cls.id).set(cls);
    }
    console.log('✅ Kelas A & B siap.');

    for (const { id, ...lab } of labs) {
      await db.collection('labs').doc(id).set(lab);
    }
    console.log('✅ Lab siap.');

    const seededPraktikan = [];

    for (const u of users) {
      let uid;
      try {
        const userRecord = await auth.createUser({
          email: u.email,
          password: PASSWORD,
          displayName: u.name,
        });
        uid = userRecord.uid;
      } catch (e) {
        if (e.code === 'auth/email-already-exists') {
          const existing = await auth.getUserByEmail(u.email);
          uid = existing.uid;
        } else {
          console.error(`Gagal buat auth ${u.email}:`, e);
          continue;
        }
      }

      await db.collection('users').doc(uid).set({
        nim: u.nim,
        name: u.name,
        email: u.email,
        role: u.role,
        roles: [u.role],
        approvalStatus: 'approved',
      });

      if (u.role === 'aslab') {
        await db.collection('aslabScopes').doc(`web_${uid}`).set({ uid, courseId: 'web' });
        await db.collection('aslabScopes').doc(`mobile_${uid}`).set({ uid, courseId: 'mobile' });
      } else if (u.role === 'asprak') {
        await db.collection('labAssignments').doc(`web_asprak_${uid}`).set({
          uid,
          role: 'asprak',
          courseId: 'web',
          labId: 'lab-web-1',
          effectiveAt: new Date(),
        });
      } else {
        await db.collection('labAssignments').doc(`web_praktikan_${uid}`).set({
          uid,
          role: 'praktikan',
          courseId: 'web',
          classId: 'web-b',
          labId: 'lab-web-1',
          effectiveAt: new Date(),
        });
        seededPraktikan.push(u);
      }
    }

    console.log(`\n🎉 SEEDING SELESAI! Total ${users.length} akun diperbarui dengan NIM asli.`);
    console.log('\n📋 Format CSV Praktikan (nim,nama,email):');
    console.log('nim,nama,email');
    seededPraktikan.forEach((p) => console.log(`${p.nim},${p.name},${p.email}`));
  } catch (error) {
    console.error('❌ Gagal seeding:', error);
  }
}

seed();
