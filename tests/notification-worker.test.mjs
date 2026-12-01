import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processNotificationEvent } from '../backend/src/notification-worker.mjs';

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
    users: { user_a: { expoPushTokens: tokens } },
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
  const token = 'ExpoPushToken[test_device_token_12345]';
  const db = notificationDb([token]);
  const requests = [];
  const fetchImpl = async (_url, request) => {
    requests.push(JSON.parse(request.body));
    return { ok: true, status: 200, json: async () => ({ data: { status: 'ok', id: 'ticket_a' } }) };
  };

  const first = await processNotificationEvent(db, 'event_a', { fetchImpl });
  const second = await processNotificationEvent(db, 'event_a', { fetchImpl });

  assert.equal(first.status, 'processed');
  assert.equal(second.results[0].status, 'skipped');
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].data, {
    type: 'payment_success',
    recipientId: 'user_a',
    billId: 'bill_a',
  });
  assert.equal([...db.documents('notificationDeliveries').values()][0].status, 'accepted');
});

test('hasil gagal dicatat dan percobaan ulang menambah jumlah attempts', async () => {
  const token = 'ExpoPushToken[test_device_token_12345]';
  const db = notificationDb([token]);
  const fetchImpl = async () => ({
    ok: false,
    status: 429,
    json: async () => ({ data: { status: 'error', message: 'rate limited' } }),
  });

  const first = await processNotificationEvent(db, 'event_a', { fetchImpl });
  const second = await processNotificationEvent(db, 'event_a', { fetchImpl });
  const delivery = [...db.documents('notificationDeliveries').values()][0];

  assert.equal(first.status, 'failed');
  assert.equal(second.status, 'failed');
  assert.equal(delivery.status, 'failed');
  assert.equal(delivery.error, 'rate limited');
  assert.equal(delivery.attempts, 2);
});

test('event tagihan hanya dikirim kepada pemilik tagihan', async () => {
  const token = 'ExpoPushToken[test_device_token_12345]';
  const db = notificationDb([token]);
  const event = db.documents('notificationEvents').get('event_a');
  event.type = 'fine_bill_created';
  event.recipientId = 'user_b';
  let sends = 0;

  await assert.rejects(
    processNotificationEvent(db, 'event_a', {
      fetchImpl: async () => {
        sends += 1;
        return { ok: true, status: 200, json: async () => ({ data: { status: 'ok' } }) };
      },
    }),
    /bukan pemilik tagihan/,
  );
  assert.equal(sends, 0);
  assert.equal(db.documents('notifications').has('event_a'), false);
});
