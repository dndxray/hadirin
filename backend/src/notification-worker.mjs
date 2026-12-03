import { FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { createHash } from 'node:crypto';

const MAX_ATTEMPTS = 5;
const RECOVERY_INTERVAL_MS = 60_000;
const RECOVERY_OVERLAP_MS = 120_000;
const VALID_TYPES = new Set([
  'session_opened',
  'session_updated',
  'permission_decided',
  'fine_bill_created',
  'payment_pending',
  'payment_success',
  'payment_failed',
]);

// Kode error FCM yang berarti token tidak bisa dipakai lagi dan tidak akan berhasil
// walau dicoba ulang: aplikasi dihapus / token diganti, atau token dibuat oleh
// project/sender ID lain (mismatched-credential, misalnya development build lama
// dengan google-services.json lama).
// Token seperti ini dibuang dari users/{uid}.fcmTokens dan tidak dicoba ulang.
// Setelah login ulang di app yang di-build dengan config yang benar, token baru tersimpan lagi.
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
]);

function isFcmToken(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_:.-]{50,4096}$/.test(value);
}

function documentId(value) {
  return createHash('sha256').update(value).digest('hex');
}

function toMillis(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return value ? Date.parse(value) || 0 : 0;
}
// Memvalidasi event lalu membentuk pesan FCM (tanpa token; token ditambahkan saat kirim).

function eventMessage(event) {
  if (
    !event
    || !VALID_TYPES.has(event.type)
    || typeof event.recipientId !== 'string'
    || !event.recipientId
    || typeof event.title !== 'string'
    || typeof event.body !== 'string'
  ) {
    throw new Error('Event notifikasi tidak memiliki penerima atau payload yang valid.');
  }
  return {
    notification: {
      title: event.title,
      body: event.body,
    },
    // Semua nilai `data` pada FCM wajib string.
    data: {
      type: String(event.type),
      recipientId: String(event.recipientId),
      ...(event.sessionId ? { sessionId: String(event.sessionId) } : {}),
      ...(event.billId ? { billId: String(event.billId) } : {}),
    },
    android: {
      priority: 'high',
      notification: {
        channelId: 'praktikum',
        sound: 'default',
      },
    },
  };
}

async function ensureInboxDocument(db, eventId, event) {
  const inboxRef = db.collection('notifications').doc(eventId);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(inboxRef);
    if (snapshot.exists) return;
    transaction.create(inboxRef, {
      eventId,
      recipientId: event.recipientId,
      toUserId: event.recipientId,
      type: event.type,
      title: event.title,
      body: event.body,
      ...(event.sessionId ? { sessionId: event.sessionId } : {}),
      ...(event.billId ? { billId: event.billId } : {}),
      createdAt: event.createdAt ?? new Date(),
      read: false,
    });
  });
}

async function claimDelivery(db, deliveryRef, event, tokenHash, now) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(deliveryRef);
    const previous = snapshot.exists ? snapshot.data() : {};
    if (previous.status === 'accepted') return null;
    if (previous.status === 'sending' && now() - toMillis(previous.updatedAt) < 120_000) return null;
    const attempts = Number(previous.attempts || 0);
    if (attempts >= MAX_ATTEMPTS) return null;
    const nextAttempt = attempts + 1;
    transaction.set(deliveryRef, {
      eventId: event.eventId,
      recipientId: event.recipientId,
      tokenHash,
      attempts: nextAttempt,
      status: 'sending',
      updatedAt: new Date(now()),
    }, { merge: true });
    return nextAttempt;
  });
}

async function sendToToken(db, event, token, options) {
  const { messaging, now } = options;
  const tokenHash = documentId(token);
  const deliveryRef = db.collection('notificationDeliveries').doc(
    documentId(`${event.eventId}:${tokenHash}`),
  );
  const attempt = await claimDelivery(db, deliveryRef, event, tokenHash, now);
  if (attempt === null) return { status: 'skipped' };
  try {
    const messageId = await messaging.send({ ...eventMessage(event), token });
    await deliveryRef.set({
      status: 'accepted',
      fcmMessageId: messageId ?? null,
      error: null,
      updatedAt: new Date(now()),
      acceptedAt: new Date(now()),
    }, { merge: true });
    return { status: 'accepted', attempts: attempt };
  } catch (error) {
    const code = error?.code ?? error?.errorInfo?.code ?? null;
    const message = error instanceof Error ? error.message : String(error);
    const dead = DEAD_TOKEN_CODES.has(code);
    if (dead) {
      // Token mati: buang dari profil penerima supaya tidak dikirimi lagi.
      await db.collection('users').doc(event.recipientId)
        .update({ fcmTokens: FieldValue.arrayRemove(token) })
        .catch(() => {});
    }
    await deliveryRef.set({
      status: dead ? 'invalid_token' : 'failed',
      error: message,
      errorCode: code,
      updatedAt: new Date(now()),
    }, { merge: true });
    return { status: dead ? 'invalid_token' : 'failed', attempts: attempt, error: message };
  }
}

export async function processNotificationEvent(db, eventId, options = {}) {
  const eventSnapshot = await db.collection('notificationEvents').doc(eventId).get();
  if (!eventSnapshot.exists) return { status: 'missing' };
  const event = { eventId, ...eventSnapshot.data() };
  eventMessage(event);
  if (['fine_bill_created', 'payment_pending', 'payment_success', 'payment_failed'].includes(event.type)) {
    if (typeof event.billId !== 'string' || !event.billId) {
      throw new Error(`Event ${eventId} tidak merujuk tagihan yang valid.`);
    }
    const billSnapshot = await db.collection('fineBills').doc(event.billId).get();
    if (!billSnapshot.exists || billSnapshot.data().practitionerId !== event.recipientId) {
      throw new Error(`Penerima event ${eventId} bukan pemilik tagihan.`);
    }
  }
  await ensureInboxDocument(db, eventId, event);
  const userSnapshot = await db.collection('users').doc(event.recipientId).get();
  if (!userSnapshot.exists) throw new Error(`Penerima notifikasi ${event.recipientId} tidak ditemukan.`);
  const tokens = [...new Set((userSnapshot.data().fcmTokens ?? []).filter(isFcmToken))];
  if (tokens.length === 0) {
    const deliveryRef = db.collection('notificationDeliveries').doc(documentId(`${eventId}:no-token`));
    await deliveryRef.set({
      eventId,
      recipientId: event.recipientId,
      status: 'no_token',
      attempts: 0,
      updatedAt: new Date((options.now ?? Date.now)()),
    }, { merge: true });
    return { status: 'no_token', inboxCreated: true, recipientId: event.recipientId };
  }
  // Firebase Admin harus sudah di-initializeApp oleh pemanggil (sama seperti `db`).
  const messaging = options.messaging ?? getMessaging();
  const results = await Promise.all(tokens.map((token) => sendToToken(db, event, token, {
    messaging,
    now: options.now ?? Date.now,
  })));
  return {
    status: results.some((result) => result.status === 'failed') ? 'failed' : 'processed',
    results,
  };
}

function scheduleValues(session) {
  return [
    toMillis(session.scheduledStartAt ?? session.opensAt),
    toMillis(session.scheduledEndAt ?? session.closesAt),
    String(session.timeRange ?? ''),
  ];
}

function eventIdPart(value) {
  return String(value).replace(/[^A-Za-z0-9_-]/g, '_');
}

async function writeActivityEvent(db, event) {
  await db.collection('notificationEvents').doc(event.eventId).set(event, { merge: true });
}

async function sessionRecipients(db, session) {
  if (Array.isArray(session.participantIds) && session.participantIds.length > 0) {
    return [...new Set(session.participantIds.filter(Boolean))];
  }
  if (!session.courseId || !session.classId || !session.labId) return [];
  const assignments = await db.collection('labAssignments')
    .where('role', '==', 'praktikan')
    .where('courseId', '==', session.courseId)
    .where('classId', '==', session.classId)
    .where('labId', '==', session.labId)
    .get();
  return [...new Set(assignments.docs.map((assignment) => assignment.data().uid).filter(Boolean))];
}

async function publishSessionChange(db, before, session, activityId) {
  const opened = before.status !== 'open' && session.status === 'open';
  const oldSchedule = scheduleValues(before);
  const newSchedule = scheduleValues(session);
  const scheduleChanged = oldSchedule.some((value, index) => value !== newSchedule[index]);
  const updated = !opened && before.status === 'upcoming'
    && session.status === 'upcoming' && (activityId || (!session.scheduleActivityId && scheduleChanged));
  if (!opened && !updated) return;
  const recipients = await sessionRecipients(db, session);
  const start = newSchedule[0]
    ? new Date(newSchedule[0]).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
    : 'jadwal terbaru';
  for (const recipientId of recipients) {
    const eventId = opened
      ? `session_opened_${eventIdPart(session.id)}_${eventIdPart(recipientId)}`
      : `session_updated_${eventIdPart(session.id)}_${eventIdPart(recipientId)}_${eventIdPart(activityId || toMillis(session.updatedAt) || newSchedule.join('_'))}`;
    await writeActivityEvent(db, {
      eventId,
      type: opened ? 'session_opened' : 'session_updated',
      recipientId,
      sessionId: session.id,
      transition: opened ? 'open' : `schedule_${newSchedule.join('_')}`,
      title: opened ? 'Sesi Praktikum Dibuka' : 'Jadwal Praktikum Diubah',
      body: opened
        ? session.closedAt
          ? `Sesi ${session.courseName || 'praktikum'} telah dibuka dan berakhir. Periksa riwayat presensi untuk status terbaru.`
          : `Sesi ${session.courseName || 'praktikum'} telah dibuka. Silakan lakukan presensi.`
        : `Jadwal ${session.courseName || 'praktikum'} diperbarui menjadi ${start}.`,
      createdAt: opened ? session.openedAt ?? session.updatedAt ?? new Date() : session.updatedAt ?? new Date(),
    });
  }
}

async function publishPermissionChange(db, before, request) {
  if (before.status !== 'pending' || !['approved', 'rejected'].includes(request.status)) return;
  const recipientId = request.practitionerId;
  if (typeof recipientId !== 'string' || !recipientId) return;
  const eventId = `permission_decided_${eventIdPart(request.id)}_${request.status}_${eventIdPart(request.decidedAt?.toMillis?.() ?? request.status)}`;
  await writeActivityEvent(db, {
    eventId,
    type: 'permission_decided',
    recipientId,
    sessionId: request.sessionId,
    transition: request.status,
    title: request.status === 'approved' ? 'Izin Praktikum Disetujui' : 'Izin Praktikum Ditolak',
    body: request.status === 'approved'
      ? 'Pengajuan izin praktikum kamu telah disetujui.'
      : 'Pengajuan izin praktikum kamu belum disetujui.',
    createdAt: request.decidedAt ?? new Date(),
  });
}

export async function recoverNotificationEvents(db, options = {}) {
  const now = (options.now ?? Date.now)();
  const stateRef = db.collection('notificationWorkerState').doc('recovery');
  const stateSnapshot = await stateRef.get();
  const since = stateSnapshot.exists
    ? Math.max(0, toMillis(stateSnapshot.data().lastScannedAt) - RECOVERY_OVERLAP_MS)
    : Math.max(0, now - RECOVERY_OVERLAP_MS);
  const sinceDate = new Date(since);
  const [openedSessions, updatedSessions, decisions, scheduleUpdates] = await Promise.all([
    db.collection('sessions').where('openedAt', '>=', sinceDate).get(),
    db.collection('sessions').where('updatedAt', '>=', sinceDate).get(),
    db.collection('permissionRequests').where('decidedAt', '>=', sinceDate).get(),
    db.collection('notificationActivity').where('published', '==', false).limit(50).get(),
  ]);
  const openedSessionIds = new Set(openedSessions.docs.map((snapshot) => snapshot.id));
  const sessionsById = new Map([
    ...openedSessions.docs.map((snapshot) => [snapshot.id, snapshot]),
    ...updatedSessions.docs.map((snapshot) => [snapshot.id, snapshot]),
  ]);
  const sessionJobs = [];
  const decisionJobs = [];
  for (const snapshot of sessionsById.values()) {
    const session = { id: snapshot.id, ...snapshot.data() };
    if (openedSessionIds.has(session.id) && session.openedAt && ['open', 'closed'].includes(session.status)) {
      sessionJobs.push(publishSessionChange(db, { status: 'upcoming' }, { ...session, status: 'open' }));
    } else if (
      session.status === 'upcoming'
      && session.updatedAt
      && toMillis(session.updatedAt) > toMillis(session.createdAt)
    ) {
      sessionJobs.push(publishSessionChange(db, {
        status: 'upcoming',
        scheduledStartAt: null,
        scheduledEndAt: null,
        timeRange: '',
      }, session));
    }
  }
  for (const snapshot of decisions.docs) {
    const request = { id: snapshot.id, ...snapshot.data() };
    if (['approved', 'rejected'].includes(request.status) && request.decidedAt) {
      decisionJobs.push(publishPermissionChange(db, { status: 'pending' }, request));
    }
  }
  for (const snapshot of scheduleUpdates.docs) {
    const entry = snapshot.data();
    sessionJobs.push(publishSessionChange(db, { status: 'upcoming' }, {
      ...entry.session, updatedAt: entry.createdAt,
    }, snapshot.id).then(() => db.collection('notificationActivity').doc(snapshot.id).set({ published: true }, { merge: true })));
  }
  await Promise.all([...sessionJobs, ...decisionJobs]);
  await stateRef.set({ lastScannedAt: new Date(now) }, { merge: true });
}

export function startNotificationWorker(db, options = {}) {
  const logger = options.logger ?? console;
  // Boleh disuntik untuk pengujian: objek dengan method send(message).
  const messaging = options.messaging;
  let stopped = false;
  const inFlight = new Set();
  const retryTimers = new Map();
  const retryCounts = new Map();
  const pendingEventsByRecipient = new Map();
  let recoveryInFlight = false;
  const scheduleRetry = (eventId, attempts) => {
    if (stopped || attempts >= MAX_ATTEMPTS || retryTimers.has(eventId)) return;
    const delay = Math.min(60_000, 1_000 * (2 ** (attempts - 1)));
    const timer = setTimeout(() => {
      retryTimers.delete(eventId);
      process(eventId);
    }, delay);
    retryTimers.set(eventId, timer);
  };
  const process = (eventId) => {
    if (stopped || inFlight.has(eventId)) return;
    inFlight.add(eventId);
    void processNotificationEvent(db, eventId, { messaging })
      .then((result) => {
        if (result.status === 'failed') {
          const attempts = Math.max(1, ...result.results.filter((item) => item.status === 'failed').map((item) => item.attempts ?? 1));
          logger.error(`[Notification worker] Pengiriman FCM gagal untuk event ${eventId}.`);
          scheduleRetry(eventId, attempts);
        } else if (result.status === 'no_token') {
          if (result.recipientId) {
            const recipientEvents = pendingEventsByRecipient.get(result.recipientId) ?? new Set();
            recipientEvents.add(eventId);
            pendingEventsByRecipient.set(result.recipientId, recipientEvents);
            void db.collection('users').doc(result.recipientId).get()
              .then((snapshot) => {
                if (snapshot.exists && snapshot.data().fcmTokens?.some(isFcmToken)) {
                  setTimeout(() => process(eventId), 0);
                }
              })
              .catch((error) => logger.error(
                `[Notification worker] Gagal memeriksa token baru untuk penerima ${result.recipientId}:`,
                error,
              ));
          }
        } else {
          for (const [recipientId, recipientEvents] of pendingEventsByRecipient) {
            recipientEvents.delete(eventId);
            if (recipientEvents.size === 0) pendingEventsByRecipient.delete(recipientId);
          }
        }
      })
      .catch((error) => {
        const attempts = (retryCounts.get(eventId) ?? 0) + 1;
        retryCounts.set(eventId, attempts);
        logger.error(`[Notification worker] Event ${eventId} gagal diproses (percobaan ${attempts}):`, error);
        scheduleRetry(eventId, attempts);
      })
      .finally(() => inFlight.delete(eventId));
  };
  const listen = (collectionName, onChange) => {
    let initialized = false;
    const previous = new Map();
    return db.collection(collectionName).onSnapshot((snapshot) => {
      if (!initialized) {
        snapshot.docs.forEach((item) => previous.set(item.id, item.data()));
        initialized = true;
        if (collectionName === 'notificationEvents') snapshot.docs.forEach((item) => process(item.id));
        return;
      }
      for (const change of snapshot.docChanges()) {
        const current = change.doc.data();
        const before = previous.get(change.doc.id);
        if (change.type === 'removed') {
          previous.delete(change.doc.id);
          continue;
        }
        previous.set(change.doc.id, current);
        if (collectionName === 'notificationEvents') process(change.doc.id);
        if (before) {
          void onChange(change.doc.id, before, { id: change.doc.id, ...current })
            .catch((error) => logger.error(`[Notification worker] Gagal membentuk event dari ${collectionName}/${change.doc.id}:`, error));
        }
      }
    }, (error) => logger.error(`[Notification worker] Listener ${collectionName} gagal:`, error));
  };
  const recover = () => {
    if (stopped || recoveryInFlight) return;
    recoveryInFlight = true;
    void recoverNotificationEvents(db)
      .catch((error) => {
        logger.error('[Notification worker] Gagal memulihkan event setelah restart:', error);
      })
      .finally(() => {
        recoveryInFlight = false;
      });
  };
  const unsubscribers = [
    listen('notificationEvents', async () => {}),
    listen('sessions', (id, before, session) => publishSessionChange(db, before, { id, ...session })),
    listen('permissionRequests', (id, before, request) => publishPermissionChange(db, before, { id, ...request })),
    listen('users', async (id, before, user) => {
      const oldTokens = Array.isArray(before.fcmTokens) ? before.fcmTokens : [];
      const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens.filter(isFcmToken) : [];
      if (!tokens.some((token) => !oldTokens.includes(token))) return;
      for (const eventId of pendingEventsByRecipient.get(id) ?? []) process(eventId);
    }),
  ];
  recover();
  const recoveryInterval = setInterval(recover, RECOVERY_INTERVAL_MS);
  return () => {
    stopped = true;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    clearInterval(recoveryInterval);
    retryTimers.forEach(clearTimeout);
    retryTimers.clear();
  };
}
