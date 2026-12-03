import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import * as firestore from 'firebase/firestore';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteEmptyLab, expireScheduledSessions, movePlacement, openScheduledSession, savePlacements, saveScheduledSessions } from '../backend/src/lab-operations.mjs';
import { startAttendanceWorker } from '../backend/src/attendance-processor.mjs';
import { lookupPlacementAccounts, readAslabBillAttempts, readRelatedProfiles } from '../backend/src/user-directory.mjs';
import { loadTypescript } from './helpers/load-typescript.mjs';
firestore.setLogLevel('silent'); // Permission-denied cases are asserted, not application failures.

let env;
let admin;
let adminApp;
const MIN = 60000;
const HOUR = 60 * MIN;
const session = { courseName: 'PPK', className: 'A', dateLabel: '12 November 2026', timeRange: '13.00–15.00 WIB', room: 'Lab', assistantName: 'Fadhil' };
const lab = { name: 'Lab Uji', latitude: -7.05, longitude: 110.44, radiusMeters: 100, courseId: 'ppk', graceMinutes: 15 };
const ts = (offsetMs) => firestore.Timestamp.fromMillis(Date.now() + offsetMs);
const validQr = (sessionId = 'open', token = '0123456789abcdef') => ({
  type: 'hadirin.attendance', version: 1, sessionId, token,
});
const evidence = (sessionId = 'open') => ({
  method: 'qr',
  qr: validQr(sessionId),
  position: { latitude: lab.latitude, longitude: lab.longitude, accuracy: 5, timestamp: Date.now() },
});
const attendance = (uid = 'caesar', sessionId = 'open') => ({ sessionId, practitionerId: uid, checkedInAt: serverTimestamp(), session,
  labId: 'lab-a', method: 'qr', qrToken: '0123456789abcdef', location: { point: new firestore.GeoPoint(lab.latitude, lab.longitude), accuracy: 5, observedAt: firestore.Timestamp.now() } });
const permission = (uid = 'caesar', sessionId = 'open') => ({ sessionId, practitionerId: uid, createdAt: serverTimestamp(), session, reason: 'Saya sedang sakit dan perlu beristirahat.', status: 'pending', ai: { status: 'pending' } });
const db = (uid = 'caesar') => env.authenticatedContext(uid).firestore();

// Dokumen sesi seperti yang dibuat/diubah service Asprak.
const sessionDoc = (status, startOffset, endOffset, extra = {}) => ({
  ...session, courseId: 'ppk', classId: 'a', status, assistantId: 'assistant',
  participantIds: ['caesar', 'other'], labId: 'lab-a', qrToken: '0123456789abcdef',
  scheduledStartAt: ts(startOffset), scheduledEndAt: ts(endOffset), ...extra,
});
const newSession = (extra = {}) => ({
  courseName: 'Basis Data Lanjut', courseCode: 'IF1', courseId: 'ppk', classId: 'a', className: 'TI-3B',
  dateLabel: 'Jumat, 20 November 2026', timeRange: '08.00–10.00 WIB', room: 'Lab Uji', description: '',
  assistantName: 'Fadhil', assistantId: 'assistant', status: 'upcoming', participantIds: [],
  date: ts(24 * HOUR), dateTimestamp: ts(24 * HOUR), startTime: '08:00', endTime: '10:00',
  opensAt: ts(24 * HOUR), closesAt: ts(26 * HOUR), scheduledStartAt: ts(24 * HOUR), scheduledEndAt: ts(26 * HOUR),
  qrToken: 'abcdefghij0123456789', labId: 'lab-a', createdAt: serverTimestamp(), ...extra,
});
const openPayload = (extra = {}) => ({
  status: 'open',
  participantIds: ['caesar', 'other'],
  participantSnapshots: [{ uid: 'caesar', name: 'Caesar', nim: '1' }, { uid: 'other', name: 'Other', nim: '2' }],
  openedAt: serverTimestamp(), openedByUid: 'assistant',
  attendanceRadiusMeters: lab.radiusMeters, graceMinutes: lab.graceMinutes,
  labSnapshot: { id: 'lab-a', ...lab, locationLabel: '' },
  updatedAt: serverTimestamp(), ...extra,
});
const closePayload = (uid = 'assistant') => ({ status: 'closed', closedAt: serverTimestamp(), closedByUid: uid, updatedAt: serverTimestamp() });

function service(store, uid = 'caesar', source = 'src/services/practitioner-service.ts') {
  return loadTypescript(source, { '@/lib/firebase': { db: store, auth: { currentUser: { uid } } }, 'firebase/firestore': firestore });
}
before(async () => {
  const rulesPath = process.env.HADIRIN_RULES_TEST_FILE ?? 'firestore.rules';
  env = await initializeTestEnvironment({ projectId: 'demo-hadirin', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync(rulesPath, 'utf8') } });
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085';
  adminApp = initializeApp({ projectId: 'demo-hadirin' }, 'hadirin-operations-test');
  admin = getAdminFirestore(adminApp);
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, 'labs', 'lab-a'), lab);
    await setDoc(doc(store, 'labs', 'lab-b'), { ...lab, name: 'Lab Lain' });
    await setDoc(doc(store, 'courses', 'ppk'), { name: 'PPK' });
    await setDoc(doc(store, 'classes', 'a'), { courseId: 'ppk', name: 'Kelas A' });
    await Promise.all(['caesar', 'other', 'outsider'].map((uid) => setDoc(doc(store, 'users', uid), { role: 'praktikan' })));
    await Promise.all(['assistant', 'moved-asprak'].map((uid) => setDoc(doc(store, 'users', uid), { role: 'asisten', approvalStatus: 'approved' })));
    await setDoc(doc(store, 'users', 'aslab-ppk'), { role: 'aslab' });
    await setDoc(doc(store, 'users', 'aslab-other'), { role: 'aslab' });
    await setDoc(doc(store, 'aslabScopes', 'ppk_aslab-ppk'), { uid: 'aslab-ppk', courseId: 'ppk' });
    await setDoc(doc(store, 'aslabScopes', 'basdat_aslab-other'), { uid: 'aslab-other', courseId: 'basdat' });
    // Penempatan Asprak "assistant" di lab-a (ID: courseId_role_uid)
    await setDoc(doc(store, 'labAssignments', 'ppk_asprak_assistant'), { uid: 'assistant', role: 'asprak', courseId: 'ppk', labId: 'lab-a' });
    await setDoc(doc(store, 'sessions', 'open'), sessionDoc('open', -HOUR, HOUR));
    await setDoc(doc(store, 'sessions', 'upcoming'), sessionDoc('upcoming', HOUR, 3 * HOUR));
    await setDoc(doc(store, 'sessions', 'closed'), sessionDoc('closed', -3 * HOUR, -HOUR));
    // Sesi yang sudah masuk jam mulai tapi belum dibuka
    await setDoc(doc(store, 'sessions', 'ready'), sessionDoc('upcoming', -10 * MIN, 50 * MIN, { participantIds: [] }));
    // Sesi "open" yang jam selesainya sudah lewat
    await setDoc(doc(store, 'sessions', 'expired-open'), sessionDoc('open', -2 * HOUR, -10 * MIN));
  });
});
after(async () => { await env?.cleanup(); if (adminApp) await deleteApp(adminApp); });

const enrollment = (uid = 'assistant') => service(db(uid), uid, 'src/services/enrollment-service.ts');

// Data dua sesi: satu milik "assistant", satu milik "moved-asprak" (dipakai SRS-61).
async function seedOwnership() {
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, 'sessions', 'owned-open'), sessionDoc('open', -HOUR, HOUR, { participantIds: ['caesar'] }));
    await setDoc(doc(store, 'sessions', 'foreign-open'), sessionDoc('open', -HOUR, HOUR, { assistantId: 'moved-asprak', participantIds: ['caesar'] }));
    await setDoc(doc(store, 'attendance', 'owned-open_caesar'), attendance('caesar', 'owned-open'));
    await setDoc(doc(store, 'attendance', 'foreign-open_caesar'), attendance('caesar', 'foreign-open'));
    await setDoc(doc(store, 'permissionRequests', 'owned-open_caesar'), permission('caesar', 'owned-open'));
    await setDoc(doc(store, 'permissionRequests', 'foreign-open_caesar'), permission('caesar', 'foreign-open'));
    await setDoc(doc(store, 'fineBills', 'existing-bill'), { practitionerId: 'caesar', amountIdr: 10000, sessionId: 'owned-open', courseId: 'ppk' });
  });
}

test('SRS-28: rules menolak presensi tanpa lokasi dan menghitung radius sendiri', async () => {
  const store = db();
  const ref = doc(store, 'attendance', 'open_caesar');
  const old = attendance();
  delete old.location;
  await assertFails(setDoc(ref, old));
  for (const [latitude, longitude] of [[lab.latitude + 0.01, lab.longitude], [lab.latitude + 0.0007, lab.longitude + 0.0007]]) {
    await assertFails(setDoc(ref, { ...attendance(), location: { ...attendance().location, point: new firestore.GeoPoint(latitude, longitude) } }));
  }
  await assertSucceeds(setDoc(ref, attendance()));
});

test('presensi menerima lab seed dengan ID yang sama, waktu dan evaluasi tetap dikendalikan server', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'labs', 'lab-a'), { ...lab, id: 'lab-a' });
  });
  const ref = doc(db(), 'attendance', 'open_caesar');
  await assertFails(setDoc(ref, { ...attendance(), timeliness: 'on_time' }));
  await assertFails(setDoc(ref, { ...attendance(), evaluationPending: false }));
  await assertSucceeds(setDoc(ref, attendance()));
});

test('presensi yang ditulis ketika backend mati diproses satu kali setelah worker aktif', async () => {
  await assertSucceeds(setDoc(doc(db(), 'attendance', 'open_caesar'), { ...attendance(), evaluationPending: true }));
  const ref = admin.doc('attendance/open_caesar');
  assert.equal((await ref.get()).get('evaluationPending'), true);
  const errors = [];
  const stop = startAttendanceWorker(admin, { intervalMs: 30, logger: { warn: (...args) => errors.push(args) } });
  try {
    for (let attempt = 0; attempt < 60 && (await ref.get()).get('evaluationPending'); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    assert.equal((await ref.get()).get('timeliness'), 'late');
    assert.equal((await ref.get()).get('evaluationPending'), false);
    assert.equal((await admin.collection('fineBills').get()).size, 1);
    assert.equal((await admin.collection('notificationEvents').get()).size, 1);
    assert.deepEqual(errors, []);
  } finally { stop(); }
});

test('pusat radius tidak berpindah ketika lab diubah setelah sesi dibuka', async () => {
  await addFixtureRoster();
  await admin.doc('sessions/open').update({ status: 'closed' });
  await openScheduledSession(admin, 'assistant', 'ready');
  await assertSucceeds(updateDoc(doc(db('aslab-ppk'), 'labs', 'lab-a'), { latitude: -7.08 }));
  const ref = doc(db(), 'attendance', 'ready_caesar');
  await assertFails(setDoc(ref, {
    ...attendance('caesar', 'ready'),
    location: { ...attendance().location, point: new firestore.GeoPoint(-7.08, lab.longitude) },
  }));
  await assertSucceeds(setDoc(ref, attendance('caesar', 'ready')));
});

async function addFixtureRoster() {
  await Promise.all(['caesar', 'other'].map((uid) => admin.doc(`labAssignments/ppk_praktikan_${uid}`).set({
    uid, role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-a',
  })));
}

test('SRS-60: waktu server membatasi presensi dan sesi legacy ditolak aman', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, 'sessions', 'not-started-open'), sessionDoc('open', HOUR, 2 * HOUR));
    const legacy = sessionDoc('open', -HOUR, HOUR);
    delete legacy.scheduledStartAt;
    delete legacy.scheduledEndAt;
    await setDoc(doc(store, 'sessions', 'legacy-open'), legacy);
  });

  await assertFails(setDoc(doc(db(), 'attendance', 'expired-open_caesar'), attendance('caesar', 'expired-open')));
  await assertFails(setDoc(doc(db(), 'attendance', 'not-started-open_caesar'), attendance('caesar', 'not-started-open')));
  await assertFails(setDoc(doc(db(), 'attendance', 'legacy-open_caesar'), attendance('caesar', 'legacy-open')));
  await assertFails(setDoc(
    doc(db(), 'permissionRequests', 'expired-open_caesar'),
    permission('caesar', 'expired-open'),
  ));
  await assertSucceeds(updateDoc(doc(db('assistant'), 'sessions', 'legacy-open'), closePayload()));
});

test('SRS-28: lokasi lama, masa depan, akurasi buruk dan lab palsu ditolak server', async () => {
  const ref = doc(db(), 'attendance', 'open_caesar');
  for (const location of [
    { ...attendance().location, accuracy: 51 },
    { ...attendance().location, observedAt: firestore.Timestamp.fromMillis(Date.now() - 60000) },
    { ...attendance().location, observedAt: firestore.Timestamp.fromMillis(Date.now() + 60000) },
  ]) await assertFails(setDoc(ref, { ...attendance(), location }));
  await assertFails(setDoc(ref, { ...attendance(), labId: 'fake-lab' }));
  await assertFails(setDoc(ref, { ...attendance(), location: { ...attendance().location, mocked: true } }));
});

test('SRS-28: radius sesi lebih kecil ditegakkan service dan rules', async () => {
  // Radius sesi disalin saat sesi dibuka; Asprak tidak bisa mengubahnya lewat client.
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'sessions', 'open'), { attendanceRadiusMeters: 20 });
  });
  const position = { ...evidence().position, latitude: lab.latitude + 0.0003 };
  await assert.rejects(service(db()).recordParticipation('open', undefined, { method: 'qr', qr: validQr(), position }), /luar radius/);
  await assertFails(setDoc(doc(db(), 'attendance', 'open_caesar'), {
    ...attendance(), location: { ...attendance().location, point: new firestore.GeoPoint(position.latitude, position.longitude) },
  }));
});

test('SRS-28: lab belum dikonfigurasi dan bukti lokasi hilang tidak boleh fallback dummy', async () => {
  await assert.rejects(service(db()).recordParticipation('open'), /Lokasi perangkat/);
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'sessions', 'open'), { labId: 'missing-lab' });
  });
  await assert.rejects(service(db()).recordParticipation('open', undefined, evidence()), /tidak ditemukan/);
  await assertFails(setDoc(doc(db(), 'attendance', 'open_caesar'), attendance()));
});

test('SRS-31: QR benar tersimpan dengan validasi lokasi; metode tanpa QR atau token salah ditolak', async () => {
  const ref = doc(db(), 'attendance', 'open_caesar');
  const { qrToken: _omitted, ...withoutQr } = attendance();
  await assertFails(setDoc(ref, { ...withoutQr, method: 'location' }));
  await assert.rejects(service(db()).recordParticipation('open', undefined, { method: 'location', position: evidence().position }), /QR sesi/);
  await assertFails(setDoc(ref, { ...attendance(), method: 'qr', qrToken: 'wrong_token_value' }));
  const qr = validQr();
  await assert.rejects(service(db()).recordParticipation('open', undefined, { ...evidence(), method: 'qr', qr: { ...qr, sessionId: 'upcoming' } }), /tidak sesuai/);
  await assertSucceeds(service(db()).recordParticipation('open', undefined, { ...evidence(), method: 'qr', qr }));
  assert.equal((await getDoc(ref)).data().method, 'qr');
});

test('SRS-31: kode QR tidak melewati status, radius, maupun antiduplikasi', async () => {
  const qr = validQr();
  await assert.rejects(service(db()).recordParticipation('open', undefined, { method: 'qr', qr,
    position: { ...evidence().position, latitude: 0 } }), /luar radius/);
  const results = await Promise.allSettled([
    service(db()).recordParticipation('open', undefined, { ...evidence(), method: 'qr', qr }),
    service(db()).recordParticipation('open', undefined, evidence()),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  await assertFails(setDoc(doc(db('other'), 'attendance', 'closed_other'), { ...attendance('other', 'closed'), method: 'qr', qrToken: qr.token }));
});

test('SRS-30: push token hanya dapat ditulis pemilik profil dengan bentuk list terbatas', async () => {
  await assertSucceeds(updateDoc(doc(db(), 'users', 'caesar'), { fcmTokens: ['f'.repeat(120)] }));
  await assertFails(updateDoc(doc(db('other'), 'users', 'caesar'), { fcmTokens: ['g'.repeat(120)] }));
  await assertFails(updateDoc(doc(db(), 'users', 'caesar'), { fcmTokens: 'not-a-list' }));
  await assertFails(updateDoc(doc(db(), 'users', 'caesar'), { fcmTokens: Array(21).fill('too-many') }));
});

test('akun lama melengkapi NIM string sekali; angka nol awal dipertahankan', async () => {
  const api = enrollment('caesar');
  assert.equal(await api.saveOwnNim(' 00123456789012 '), '00123456789012');
  assert.equal((await getDoc(doc(db(), 'users', 'caesar'))).data().nim, '00123456789012');
  assert.equal(await api.saveOwnNim('00123456789012'), '00123456789012');
  await assert.rejects(api.saveOwnNim('98765432109876'));
  await assert.rejects(api.saveOwnNim('  '));
});

test('rules menolak NIM angka, perubahan NIM tersimpan, serta perubahan profil orang lain', async () => {
  const own = doc(db(), 'users', 'caesar');
  await assertFails(updateDoc(own, { nim: 123456789 }));
  await assertSucceeds(updateDoc(own, { nim: '24060124120051' }));
  await assertFails(updateDoc(own, { nim: '98765432109876' }));
  await assertFails(updateDoc(own, { nim: firestore.deleteField() }));
  await assertFails(updateDoc(doc(db('other'), 'users', 'caesar'), { nim: '11122233344455' }));
  await assertSucceeds(updateDoc(own, { name: 'Caesar' }));
  await assertFails(updateDoc(own, { role: 'asisten' }));
});

// Alur tambah peserta lewat NIM dipensiunkan (Sprint 4: peserta dari penempatan Aslab,
// disalin saat sesi dibuka). Hapus tiga test ini kalau enrollment-service sudah dihapus.
test('asisten menambah peserta dari NIM ke UID pada sesi lama', { skip: 'Sprint 4: peserta berasal dari penempatan, bukan input NIM Asprak' }, async () => {});
test('pencarian NIM ganda dan NIM tidak terdaftar tidak memilih akun secara diam-diam', { skip: 'Sprint 4: pencarian NIM oleh Asprak dihapus' }, async () => {});
test('pendaftaran dua NIM bersamaan tidak menimpa peserta sebelumnya', { skip: 'Sprint 4: pendaftaran NIM oleh Asprak dihapus' }, async () => {});

test('praktikan dan Asprak tidak dapat mengubah daftar peserta sesi lewat client', async () => {
  await assertFails(updateDoc(doc(db(), 'sessions', 'open'), { participantIds: ['caesar', 'outsider'] }));
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), {
    participantIds: ['caesar', 'outsider'], updatedAt: serverTimestamp(), updatedByUid: 'assistant',
  }));
});

test('sesi lama tanpa participantIds tidak muncul, query peserta tetap sah', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'sessions', 'legacy'), { ...session, status: 'open' });
  });
  const own = await assertSucceeds(getDocs(query(collection(db(), 'sessions'), where('participantIds', 'array-contains', 'caesar'))));
  assert.deepEqual(own.docs.map((item) => item.id).sort(), ['closed', 'expired-open', 'open', 'upcoming']);
  assert.equal(own.docs.some((item) => item.id === 'legacy'), false);
  const empty = await assertSucceeds(getDocs(query(collection(db('outsider'), 'sessions'), where('participantIds', 'array-contains', 'outsider'))));
  assert.equal(empty.size, 0);
});

test('UID tanpa profil pengguna ditolak meskipun autentikasi ada', async () => {
  await assertFails(getDocs(query(collection(db('missing-profile'), 'sessions'), where('participantIds', 'array-contains', 'missing-profile'))));
});

test('praktikan menyimpan presensi; server memberi timestamp', async () => {
  const ref = doc(db(), 'attendance', 'open_caesar');
  await assertSucceeds(setDoc(ref, attendance()));
  assert.ok((await getDoc(ref)).data().checkedInAt.toMillis() > 0);
});
test('service asli menolak klik paralel dan mengecek ulang sesi', async () => {
  const store = db();
  const api = service(store);
  const results = await Promise.allSettled([api.recordParticipation('open', undefined, evidence()), api.recordParticipation('open', undefined, evidence())]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  await assert.rejects(api.recordParticipation('closed'));
  await assert.rejects(api.recordParticipation('upcoming'));
});
test('service asli memvalidasi dan menyimpan alasan yang sudah dipangkas', async () => {
  const store = db();
  const api = service(store);
  await assert.rejects(api.recordParticipation('upcoming', '   '));
  await api.recordParticipation('upcoming', '   Saya sakit dan perlu istirahat.   ');
  const saved = (await getDoc(doc(store, 'permissionRequests', 'upcoming_caesar'))).data();
  assert.equal(saved.reason, 'Saya sakit dan perlu istirahat.');
  assert.equal(saved.status, 'pending');
});
test('presensi kedua, manipulasi timestamp, dan ID alternatif ditolak', async () => {
  const store = db();
  await setDoc(doc(store, 'attendance', 'open_caesar'), attendance());
  await assertFails(setDoc(doc(store, 'attendance', 'open_caesar'), attendance()));
  await assertFails(setDoc(doc(store, 'attendance', 'duplicate'), attendance()));
  await assertFails(setDoc(doc(db('other'), 'attendance', 'open_other'), { ...attendance('other'), checkedInAt: new Date(0) }));
});
test('sesi tertutup/belum dibuka dan bukan peserta ditolak', async () => {
  for (const status of ['closed', 'upcoming']) await assertFails(setDoc(doc(db(), 'attendance', `${status}_caesar`), attendance('caesar', status)));
  await assertFails(setDoc(doc(db('outsider'), 'attendance', 'open_outsider'), attendance('outsider')));
});
test('UID palsu dan tanpa login ditolak', async () => {
  await assertFails(setDoc(doc(db(), 'attendance', 'open_other'), attendance('other')));
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'attendance', 'open_caesar'), attendance()));
});
test('query hanya data sendiri; data tetap ada di client baru', async () => {
  await setDoc(doc(db(), 'attendance', 'open_caesar'), attendance());
  const own = await assertSucceeds(getDocs(query(collection(db(), 'attendance'), where('practitionerId', '==', 'caesar'))));
  assert.equal(own.size, 1);
  await assertFails(getDocs(collection(db(), 'attendance')));
  await assertFails(getDoc(doc(db('other'), 'attendance', 'open_caesar')));
});
test('izin dibuat pending, gagal AI tidak menghapus izin', async () => {
  await assertSucceeds(setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission()));
  await assertSucceeds(updateDoc(doc(db('assistant'), 'permissionRequests', 'open_caesar'), { ai: { status: 'failed', error: 'timeout' } }));
  const saved = (await getDoc(doc(db(), 'permissionRequests', 'open_caesar'))).data();
  assert.equal(saved.status, 'pending');
  assert.equal(saved.ai.status, 'failed');
});
test('izin kosong, pendek, terlalu panjang, status palsu dan UID palsu ditolak', async () => {
  for (const reason of [' ', 'a', ' '.repeat(20), 'a'.repeat(1001)]) await assertFails(setDoc(doc(db(), 'permissionRequests', 'open_caesar'), { ...permission(), reason }));
  await assertFails(setDoc(doc(db(), 'permissionRequests', 'open_caesar'), { ...permission(), status: 'approved' }));
  await assertFails(setDoc(doc(db(), 'permissionRequests', 'open_other'), permission('other')));
});
test('izin ganda dan izin sesi tertutup ditolak', async () => {
  await setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission());
  await assertFails(setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission()));
  await assertFails(setDoc(doc(db(), 'permissionRequests', 'closed_caesar'), permission('caesar', 'closed')));
});
test('presensi dan izin tidak dapat dibuat bersamaan maupun setelah satu tercatat', async () => {
  const store = db();
  const batch = writeBatch(store);
  batch.set(doc(store, 'attendance', 'open_caesar'), attendance());
  batch.set(doc(store, 'permissionRequests', 'open_caesar'), permission());
  await assertFails(batch.commit());
  await setDoc(doc(store, 'attendance', 'open_caesar'), attendance());
  await assertFails(setDoc(doc(store, 'permissionRequests', 'open_caesar'), permission()));
});
test('praktikan tidak dapat mengubah keputusan, AI, alasan, maupun sesi', async () => {
  await setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission());
  for (const change of [{ status: 'approved' }, { ai: { status: 'success', category: 'sakit' } }, { reason: 'alasan diganti sendiri' }]) await assertFails(updateDoc(doc(db(), 'permissionRequests', 'open_caesar'), change));
  await assertFails(updateDoc(doc(db(), 'sessions', 'open'), { status: 'closed' }));
});
test('keputusan dan klasifikasi dari Asprak penanggung jawab tersinkron ke listener praktikan', async () => {
  await setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission());
  const ref = doc(db(), 'permissionRequests', 'open_caesar');
  let unsubscribe;
  const changed = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Listener timeout')), 10000);
    unsubscribe = onSnapshot(ref, (snapshot) => {
      if (snapshot.data()?.status === 'approved') { clearTimeout(timeout); resolve(snapshot.data()); }
    }, reject);
  });
  try {
    const assistantRef = doc(db('assistant'), 'permissionRequests', 'open_caesar');
    await assertSucceeds(updateDoc(assistantRef, { ai: { status: 'success', category: 'sakit' } }));
    await assertSucceeds(updateDoc(assistantRef, {
      status: 'approved', decidedBy: 'assistant', decidedByUid: 'assistant',
      decidedAt: serverTimestamp(), decisionNote: 'Silakan beristirahat.',
    }));
    assert.equal((await changed).ai.category, 'sakit');
  } finally { unsubscribe?.(); }
});
test('keputusan izin menolak decidedByUid palsu dan key di luar daftar', async () => {
  await setDoc(doc(db(), 'permissionRequests', 'open_caesar'), permission());
  const ref = doc(db('assistant'), 'permissionRequests', 'open_caesar');
  const decision = { status: 'approved', decidedBy: 'assistant', decidedAt: serverTimestamp(), decisionNote: 'ok' };
  await assertFails(updateDoc(ref, { ...decision, decidedByUid: 'moved-asprak' }));
  await assertFails(updateDoc(ref, { ...decision, decidedByUid: 'assistant', reason: 'diubah' }));
  await assertSucceeds(updateDoc(ref, { ...decision, decidedByUid: 'assistant' }));
  // Sudah diputuskan: tidak bisa diputuskan ulang
  await assertFails(updateDoc(ref, { ...decision, status: 'rejected', decidedByUid: 'assistant' }));
});

// ---------- SRS-55: operasional sesi Asprak ----------

test('SRS-55: pembuatan sesi langsung ditolak agar validasi backend berlaku', async () => {
  const store = db('assistant');
  await assertFails(setDoc(doc(store, 'sessions', 'session_new'), newSession()));
  // Praktikan dilarang membuat sesi
  await assertFails(setDoc(doc(db('caesar'), 'sessions', 'illegal'), newSession({ assistantId: 'caesar' })));
  // Peserta tidak boleh diisi saat dibuat
  await assertFails(setDoc(doc(store, 'sessions', 'with-participants'), newSession({ participantIds: ['caesar'] })));
  // Atas nama Asprak lain
  await assertFails(setDoc(doc(store, 'sessions', 'as-other'), newSession({ assistantId: 'moved-asprak' })));
  // Lab di luar penempatan (lab-b) dan lab dari mata kuliah lain
  await assertFails(setDoc(doc(store, 'sessions', 'wrong-lab'), newSession({ labId: 'lab-b' })));
  await assertFails(setDoc(doc(store, 'sessions', 'wrong-course'), newSession({ courseId: 'basdat' })));
  // Langsung dibuat sebagai "open", jadwal di masa lalu, token tidak valid
  await assertFails(setDoc(doc(store, 'sessions', 'born-open'), newSession({ status: 'open' })));
  await assertFails(setDoc(doc(store, 'sessions', 'past'), newSession({ scheduledStartAt: ts(-HOUR) })));
  await assertFails(setDoc(doc(store, 'sessions', 'bad-token'), newSession({ qrToken: 'pendek' })));
  // Asprak lain yang tidak punya penempatan
  await assertFails(setDoc(doc(db('moved-asprak'), 'sessions', 'no-placement'), newSession({ assistantId: 'moved-asprak' })));
});

test('SRS-55: perubahan jadwal langsung ditolak meski Asprak adalah pemilik', async () => {
  const edit = (extra = {}) => ({ room: 'Lab Multimedia', updatedAt: serverTimestamp(), updatedByUid: 'assistant', ...extra });
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), edit()));
  // Sesi yang sudah dibuka atau ditutup tidak bisa diubah
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'open'), edit()));
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'closed'), edit()));
  // Bukan penanggung jawab
  await assertFails(updateDoc(doc(db('moved-asprak'), 'sessions', 'upcoming'), edit({ updatedByUid: 'moved-asprak' })));
  // Praktikan
  await assertFails(updateDoc(doc(db('caesar'), 'sessions', 'upcoming'), edit({ updatedByUid: 'caesar' })));
  // Field yang tidak boleh diubah
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), edit({ assistantId: 'moved-asprak' })));
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), edit({ qrToken: 'abcdefghij0123456789' })));
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), edit({ attendanceRadiusMeters: 900 })));
  // Memindahkan sesi ke lab di luar penempatan
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'upcoming'), edit({ labId: 'lab-b' })));
});

const futureSession = (startHour, endHour, extra = {}) => ({
  courseId: 'ppk', classId: 'a', labId: 'lab-a', startMs: Date.UTC(2026, 0, 5, startHour),
  endMs: Date.UTC(2026, 0, 5, endHour), ...extra,
});
const scheduleClock = { now: () => Date.UTC(2026, 0, 4) };

test('jadwal bersamaan, perubahan jadwal, dan sesi berulang menolak bentrok secara atomik', async () => {
  await admin.doc('labAssignments/ppk_asprak_moved-asprak').set({ uid: 'moved-asprak', role: 'asprak', courseId: 'ppk', labId: 'lab-a' });
  const a = { input: [futureSession(2, 4)], requestId: 'request-a' };
  const b = { input: [futureSession(3, 5)], requestId: 'request-b' };
  const outcomes = await Promise.allSettled([
    saveScheduledSessions(admin, 'assistant', a, scheduleClock),
    saveScheduledSessions(admin, 'moved-asprak', b, scheduleClock),
  ]);
  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  assert.match(outcomes.find((item) => item.status === 'rejected').reason.message, /bentrok/);
  const winner = outcomes[0].status === 'fulfilled' ? { owner: 'assistant', input: a, end: 4 }
    : { owner: 'moved-asprak', input: b, end: 5 };
  const original = await saveScheduledSessions(admin, winner.owner, winner.input, scheduleClock);
  const adjacent = await saveScheduledSessions(admin, 'assistant', { input: [futureSession(winner.end, 6)], requestId: 'next' }, scheduleClock);
  await assert.rejects(saveScheduledSessions(admin, 'assistant', {
    input: [futureSession(3, 4)], sessionId: adjacent.ids[0],
  }, scheduleClock), /bentrok/);
  const count = (await admin.collection('sessions').get()).size;
  await assert.rejects(saveScheduledSessions(admin, 'assistant', {
    input: [futureSession(8, 9), futureSession(3, 4)], requestId: 'series',
  }, scheduleClock), /bentrok/);
  assert.equal((await admin.collection('sessions').get()).size, count);
  assert.equal((await admin.doc(`sessions/${original.ids[0]}`).get()).data().participantIds.length, 0);
  assert.equal((await admin.doc(`sessions/${adjacent.ids[0]}`).get()).data().scheduledStartAt.toMillis(), futureSession(winner.end, 6).startMs);
  await saveScheduledSessions(admin, 'assistant', {
    input: [futureSession(8, 9)], sessionId: adjacent.ids[0],
  }, scheduleClock);
  const activity = await admin.collection('notificationActivity').get();
  assert.equal(activity.size, 1);
  assert.equal(activity.docs[0].get('published'), false);
  await assert.rejects(saveScheduledSessions(admin, 'outsider', a, scheduleClock), /belum disetujui/);
});

test('sesi mingguan memetakan peserta dan sinkron dengan penempatan serta tolak bentrok lintas lab per Asprak', async () => {
  await addFixtureRoster();
  await admin.doc('courses/basdat').set({ name: 'Basdat' });
  await admin.doc('classes/basdat-a').set({ courseId: 'basdat', name: 'Kelas A' });
  await admin.doc('labs/lab-basdat').set({ ...lab, courseId: 'basdat', name: 'Lab Basdat' });
  await admin.doc('labAssignments/basdat_asprak_assistant').set({ uid: 'assistant', role: 'asprak', courseId: 'basdat', labId: 'lab-basdat' });
  const week0 = futureSession(2, 4);
  const week1 = { ...futureSession(2, 4), startMs: week0.startMs + 7 * 24 * HOUR, endMs: week0.endMs + 7 * 24 * HOUR };
  const scheduled = await saveScheduledSessions(admin, 'assistant', {
    input: [week0, week1],
    requestId: 'weekly-mapped',
  }, scheduleClock);
  assert.equal(scheduled.ids.length, 2);
  for (const sessionId of scheduled.ids) {
    const data = (await admin.doc(`sessions/${sessionId}`).get()).data();
    assert.deepEqual(data.participantIds, ['caesar', 'other']);
    assert.equal(data.participantSnapshots.length, 2);
  }
  const visibleToPraktikan = await assertSucceeds(getDocs(query(
    collection(db('caesar'), 'sessions'),
    where('participantIds', 'array-contains', 'caesar'),
  )));
  for (const sessionId of scheduled.ids) {
    assert.equal(visibleToPraktikan.docs.some((item) => item.id === sessionId), true);
  }
  // Asprak yang sama tidak boleh menjadwalkan sesi pada jam bentrok meski di lab & matkul berbeda
  await assert.rejects(saveScheduledSessions(admin, 'assistant', {
    input: [futureSession(3, 5, { courseId: 'basdat', classId: 'basdat-a', labId: 'lab-basdat' })],
    requestId: 'cross-lab-conflict',
  }, scheduleClock), /bentrok/);
  // Memindahkan praktikan memperbarui participantIds pada sesi upcoming
  await movePlacement(admin, 'aslab-ppk', { assignmentId: 'ppk_praktikan_other', toLabId: 'lab-b' });
  for (const sessionId of scheduled.ids) {
    assert.deepEqual((await admin.doc(`sessions/${sessionId}`).get()).data().participantIds, ['caesar']);
  }
  // Menambah penempatan baru memperbarui sesi upcoming target secara otomatis
  await admin.doc('users/outsider').update({ role: 'praktikan' });
  await savePlacements(admin, 'aslab-ppk', [{ uid: 'outsider', role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-a' }]);
  for (const sessionId of scheduled.ids) {
    assert.deepEqual((await admin.doc(`sessions/${sessionId}`).get()).data().participantIds.sort(), ['caesar', 'outsider']);
  }
});

test('backend menutup sesi yang waktu akhirnya lewat saat aplikasi tidak dibuka', async () => {
  assert.equal(await expireScheduledSessions(admin), 1);
  assert.equal((await admin.doc('sessions/expired-open').get()).get('status'), 'closed');
  assert.equal((await admin.doc('sessions/open').get()).get('status'), 'open');
  assert.equal(await expireScheduledSessions(admin), 0);
});

test('impor penempatan idempoten, konflik diarahkan ke pindah, dan lab berujukan tetap utuh', async () => {
  const item = { uid: 'caesar', role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-a' };
  assert.deepEqual(await savePlacements(admin, 'aslab-ppk', [item]), { saved: 1, skipped: 0, errors: [] });
  assert.deepEqual(await savePlacements(admin, 'aslab-ppk', [item]), { saved: 0, skipped: 1, errors: [] });
  const mixed = await savePlacements(admin, 'aslab-ppk', [{ ...item, labId: 'lab-b' }, { ...item, uid: 'other' }]);
  assert.equal(mixed.saved, 1);
  assert.match(mixed.errors[0].message, /menu pindah/);
  await assert.rejects(deleteEmptyLab(admin, 'aslab-other', 'lab-b'), /luar cakupan/);
  await assert.rejects(deleteEmptyLab(admin, 'aslab-ppk', 'lab-a'), /masih dirujuk/);
  await movePlacement(admin, 'aslab-ppk', { assignmentId: 'ppk_praktikan_caesar', toLabId: 'lab-b' });
  assert.equal((await admin.doc('labAssignments/ppk_praktikan_caesar').get()).data().labId, 'lab-b');
  assert.equal((await admin.collection('assignmentMoves').get()).size, 1);
  await assert.rejects(deleteEmptyLab(admin, 'aslab-ppk', 'lab-b'), /masih dirujuk/);
  await admin.doc('labs/lab-empty').set({ ...lab, name: 'Lab kosong' });
  await assertFails(deleteDoc(doc(db('aslab-ppk'), 'labs', 'lab-empty')));
  await deleteEmptyLab(admin, 'aslab-ppk', 'lab-empty');
  assert.equal((await admin.doc('labs/lab-empty').get()).exists, false);
});

test('penghapusan lab bersamaan dengan penempatan tidak meninggalkan rujukan yatim', async () => {
  await admin.doc('labs/lab-race').set({ ...lab, name: 'Lab race' });
  await Promise.allSettled([
    deleteEmptyLab(admin, 'aslab-ppk', 'lab-race'),
    savePlacements(admin, 'aslab-ppk', [{ uid: 'caesar', role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-race' }]),
  ]);
  const labExists = (await admin.doc('labs/lab-race').get()).exists;
  const placement = (await admin.doc('labAssignments/ppk_praktikan_caesar').get()).data();
  assert.equal(labExists, placement?.labId === 'lab-race');
});

test('profil dan riwayat pembayaran hanya mengungkap data sesuai role dan scope', async () => {
  await addFixtureRoster();
  await admin.doc('users/caesar').update({ name: 'Praktikan Uji', nim: '20261203', fcmTokens: ['private-testing-token'] });
  await assertFails(getDoc(doc(db('assistant'), 'users', 'caesar')));
  await assertFails(getDocs(collection(db('aslab-ppk'), 'users')));
  const lookup = await lookupPlacementAccounts(admin, 'aslab-ppk', { courseId: 'ppk', role: 'praktikan', identifiers: ['20261203'] });
  assert.deepEqual(lookup.profiles.map((user) => user.uid), ['caesar']);
  assert.equal('fcmTokens' in lookup.profiles[0], false);
  await assert.rejects(lookupPlacementAccounts(admin, 'aslab-other', { courseId: 'ppk', role: 'praktikan', identifiers: ['20261203'] }), /luar cakupan/);
  const roster = await readRelatedProfiles(admin, 'assistant', { courseId: 'ppk', uids: ['caesar', 'outsider'] });
  assert.deepEqual(roster.profiles.map((user) => user.uid), ['caesar']);
  assert.equal('email' in roster.profiles[0], false);
  await assertFails(setDoc(doc(db('new-account'), 'users', 'new-account'), { role: 'praktikan', roles: ['praktikan', 'asprak'], approvalStatus: 'approved' }));
  await assertFails(setDoc(doc(db('new-asprak'), 'users', 'new-asprak'), { role: 'asisten', roles: ['asisten'], approvalStatus: 'approved' }));
  await assertSucceeds(setDoc(doc(db('new-asprak'), 'users', 'new-asprak'), { role: 'asisten', roles: ['asisten'], approvalStatus: 'pending' }));

  await admin.doc('fineBills/test_bill').set({ courseId: 'ppk', practitionerId: 'caesar' });
  await admin.doc('paymentAttempts/test_attempt').set({ billId: 'test_bill', practitionerId: 'caesar', orderId: 'test_attempt', snapToken: 'private-snap-token', status: 'pending' });
  assert.equal((await assertSucceeds(getDocs(query(collection(db(), 'paymentAttempts'), where('practitionerId', '==', 'caesar'))))).size, 1);
  await assertFails(getDoc(doc(db('other'), 'paymentAttempts', 'test_attempt')));
  await assertFails(getDocs(collection(db('aslab-ppk'), 'paymentAttempts')));
  assert.equal('snapToken' in (await readAslabBillAttempts(admin, 'aslab-ppk', 'test_bill')).attempts[0], false);
  await assert.rejects(readAslabBillAttempts(admin, 'aslab-other', 'test_bill'), /luar cakupan/);
});

test('SRS-55: sesi hanya dapat dihapus Asprak penanggung jawab selama upcoming', async () => {
  await assertFails(deleteDoc(doc(db('caesar'), 'sessions', 'upcoming')));
  await assertFails(deleteDoc(doc(db('moved-asprak'), 'sessions', 'upcoming')));
  await assertFails(deleteDoc(doc(db('assistant'), 'sessions', 'open')));
  await assertSucceeds(deleteDoc(doc(db('assistant'), 'sessions', 'upcoming')));
  await env.withSecurityRulesDisabled(async (context) => {
    assert.equal((await getDoc(doc(context.firestore(), 'sessions', 'upcoming'))).exists(), false);
  });
});

test('SRS-55: buka sesi menyalin radius/grace dari lab dan hanya pada jam terjadwal', async () => {
  const ref = (uid = 'assistant', id = 'ready') => doc(db(uid), 'sessions', id);
  // Praktikan dan Asprak non-penanggung-jawab ditolak
  await assertFails(updateDoc(ref('caesar'), openPayload({ openedByUid: 'caesar' })));
  await assertFails(updateDoc(ref('moved-asprak'), openPayload({ openedByUid: 'moved-asprak' })));
  // Radius/grace tidak boleh dikarang, key tambahan ditolak, snapshot harus sepadan
  await assertFails(updateDoc(ref(), openPayload({ attendanceRadiusMeters: 500 })));
  await assertFails(updateDoc(ref(), openPayload({ graceMinutes: 120 })));
  await assertFails(updateDoc(ref(), openPayload({ qrToken: 'abcdefghij0123456789' })));
  await assertFails(updateDoc(ref(), openPayload({ labSnapshot: { ...openPayload().labSnapshot, latitude: -7.08 } })));
  await assertFails(updateDoc(ref(), openPayload({ participantSnapshots: [] })));
  await assertFails(updateDoc(ref(), openPayload({ openedByUid: 'moved-asprak' })));
  // Sebelum jam mulai (sesi "upcoming" mulai +1 jam) ditolak
  await assertFails(updateDoc(ref('assistant', 'upcoming'), openPayload()));
  // Setelah jam selesai (sesi "closed" sudah lewat) ditolak
  await assertFails(updateDoc(ref('assistant', 'closed'), openPayload()));
  await assertFails(updateDoc(ref(), openPayload()));
  await addFixtureRoster();
  await assert.rejects(openScheduledSession(admin, 'moved-asprak', 'ready'), /dikelola Asprak lain/);
  await assert.rejects(openScheduledSession(admin, 'assistant', 'upcoming'), /jam terjadwal/);
  // Masih ada sesi "open" aktif di lab-a / milik assistant → tidak boleh ada >1 sesi aktif bersamaan
  await assert.rejects(openScheduledSession(admin, 'assistant', 'ready'), /sedang aktif/);
  await admin.doc('sessions/open').update({ status: 'closed' });
  // Sesi lain milik Asprak yang sama di lab berbeda yang masih aktif juga menolak pembukaan sesi kedua
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'sessions', 'other-lab-open'), sessionDoc('open', -HOUR, HOUR, { labId: 'lab-b' }));
  });
  await assert.rejects(openScheduledSession(admin, 'assistant', 'ready'), /sedang aktif/);
  await admin.doc('sessions/other-lab-open').update({ status: 'closed' });
  // Sesi open yang sudah melewati jam selesainya (expired-open) ditutup otomatis saat sesi baru dibuka
  await openScheduledSession(admin, 'assistant', 'ready');
  const opened = (await getDoc(ref())).data();
  assert.equal(opened.status, 'open');
  assert.equal(opened.attendanceRadiusMeters, lab.radiusMeters);
  assert.deepEqual(opened.participantIds, ['caesar', 'other']);
  assert.equal((await admin.doc('sessions/expired-open').get()).get('status'), 'closed');
  // Tutup sementara lalu buka kembali selama rentang jam masih berjalan; openedAt awal dipertahankan
  const firstOpenedAt = opened.openedAt.toMillis();
  await assertSucceeds(updateDoc(ref(), closePayload()));
  assert.equal((await getDoc(ref())).data().status, 'closed');
  await openScheduledSession(admin, 'assistant', 'ready');
  const reopened = (await getDoc(ref())).data();
  assert.equal(reopened.status, 'open');
  assert.equal(reopened.openedAt.toMillis(), firstOpenedAt);
  assert.equal('closedAt' in reopened, false);
  // Sesi closed yang jamnya sudah berakhir tetap ditolak saat coba dibuka kembali
  await assert.rejects(openScheduledSession(admin, 'assistant', 'closed'), /melewati jam selesai/);
});

test('SRS-55: Asprak yang sudah tidak ditempatkan di lab tidak bisa membuka sesi', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'labAssignments', 'ppk_asprak_assistant'), { labId: 'lab-b' });
  });
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'ready'), openPayload()));
});

test('SRS-55: tutup sesi hanya oleh penanggung jawab dan hanya selama berjalan', async () => {
  await assertFails(updateDoc(doc(db('caesar'), 'sessions', 'open'), closePayload('caesar')));
  await assertFails(updateDoc(doc(db('moved-asprak'), 'sessions', 'open'), closePayload('moved-asprak')));
  // closedByUid palsu
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'open'), closePayload('moved-asprak')));
  // Hanya status tanpa jejak penutup ditolak selagi sesi masih berjalan
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'open'), { status: 'closed' }));
  await assertSucceeds(updateDoc(doc(db('assistant'), 'sessions', 'open'), closePayload()));
  assert.equal((await getDoc(doc(db('assistant'), 'sessions', 'open'))).data().closedByUid, 'assistant');
  // Sesi yang sudah ditutup tidak bisa "ditutup" lagi
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'closed'), closePayload()));
});

test('SRS-55: sinkron status setelah jam selesai hanya mengubah status', async () => {
  await assertSucceeds(updateDoc(doc(db('assistant'), 'sessions', 'expired-open'), { status: 'closed' }));
  // Sesi yang jam selesainya belum lewat tidak bisa ditutup tanpa jejak penutup
  await assertFails(updateDoc(doc(db('assistant'), 'sessions', 'open'), { status: 'closed' }));
  // Bukan penanggung jawab
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'sessions', 'expired-open'), { status: 'open' });
  });
  await assertFails(updateDoc(doc(db('moved-asprak'), 'sessions', 'expired-open'), { status: 'closed' }));
});

test('SRS-31: sesi lama tanpa token boleh diberi token satu kali; token valid tidak bisa diputar', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'sessions', 'legacy-token'),
      (() => { const { qrToken, ...rest } = sessionDoc('upcoming', HOUR, 3 * HOUR); return rest; })());
  });
  const ref = doc(db('assistant'), 'sessions', 'legacy-token');
  await assertFails(updateDoc(doc(db('moved-asprak'), 'sessions', 'legacy-token'), { qrToken: 'abcdefghij0123456789' }));
  await assertFails(updateDoc(ref, { qrToken: 'pendek' }));
  await assertSucceeds(updateDoc(ref, { qrToken: 'abcdefghij0123456789' }));
  await assertFails(updateDoc(ref, { qrToken: 'zzzzzzzzzz9999999999' }));
});

// ---------- SRS-61: pembatasan hak Asprak ----------

test('SRS-61: Asprak hanya membaca sesi miliknya; query harus difilter assistantId', async () => {
  await seedOwnership();
  await assertSucceeds(getDoc(doc(db('assistant'), 'sessions', 'owned-open')));
  await assertFails(getDoc(doc(db('assistant'), 'sessions', 'foreign-open')));
  const own = await assertSucceeds(getDocs(query(collection(db('assistant'), 'sessions'), where('assistantId', '==', 'assistant'))));
  assert.ok(own.size > 0);
  assert.equal(own.docs.every((item) => item.data().assistantId === 'assistant'), true);
  // Query seluruh koleksi (tanpa filter) harus ditolak
  await assertFails(getDocs(collection(db('assistant'), 'sessions')));
});

test('SRS-61: Aslab hanya membaca sesi mata kuliah dalam scope-nya', async () => {
  await assertSucceeds(getDoc(doc(db('aslab-ppk'), 'sessions', 'open')));
  await assertFails(getDoc(doc(db('aslab-other'), 'sessions', 'open')));
  await assertFails(updateDoc(doc(db('aslab-ppk'), 'sessions', 'upcoming'), { room: 'Diretas' }));
});

test('SRS-61: penempatan dibatasi ke pemilik, Aslab terscope, dan lab Asprak aktif', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, 'labAssignments', 'ppk_praktikan_caesar'), {
      uid: 'caesar', role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-a',
    });
    await setDoc(doc(store, 'labAssignments', 'ppk_praktikan_other'), {
      uid: 'other', role: 'praktikan', courseId: 'ppk', classId: 'a', labId: 'lab-b',
    });
    await setDoc(doc(store, 'assignmentMoves', 'ppk_move'), {
      uid: 'caesar', role: 'praktikan', courseId: 'ppk', fromLabId: 'lab-a', toLabId: 'lab-b',
    });
    await setDoc(doc(store, 'assignmentMoves', 'basdat_move'), {
      uid: 'other', role: 'praktikan', courseId: 'basdat', fromLabId: 'lab-c', toLabId: 'lab-d',
    });
  });

  await assertSucceeds(getDoc(doc(db('assistant'), 'labAssignments', 'ppk_asprak_assistant')));
  await assertSucceeds(getDoc(doc(db('assistant'), 'labAssignments', 'ppk_praktikan_caesar')));
  await assertFails(getDoc(doc(db('assistant'), 'labAssignments', 'ppk_praktikan_other')));
  await assertSucceeds(getDoc(doc(db('caesar'), 'labAssignments', 'ppk_praktikan_caesar')));
  await assertFails(getDoc(doc(db('outsider'), 'labAssignments', 'ppk_praktikan_caesar')));
  await assertSucceeds(getDoc(doc(db('aslab-ppk'), 'assignmentMoves', 'ppk_move')));
  await assertFails(getDoc(doc(db('aslab-ppk'), 'assignmentMoves', 'basdat_move')));
  await assertSucceeds(getDoc(doc(db('caesar'), 'assignmentMoves', 'ppk_move')));
  await assertFails(getDoc(doc(db('outsider'), 'assignmentMoves', 'ppk_move')));

  const scopedRoster = await assertSucceeds(getDocs(query(
    collection(db('assistant'), 'labAssignments'),
    where('role', '==', 'praktikan'),
    where('courseId', '==', 'ppk'),
    where('labId', '==', 'lab-a'),
  )));
  assert.equal(scopedRoster.size, 1);
  await assertFails(getDocs(query(
    collection(db('assistant'), 'labAssignments'),
    where('role', '==', 'praktikan'),
    where('courseId', '==', 'ppk'),
  )));
  await assertFails(getDocs(collection(db('outsider'), 'labAssignments')));
});

test('SRS-61: rekap presensi dan izin hanya terbaca oleh penanggung jawab sesi', async () => {
  await seedOwnership();
  await assertSucceeds(getDoc(doc(db('assistant'), 'attendance', 'owned-open_caesar')));
  await assertFails(getDoc(doc(db('assistant'), 'attendance', 'foreign-open_caesar')));
  await assertFails(getDoc(doc(db('assistant'), 'permissionRequests', 'foreign-open_caesar')));
  const rekap = await assertSucceeds(getDocs(query(collection(db('assistant'), 'attendance'), where('sessionId', '==', 'owned-open'))));
  assert.equal(rekap.size, 1);
  await assertFails(getDocs(query(collection(db('assistant'), 'attendance'), where('sessionId', '==', 'foreign-open'))));
  await assertFails(getDocs(collection(db('assistant'), 'attendance')));
  await assertFails(getDoc(doc(db('assistant'), 'fineBills', 'existing-bill')));
  await assertSucceeds(getDoc(doc(db('aslab-ppk'), 'fineBills', 'existing-bill')));
  await assertSucceeds(getDoc(doc(db('caesar'), 'fineBills', 'existing-bill')));
});

test('SRS-61: query izin per sesi dengan "in" (dipakai subscribePermissionRequests)', async () => {
  await seedOwnership();
  const ok = await assertSucceeds(getDocs(query(collection(db('assistant'), 'permissionRequests'), where('sessionId', 'in', ['owned-open']))));
  assert.equal(ok.size, 1);
  await assertFails(getDocs(query(collection(db('assistant'), 'permissionRequests'), where('sessionId', 'in', ['owned-open', 'foreign-open']))));
});

test('SRS-61: Asprak hanya menutup sesi lama miliknya dan tidak mengubah konfigurasi', async () => {
  await seedOwnership();
  const originalAssistant = db('assistant');
  const movedAssistant = db('moved-asprak');

  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'sessions', 'owned-open'), { qrToken: firestore.deleteField() });
  });
  await assertFails(updateDoc(doc(movedAssistant, 'sessions', 'owned-open'), { qrToken: 'abcdef0123456789' }));
  await assertSucceeds(updateDoc(doc(originalAssistant, 'sessions', 'owned-open'), { qrToken: 'abcdef0123456789' }));

  await assertSucceeds(updateDoc(doc(originalAssistant, 'sessions', 'owned-open'), closePayload()));
  await assertFails(updateDoc(doc(movedAssistant, 'sessions', 'owned-open'), closePayload('moved-asprak')));
  await assertFails(updateDoc(doc(originalAssistant, 'sessions', 'foreign-open'), closePayload()));
  await assertFails(updateDoc(doc(originalAssistant, 'sessions', 'owned-open'), { attendanceRadiusMeters: 500 }));
  // Sesi berjalan tidak bisa diubah konfigurasinya selama masih berjalan
  await assertFails(updateDoc(doc(originalAssistant, 'sessions', 'open'), { attendanceRadiusMeters: 500 }));
  await assertFails(updateDoc(doc(originalAssistant, 'sessions', 'open'), { graceMinutes: 120 }));
});

test('SRS-61: Asprak lain tidak dapat memutuskan izin; mutasi lab, penempatan, denda, notifikasi palsu ditolak', async () => {
  await seedOwnership();
  const originalAssistant = db('assistant');
  const movedAssistant = db('moved-asprak');

  await assertFails(updateDoc(doc(movedAssistant, 'permissionRequests', 'owned-open_caesar'), {
    status: 'approved', decidedBy: 'moved-asprak', decidedByUid: 'moved-asprak', decidedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(originalAssistant, 'labs', 'lab-a'), { radiusMeters: 500 }));
  await assertFails(setDoc(doc(originalAssistant, 'labAssignments', 'new-placement'), {
    uid: 'assistant', role: 'praktikan', courseId: 'ppk', labId: 'lab-a',
  }));
  await assertFails(setDoc(doc(originalAssistant, 'fineBills', 'fake-bill'), { practitionerId: 'caesar', amountIdr: 10000 }));
  await assertFails(updateDoc(doc(originalAssistant, 'fineBills', 'existing-bill'), { status: 'paid' }));
  await assertFails(setDoc(doc(originalAssistant, 'notifications', 'forged-notification'), {
    toUserId: 'caesar', type: 'payment_success', title: 'Tagihan lunas', body: 'Pembayaran berhasil.',
    billId: 'existing-bill', createdAt: serverTimestamp(), read: false,
  }));
});

test('SRS-15: sesi hanya terbaca praktikan peserta; praktikan tidak bisa mengubah sesi', async () => {
  const caesarStore = db('caesar');
  await assertSucceeds(getDoc(doc(caesarStore, 'sessions', 'open')));
  await assertFails(getDoc(doc(db('outsider'), 'sessions', 'open')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'sessions', 'open')));
  await assertFails(updateDoc(doc(caesarStore, 'sessions', 'upcoming'), { status: 'open' }));
  await assertFails(updateDoc(doc(caesarStore, 'sessions', 'open'), { status: 'closed' }));
  await assertFails(updateDoc(doc(caesarStore, 'sessions', 'open'), { room: 'Ruang Diretas' }));
  await assertFails(deleteDoc(doc(caesarStore, 'sessions', 'open')));
});

test('SRS-15: koleksi courses baca-saja untuk semua peran (seed lewat Admin SDK)', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'courses', 'c-mobile'), { name: 'Pemrograman Mobile', code: 'IF123' });
  });
  await assertSucceeds(getDoc(doc(db('caesar'), 'courses', 'c-mobile')));
  await assertSucceeds(getDoc(doc(db('assistant'), 'courses', 'c-mobile')));
  await assertFails(setDoc(doc(db('assistant'), 'courses', 'c-new'), { name: 'Baru', code: 'IF999' }));
  await assertFails(setDoc(doc(db('caesar'), 'courses', 'c-hacked'), { name: 'Hacked', code: 'BAD' }));
  await assertFails(updateDoc(doc(db('caesar'), 'courses', 'c-mobile'), { name: 'Diretas' }));
});
