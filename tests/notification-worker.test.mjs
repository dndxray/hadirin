import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processNotificationEvent, recoverNotificationEvents } from '../backend/src/notification-worker.mjs';

function fakeFirestore(seed) {
  const collections = new Map(
    Object.entries(seed).map(([name, documents]) => [name, new Map(Object.entries(documents))]),
  );
  const dataFor = (name) => {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  };
  const reference = (name, id) => ({
    id,
    collectionName: name,
    get: async () => {
      const value = dataFor(name).get(id);
      return { exists: value !== undefined, data: () => value && structuredClone(value) };
    },
    set: async (value, options = {}) => {
      const previous = dataFor(name).get(id) ?? {};
      dataFor(name).set(id, options.merge ? { ...previous, ...structuredClone(value) } : structuredClone(value));
    },
  });
  return {
    collection: (name) => ({
      doc: (id) => reference(name, id),
      where: (field, operator, value) => ({
        get: async () => ({
          docs: [...dataFor(name).entries()]
            .filter(([, document]) => {
              if (operator === '==') return document[field] === value;
              if (operator === '>=') return new Date(document[field]).getTime() >= value.getTime();
              return false;
            })
            .map(([id, document]) => ({ id, data: () => structuredClone(document) })),
        }),
      }),
    }),
    runTransaction: async (callback) => callback({
      get: (ref) => ref.get(),
      create: async (ref, value) => {
        const snapshot = await ref.get();
        if (snapshot.exists) throw new Error('already exists');
        await ref.set(value);
      },
      set: (ref, value, options) => ref.set(value, options),
    }),
    documents: (name) => dataFor(name),
  };
}

function notificationDb(tokens = []) {
  return fakeFirestore({
    notificationEvents: {
      event_a: {
        type: 'payment_success',
        recipientId: 'user_a',
        billId: 'bill_a',
        title: 'Pembayaran berhasil',
        body: 'Tagihan lunas.',
        createdAt: new Date(1_700_000_000_000),
      },
    },
    users: { user_a: { fcmTokens: tokens } },
    fineBills: { bill_a: { practitionerId: 'user_a' } },
  });
}

test('event membentuk inbox idempoten meskipun penerima belum punya token push', async () => {
  const db = notificationDb();
  const first = await processNotificationEvent(db, 'event_a', { now: () => 1_700_000_000_000 });
  assert.equal(first.status, 'no_token');

  const inbox = db.documents('notifications').get('event_a');
  assert.equal(inbox.toUserId, 'user_a');
  assert.equal(inbox.billId, 'bill_a');
  assert.equal(inbox.read, false);
  inbox.read = true;

  await processNotificationEvent(db, 'event_a', { now: () => 1_700_000_000_000 });
  assert.equal(db.documents('notifications').get('event_a').read, true);
});

test('push diterima satu kali dan payload menyertakan deep-link payment yang tervalidasi', async () => {
  const token = 'f'.repeat(120);
  const db = notificationDb([token]);
  const requests = [];
  const messaging = { send: async (message) => { requests.push(message); return 'fcm-message-a'; } };

  const first = await processNotificationEvent(db, 'event_a', { messaging });
  const second = await processNotificationEvent(db, 'event_a', { messaging });

  assert.equal(first.status, 'processed');
  assert.equal(second.results[0].status, 'skipped');
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].data, {
    type: 'payment_success',
    recipientId: 'user_a',
    billId: 'bill_a',
  });
  assert.equal(requests[0].token, token);
  assert.equal([...db.documents('notificationDeliveries').values()][0].status, 'accepted');
});

test('hasil gagal dicatat dan percobaan ulang menambah jumlah attempts', async () => {
  const token = 'g'.repeat(120);
  const db = notificationDb([token]);
  const messaging = { send: async () => { throw Object.assign(new Error('unavailable'), { code: 'messaging/server-unavailable' }); } };

  const first = await processNotificationEvent(db, 'event_a', { messaging });
  const second = await processNotificationEvent(db, 'event_a', { messaging });
  const delivery = [...db.documents('notificationDeliveries').values()][0];

  assert.equal(first.status, 'failed');
  assert.equal(second.status, 'failed');
  assert.equal(delivery.status, 'failed');
  assert.equal(delivery.error, 'unavailable');
  assert.equal(delivery.attempts, 2);
});

test('event tagihan hanya dikirim kepada pemilik tagihan', async () => {
  const token = 'h'.repeat(120);
  const db = notificationDb([token]);
  const event = db.documents('notificationEvents').get('event_a');
  event.type = 'fine_bill_created';
  event.recipientId = 'user_b';
  let sends = 0;

  await assert.rejects(
    processNotificationEvent(db, 'event_a', {
      messaging: { send: async () => {
        sends += 1;
        return 'fcm-message-a';
      } },
    }),
    /bukan pemilik tagihan/,
  );
  assert.equal(sends, 0);
  assert.equal(db.documents('notifications').has('event_a'), false);
});

test('restart memulihkan event sesi dan keputusan izin secara idempoten', async () => {
  const date = value => new Date(value);
  const db = fakeFirestore({
    sessions: {
      opened: {
        status: 'open', openedAt: date(1_700_000_100_000), updatedAt: date(1_700_000_100_000),
        createdAt: date(1_700_000_000_000), participantIds: ['user_open'],
        scheduledStartAt: date(1_700_000_100_000), scheduledEndAt: date(1_700_000_200_000),
      },
      closed_after_open: {
        status: 'closed', openedAt: date(1_700_000_110_000), closedAt: date(1_700_000_210_000),
        createdAt: date(1_700_000_000_000), participantIds: ['user_closed'],
        scheduledStartAt: date(1_700_000_100_000), scheduledEndAt: date(1_700_000_200_000),
      },
      rescheduled: {
        status: 'upcoming', updatedAt: date(1_700_000_300_000), createdAt: date(1_700_000_000_000),
        participantIds: ['user_rescheduled'], scheduledStartAt: date(1_700_000_400_000),
        scheduledEndAt: date(1_700_000_500_000), timeRange: '10:00–12:00 WIB',
      },
    },
    permissionRequests: {
      approved: {
        status: 'approved', decidedAt: date(1_700_000_600_000), practitionerId: 'user_permission',
        sessionId: 'opened',
      },
    },
    notificationWorkerState: {
      recovery: { lastScannedAt: date(1_700_000_000_000) },
    },
  });

  const options = { now: () => 1_700_000_000_000 };
  await recoverNotificationEvents(db, options);
  const first = new Map(db.documents('notificationEvents'));
  await recoverNotificationEvents(db, options);
  const second = db.documents('notificationEvents');

  assert.equal(first.size, 4);
  assert.equal(second.size, 4);
  const recovered = [...second.values()];
  assert.deepEqual(recovered.map(event => event.type).sort(), [
    'permission_decided', 'session_opened', 'session_opened', 'session_updated',
  ]);
  assert.match(recovered.find(event => event.recipientId === 'user_closed').body, /telah dibuka dan berakhir/);
});

test('checkpoint pertama tidak memutar ulang sesi lama', async () => {
  const db = fakeFirestore({
    sessions: {
      old: {
        status: 'closed', openedAt: new Date(1_600_000_000_000), closedAt: new Date(1_600_000_100_000),
        createdAt: new Date(1_599_999_000_000), participantIds: ['old_user'],
      },
    },
    permissionRequests: {},
  });

  await recoverNotificationEvents(db, { now: () => 1_700_000_000_000 });

  assert.equal(db.documents('notificationEvents').size, 0);
  assert.equal(db.documents('notificationWorkerState').get('recovery').lastScannedAt.getTime(), 1_700_000_000_000);
});
