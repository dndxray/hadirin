// Auth/Firestore demo emulators only, never production.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';

async function account(email) {
  const body = JSON.stringify({ email, password: 'test-pass-123', returnSecureToken: true });
  const request = async (method) => (await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:${method}?key=test-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  })).json();
  let result = await request('signUp');
  if (result.error?.message === 'EMAIL_EXISTS') result = await request('signInWithPassword');
  if (!result.localId) throw new Error('Fixture account unavailable.');
  return result.localId;
}
const practitioner = await account('caesar@example.test');
const env = await initializeTestEnvironment({ projectId: 'demo-hadirin', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, 'users', practitioner), { name: 'Caesar', email: 'caesar@example.test', role: 'praktikan' });
    await setDoc(doc(store, 'labs', 'nim-test-lab'), {
      name: 'Lab Uji NIM', latitude: -7.05, longitude: 110.44, radiusMeters: 100,
      courseId: 'nim-test-course', graceMinutes: 15,
    });
    await setDoc(doc(store, 'classes', 'penambangan-data'), {
      course: 'Penambangan Data', name: 'Kelas B', room: 'E101', participants: [], dateLabel: 'Senin, 09 November 2026', timeStart: '10.20', timeEnd: '12.10',
    });
    const now = new Date();
    const dateLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
    }).format(now);
    // Current session participants come from the assigned UID snapshot, not Asprak NIM enrollment.
    await setDoc(doc(store, 'sessions', 'legacy-session'), {
      courseName: 'Penambangan Data', className: 'Kelas B', room: 'E101', dateLabel,
      assistantId: 'nim-test-assistant', assistantName: 'Asisten Uji', status: 'open',
      courseId: 'nim-test-course', classId: 'penambangan-data', labId: 'nim-test-lab',
      timeRange: '00.00 - 23.59 WIB', startTime: '00:00', endTime: '23:59',
      scheduledStartAt: Timestamp.fromDate(new Date(now.getTime() - 60 * 60 * 1000)),
      scheduledEndAt: Timestamp.fromDate(new Date(now.getTime() + 60 * 60 * 1000)),
      attendanceRadiusMeters: 100, graceMinutes: 15,
      participantIds: [practitioner],
      participantSnapshots: [{ uid: practitioner, name: 'Caesar', nim: '-', avatarId: 'avatar-1' }],
      labSnapshot: {
        id: 'nim-test-lab', courseId: 'nim-test-course', name: 'Lab Uji NIM',
        latitude: -7.05, longitude: 110.44, radiusMeters: 100, graceMinutes: 15,
      },
    });
  });
} finally { await env.cleanup(); }
console.log('Local NIM fixture ready.');
