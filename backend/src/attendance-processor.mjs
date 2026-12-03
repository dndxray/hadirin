import {
  buildFineBillRecord,
  buildNotificationEvent,
  evaluateTimeliness,
  resolveFineAmountIdr,
  resolveGraceMinutes,
  resolveScheduledStartMs,
  toMillis,
} from './timeliness.mjs';

const defaultClock = {
  serverTimestamp: () => new Date(),
  fromMillis: (ms) => new Date(ms),
};

/**
 * SRS-57, SRS-58, SRS-60:
 * Memproses dokumen attendance/{attendanceId} secara atomik di backend menggunakan waktu server.
 * - Memeriksa bahwa izin tidak berstatus 'approved'
 * - Menghitung 'on_time' vs 'late' dari checkedInAt server vs scheduledStartAt + graceMinutes
 * - Menulis timeliness pada attendance/{attendanceId}
 * - Jika 'late', membuat tepat satu fineBills/{attendanceId} dan event notifikasi untuk Elza
 */
export async function processAttendanceRecord(db, attendanceId, options = {}) {
  const { requesterUid = null, fineAmountIdr, clock = defaultClock } = options;
  const amountIdr = resolveFineAmountIdr(fineAmountIdr ?? process.env.FINE_AMOUNT_IDR);

  return db.runTransaction(async (transaction) => {
    const attendanceRef = db.collection('attendance').doc(attendanceId);
    const attendanceSnap = await transaction.get(attendanceRef);
    if (!attendanceSnap.exists) {
      const error = new Error('Data presensi tidak ditemukan.');
      error.statusCode = 404;
      throw error;
    }

    const attendance = attendanceSnap.data();
    if (requesterUid && attendance.practitionerId !== requesterUid) {
      const err = new Error('Kamu tidak memiliki akses untuk memproses presensi ini.');
      err.statusCode = 403;
      throw err;
    }

    const sessionRef = db.collection('sessions').doc(attendance.sessionId);
    const permissionRef = db.collection('permissionRequests').doc(attendanceId);
    const fineBillRef = db.collection('fineBills').doc(attendanceId);

    const [sessionSnap, permissionSnap, fineBillSnap] = await Promise.all([
      transaction.get(sessionRef),
      transaction.get(permissionRef),
      transaction.get(fineBillRef),
    ]);

    if (!sessionSnap.exists) {
      throw new Error('Data sesi presensi tidak ditemukan.');
    }

    // SRS-59 / SRS-58: Izin disetujui tidak menghasilkan tagihan
    if (permissionSnap.exists && permissionSnap.data()?.status === 'approved') {
      if (attendance.evaluationPending === true) transaction.update(attendanceRef, { evaluationPending: false });
      return {
        attendanceId,
        timeliness: attendance.timeliness ?? null,
        fineCreated: false,
        reason: 'excused_permission',
      };
    }

    // Jika sudah pernah dievaluasi dan (bukan late atau tagihan sudah ada), kembalikan secara idempoten
    if (attendance.timeliness && (attendance.timeliness === 'on_time' || fineBillSnap.exists)) {
      if (attendance.evaluationPending === true) transaction.update(attendanceRef, { evaluationPending: false });
      return {
        attendanceId,
        timeliness: attendance.timeliness,
        fineCreated: false,
        billId: fineBillSnap.exists ? attendanceId : null,
      };
    }

    const session = sessionSnap.data();
    let lab = null;
    if (session.graceMinutes === undefined && (attendance.labId || session.labId)) {
      const labSnap = await transaction.get(db.collection('labs').doc(attendance.labId || session.labId));
      if (labSnap.exists) lab = labSnap.data();
    }

    const checkedInAtMs = toMillis(attendance.checkedInAt);
    const scheduledStartAtMs = resolveScheduledStartMs(session);
    const graceMinutes = resolveGraceMinutes(session, lab);
    const evaluation = evaluateTimeliness(checkedInAtMs, scheduledStartAtMs, graceMinutes);

    transaction.update(attendanceRef, {
      evaluationPending: false,
      timeliness: evaluation.timeliness,
      timelinessEvaluatedAt: clock.serverTimestamp(),
      graceMinutesSnapshot: graceMinutes,
      deadlineAt: clock.fromMillis(evaluation.deadlineMs),
    });

    let fineCreated = false;
    if (evaluation.timeliness === 'late' && !fineBillSnap.exists) {
      const billData = buildFineBillRecord({
        attendanceId,
        attendance,
        session,
        amountIdr,
        createdAt: clock.serverTimestamp(),
      });
      transaction.set(fineBillRef, billData);

      const eventId = `fine_created_${attendanceId}`;
      const eventRef = db.collection('notificationEvents').doc(eventId);
      const courseLabel = billData.session.courseName || 'Praktikum';
      transaction.set(
        eventRef,
        buildNotificationEvent({
          eventId,
          type: 'fine_bill_created',
          recipientId: attendance.practitionerId,
          billId: attendanceId,
          sessionId: attendance.sessionId,
          transition: 'unpaid',
          title: 'Tagihan Denda Keterlambatan',
          body: `Presensi ${courseLabel} tercatat terlambat. Tagihan Rp ${billData.amountIdr.toLocaleString('id-ID')} telah dibuat.`,
          createdAt: clock.serverTimestamp(),
        }),
        { merge: true }
      );
      fineCreated = true;
    }

    return {
      attendanceId,
      timeliness: evaluation.timeliness,
      lateByMs: evaluation.lateByMs,
      fineCreated,
      billId: evaluation.timeliness === 'late' ? attendanceId : null,
    };
  });
}

export function startAttendanceWorker(db, options = {}) {
  const { logger = console, intervalMs = 30_000 } = options;
  const pending = db.collection('attendance').where('evaluationPending', '==', true);
  const batchSize = 50;
  let active = true;
  let running = false;
  let cursor;

  async function recover() {
    if (!active || running) return;
    running = true;
    try {
      const page = cursor ? pending.startAfter(cursor) : pending;
      const snapshot = await page.limit(batchSize).get();
      cursor = snapshot.size === batchSize ? snapshot.docs.at(-1) : undefined;
      for (const doc of snapshot.docs) {
        if (!active) return;
        try {
          await processAttendanceRecord(db, doc.id, options);
        } catch (error) {
          logger.warn('[Hadirin] Evaluasi presensi akan dicoba ulang.', doc.id, error.message);
        }
      }
    } catch (error) {
      logger.warn('[Hadirin] Antrean evaluasi presensi belum dapat diperiksa.', error.message);
    } finally {
      running = false;
    }
  }

  void recover();
  const timer = setInterval(recover, intervalMs);
  timer.unref?.();
  return () => { active = false; clearInterval(timer); };
}
