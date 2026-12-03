import { doc, GeoPoint, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import type { CloudSession, SessionSummary } from '@/types/practitioner';
import type { CheckInEvidence } from '@/types/sprint-three';
import { isDocumentId, readLab, validateCheckIn } from '@/utils/attendance-location';
import { getSessionStatus } from '@/utils/session-status';

export function validateReason(reason: string) {
  const trimmed = reason.trim();
  if (trimmed.length < 10) return 'Jelaskan alasan izin minimal 10 karakter.';
  if (trimmed.length > 1000) return 'Alasan izin maksimal 1.000 karakter.';
  return null;
}
// Salin label sesi agar Riwayat tetap punya informasi jika sesi tidak muncul di daftar.
function summary(session: CloudSession): SessionSummary {
  const { courseName, className, dateLabel, timeRange, room, assistantName } = session;
  return { courseName, className, dateLabel, timeRange, room, assistantName };
}

// Satu kombinasi sesi dan UID menghasilkan ID yang sama untuk presensi maupun izin.
// Baca kedua catatan dalam satu transaksi agar percobaan bersamaan diperiksa ulang.
export async function recordParticipation(sessionId: string, reason?: string, evidence?: CheckInEvidence) {
  const user = auth?.currentUser;
  if (!user || !db) throw new Error('Login Firebase diperlukan untuk melanjutkan.');
  if (!isDocumentId(sessionId)) throw new Error('ID sesi tidak valid. Pilih sesi kembali.');
  if (reason !== undefined) {
    const invalid = validateReason(reason);
    if (invalid) throw new Error(invalid);
  }
  const database = db;
  const uid = user.uid;
  const id = `${sessionId}_${uid}`;
  return runTransaction(database, async (transaction) => {
    const sessionRef = doc(database, 'sessions', sessionId);
    const attendanceRef = doc(database, 'attendance', id);
    const permissionRef = doc(database, 'permissionRequests', id);
    const [sessionDoc, attendanceDoc, permissionDoc] = await Promise.all([
      transaction.get(sessionRef), transaction.get(attendanceRef), transaction.get(permissionRef),
    ]);
    if (!sessionDoc.exists()) throw new Error('Sesi sudah dihapus oleh asisten.');
    const session = sessionDoc.data() as CloudSession;
    if (!Array.isArray(session.participantIds) || !session.participantIds.includes(uid)) throw new Error('Kamu bukan peserta sesi ini.');
    if (attendanceDoc.exists()) throw new Error('Presensi untuk sesi ini sudah tercatat.');
    if (permissionDoc.exists()) throw new Error('Izin untuk sesi ini sudah diajukan. Periksa statusnya di riwayat.');

    // Gabungkan status tersimpan dan jadwal untuk memeriksa apakah sesi masih berlaku
    // pada saat transaksi dijalankan.
    const live = { ...session, id: sessionId };
    const liveStatus = getSessionStatus(live);
    // Parameter reason menentukan apakah transaksi mencatat presensi atau izin.
    if (reason === undefined) {
      if (liveStatus === 'upcoming') throw new Error('Sesi belum dibuka. Presensi bisa dilakukan setelah jam mulai.');
      if (liveStatus !== 'open') throw new Error('Sesi sudah ditutup. Presensi tidak dapat dilakukan lagi.');
      if (!isDocumentId(session.labId)) throw new Error('Laboratorium sesi belum diatur. Hubungi asisten.');
      if (!evidence) throw new Error('Lokasi perangkat wajib diperiksa sebelum presensi.');
      let lab: ReturnType<typeof readLab>;
      if (session.labSnapshot) {
        lab = readLab(session.labId, {
            courseId: session.labSnapshot.courseId || session.courseId,
            name: session.labSnapshot.name,
            locationLabel: session.labSnapshot.locationLabel,
            latitude: session.labSnapshot.latitude,
            longitude: session.labSnapshot.longitude,
            radiusMeters: session.labSnapshot.radiusMeters,
            graceMinutes: session.labSnapshot.graceMinutes,
          });
      } else {
        const labDoc = await transaction.get(doc(database, 'labs', session.labId));
        if (!labDoc.exists()) throw new Error('Laboratorium sesi tidak ditemukan. Hubungi asisten.');
        lab = readLab(labDoc.id, labDoc.data());
      }
      validateCheckIn(live, lab, evidence);
      const { position, method } = evidence;
      transaction.set(attendanceRef, {
        sessionId, practitionerId: uid, checkedInAt: serverTimestamp(), session: summary(session),
        labId: lab.id, method, evaluationPending: true,
        location: {
          point: new GeoPoint(position.latitude, position.longitude),
          accuracy: position.accuracy,
          observedAt: Timestamp.fromMillis(position.timestamp),
        },
        ...(method === 'qr' ? { qrToken: evidence.qr!.token } : {}),
      });
    } else {
      if (liveStatus === 'closed') throw new Error('Sesi sudah ditutup. Hubungi asisten untuk pengajuan susulan.');
      transaction.set(permissionRef, {
        sessionId, practitionerId: uid, reason: reason.trim(), status: 'pending',
        createdAt: serverTimestamp(), session: summary(session), ai: { status: 'pending' },
      });
    }
    return id;
  });
}
