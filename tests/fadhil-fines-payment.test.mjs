import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';

import {
  buildFineBillRecord,
  buildNotificationEvent,
  evaluateTimeliness,
  resolveGraceMinutes,
  resolveScheduledStartMs,
} from '../backend/src/timeliness.mjs';
import {
  canCreateNewAttempt,
  canResumeAttempt,
  createSnapTransaction,
  mapMidtransStatus,
  matchesGrossAmount,
  verifyMidtransSignature,
} from '../backend/src/midtrans.mjs';
import { processAttendanceRecord } from '../backend/src/attendance-processor.mjs';
import {
  createOrResumeCheckout,
  handleMidtransWebhook,
  syncBillPaymentStatus,
} from '../backend/src/payment-processor.mjs';

function createFakeFirestore(initial = {}) {
  const store = new Map();
  for (const [col, docs] of Object.entries(initial)) {
    const colMap = new Map();
    for (const [id, data] of Object.entries(docs)) {
      colMap.set(id, structuredClone(data));
    }
    store.set(col, colMap);
  }

  function ensureCol(col) {
    if (!store.has(col)) store.set(col, new Map());
    return store.get(col);
  }

  function makeRef(col, id) {
    return {
      col,
      id,
      async get() {
        const val = ensureCol(col).get(id);
        return { exists: val !== undefined, data: () => (val === undefined ? undefined : structuredClone(val)) };
      },
      async set(data, opts) {
        const colMap = ensureCol(col);
        const next = opts?.merge && colMap.has(id) ? { ...colMap.get(id), ...structuredClone(data) } : structuredClone(data);
        colMap.set(id, next);
      },
      async update(data) {
        const colMap = ensureCol(col);
        const cur = colMap.get(id);
        if (!cur) throw new Error(`Doc not found: ${col}/${id}`);
        colMap.set(id, { ...cur, ...structuredClone(data) });
      },
    };
  }

  return {
    collection(col) {
      return { doc: (id) => makeRef(col, id) };
    },
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        update: (ref, data) => ref.update(data),
      };
      return fn(tx);
    },
    dump: (col, id) => ensureCol(col).get(id),
    count: (col) => ensureCol(col).size,
  };
}

function signMidtrans({ orderId, statusCode, grossAmount, serverKey }) {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
}

test('SRS-57: batas keterlambatan on_time sebelum/tepat batas dan late 1ms sesudahnya', () => {
  const startMs = Date.parse('2026-11-30T08:00:00+07:00');
  const graceMinutes = 10;
  const exactDeadline = startMs + 10 * 60_000; // 08:10:00

  assert.equal(evaluateTimeliness(startMs - 60_000, startMs, graceMinutes).timeliness, 'on_time');
  assert.equal(evaluateTimeliness(exactDeadline, startMs, graceMinutes).timeliness, 'on_time');
  assert.equal(evaluateTimeliness(exactDeadline + 1, startMs, graceMinutes).timeliness, 'late');
  assert.equal(evaluateTimeliness(exactDeadline + 1000, startMs, graceMinutes).timeliness, 'late');
  assert.equal(resolveGraceMinutes({ graceMinutes: undefined }, { graceMinutes: 5 }), 5);
  assert.equal(resolveScheduledStartMs({ scheduledStartAt: startMs }), startMs);
  assert.equal(resolveScheduledStartMs({ dateLabel: 'Senin, 30 November 2026', timeRange: '08.00–10.00 WIB' }), startMs);
});

test('SRS-58 & SRS-59: presensi late membuat tepat 1 tagihan + event, on_time dan izin disetujui tidak buat tagihan', async () => {
  const startMs = Date.parse('2026-11-30T08:00:00+07:00');
  const db = createFakeFirestore({
    sessions: {
      's-1': {
        courseId: 'ppk',
        labId: 'lab-1',
        scheduledStartAt: startMs,
        graceMinutes: 10,
        courseName: 'PPK',
        className: 'Kelas B',
      },
    },
    attendance: {
      's-1_u-late': {
        sessionId: 's-1',
        practitionerId: 'u-late',
        labId: 'lab-1',
        checkedInAt: startMs + 11 * 60_000,
      },
      's-1_u-ontime': {
        sessionId: 's-1',
        practitionerId: 'u-ontime',
        labId: 'lab-1',
        checkedInAt: startMs + 10 * 60_000,
      },
      's-1_u-excused': {
        sessionId: 's-1',
        practitionerId: 'u-excused',
        labId: 'lab-1',
        checkedInAt: startMs + 20 * 60_000,
      },
    },
    permissionRequests: {
      's-1_u-excused': { status: 'approved' },
    },
  });

  const lateRes1 = await processAttendanceRecord(db, 's-1_u-late', { fineAmountIdr: 15_000 });
  const lateRes2 = await processAttendanceRecord(db, 's-1_u-late', { fineAmountIdr: 15_000 });
  assert.equal(lateRes1.timeliness, 'late');
  assert.equal(lateRes1.fineCreated, true);
  assert.equal(lateRes2.fineCreated, false);
  assert.equal(db.dump('fineBills', 's-1_u-late').amountIdr, 15_000);
  assert.equal(db.dump('notificationEvents', 'fine_created_s-1_u-late').type, 'fine_bill_created');

  const onTimeRes = await processAttendanceRecord(db, 's-1_u-ontime');
  assert.equal(onTimeRes.timeliness, 'on_time');
  assert.equal(onTimeRes.fineCreated, false);
  assert.equal(db.dump('fineBills', 's-1_u-ontime'), undefined);

  const excusedRes = await processAttendanceRecord(db, 's-1_u-excused');
  assert.equal(excusedRes.fineCreated, false);
  assert.equal(excusedRes.reason, 'excused_permission');
  assert.equal(db.dump('fineBills', 's-1_u-excused'), undefined);
  assert.equal(db.count('fineBills'), 1);
});

test('SRS-66 & SRS-67: verifikasi signature SHA-512 Midtrans dan mapping status', () => {
  const serverKey = 'SB-Mid-server-test-key';
  const sig = signMidtrans({ orderId: 'ORD-1', statusCode: '200', grossAmount: '10000.00', serverKey });

  assert.equal(
    verifyMidtransSignature({ orderId: 'ORD-1', statusCode: '200', grossAmount: '10000.00', serverKey, signatureKey: sig }),
    true
  );
  assert.equal(
    verifyMidtransSignature({ orderId: 'ORD-1', statusCode: '200', grossAmount: '5000.00', serverKey, signatureKey: sig }),
    false
  );
  assert.equal(mapMidtransStatus('settlement', 'accept'), 'success');
  assert.equal(mapMidtransStatus('capture', 'challenge'), 'pending');
  assert.equal(mapMidtransStatus('pending'), 'pending');
  assert.equal(mapMidtransStatus('expire'), 'failed');
  assert.equal(matchesGrossAmount('10000.00', 10000), true);
  assert.equal(matchesGrossAmount('9000.00', 10000), false);
});

test('SRS-64, SRS-68, SRS-69: resume pending, webhook lunas, anti-downgrade, dan attendance tetap late', async () => {
  const serverKey = 'SB-Mid-server-test-key';
  const db = createFakeFirestore({
    attendance: {
      's-1_u-1': {
        sessionId: 's-1',
        practitionerId: 'u-1',
        checkedInAt: 1_800_000_000_000,
        timeliness: 'late',
      },
    },
    fineBills: {
      's-1_u-1': buildFineBillRecord({
        attendanceId: 's-1_u-1',
        attendance: { sessionId: 's-1', practitionerId: 'u-1', labId: 'lab-1' },
        session: { courseId: 'ppk', courseName: 'PPK', className: 'B' },
        amountIdr: 10_000,
        createdAt: 1_800_000_000_000,
      }),
    },
  });

  let snapCallCount = 0;
  const mockFetch = async () => {
    snapCallCount += 1;
    return {
      ok: true,
      status: 201,
      json: async () => ({
        token: `tok-${snapCallCount}`,
        redirect_url: `https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-${snapCallCount}`,
      }),
    };
  };

  // Checkout pertama membuat attempt pending
  const first = await createOrResumeCheckout({
    db,
    uid: 'u-1',
    billId: 's-1_u-1',
    midtransConfig: { serverKey, isProduction: false },
    fetchImpl: mockFetch,
  });
  assert.equal(first.resumed, false);
  assert.equal(snapCallCount, 1);

  // Checkout kedua saat masih pending harus me-resume attempt yang sama (tidak membuat 2 checkout aktif)
  const second = await createOrResumeCheckout({
    db,
    uid: 'u-1',
    billId: 's-1_u-1',
    midtransConfig: { serverKey, isProduction: false },
    fetchImpl: mockFetch,
  });
  assert.equal(second.resumed, true);
  assert.equal(second.orderId, first.orderId);
  assert.equal(snapCallCount, 1);

  // UID lain ditolak
  await assert.rejects(
    () => createOrResumeCheckout({ db, uid: 'u-other', billId: 's-1_u-1', midtransConfig: { serverKey, isProduction: false }, fetchImpl: mockFetch }),
    /tidak berhak/
  );

  const pendingPayload = {
    order_id: first.orderId,
    status_code: '200',
    gross_amount: '10000.00',
    transaction_status: 'pending',
    signature_key: signMidtrans({ orderId: first.orderId, statusCode: '200', grossAmount: '10000.00', serverKey }),
  };
  await handleMidtransWebhook({ db, payload: pendingPayload, serverKey });
  const pendingEventId = `payment_${first.orderId}_pending`;
  const pendingEvent = db.dump('notificationEvents', pendingEventId);
  assert.equal(pendingEvent.recipientId, 'u-1');
  assert.match(pendingEvent.body, /Lanjutkan pembayaran/);
  const eventCountAfterPending = db.count('notificationEvents');
  await handleMidtransWebhook({ db, payload: pendingPayload, serverKey });
  assert.equal(db.count('notificationEvents'), eventCountAfterPending);

  // Webhook settlement menandai paid + success dan mempertahankan attendance tetap late
  const settlePayload = {
    order_id: first.orderId,
    status_code: '200',
    gross_amount: '10000.00',
    transaction_status: 'settlement',
    fraud_status: 'accept',
    payment_type: 'qris',
    transaction_id: 'tx-123',
    signature_key: signMidtrans({ orderId: first.orderId, statusCode: '200', grossAmount: '10000.00', serverKey }),
  };
  const webhookOk = await handleMidtransWebhook({ db, payload: settlePayload, serverKey });
  assert.equal(webhookOk.billStatus, 'paid');
  assert.equal(db.dump('fineBills', 's-1_u-1').status, 'paid');
  assert.equal(db.dump('attendance', 's-1_u-1').timeliness, 'late');
  assert.equal(db.dump('notificationEvents', `payment_${first.orderId}_success`).type, 'payment_success');

  // Webhook expire yang datang terlambat TIDAK boleh menurunkan tagihan paid
  const lateExpirePayload = {
    order_id: first.orderId,
    status_code: '200',
    gross_amount: '10000.00',
    transaction_status: 'expire',
    signature_key: signMidtrans({ orderId: first.orderId, statusCode: '200', grossAmount: '10000.00', serverKey }),
  };
  const downgradeRes = await handleMidtransWebhook({ db, payload: lateExpirePayload, serverKey });
  assert.equal(downgradeRes.ignoredDowngrade, true);
  assert.equal(db.dump('fineBills', 's-1_u-1').status, 'paid');
});

test('SRS-69 & SRS-73: helper retry, resume, dan timeout Snap', async () => {
  assert.equal(canResumeAttempt({ status: 'unpaid' }, { status: 'pending', redirectUrl: 'https://x' }), true);
  assert.equal(canResumeAttempt({ status: 'paid' }, { status: 'pending', redirectUrl: 'https://x' }), false);
  assert.equal(canCreateNewAttempt({ status: 'unpaid', activeOrderId: 'o1' }, { status: 'failed' }), true);
  assert.equal(canCreateNewAttempt({ status: 'unpaid', activeOrderId: 'o1' }, { status: 'pending' }), false);

  const event = buildNotificationEvent({
    eventId: 'e1',
    type: 'payment_success',
    recipientId: 'u1',
    billId: 'b1',
    transition: 'success',
    title: 'Lunas',
    body: 'OK',
    createdAt: 1,
  });
  assert.equal(event.eventId, 'e1');

  await assert.rejects(
    () => createSnapTransaction({
      serverKey: 'SB-test',
      orderId: 'o1',
      grossAmount: 10_000,
      timeoutMs: 20,
      fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
    }),
    /melebihi batas waktu/
  );
});

test('SRS-65 & SRS-67: syncBillPaymentStatus menyinkronkan settlement dari Midtrans API ke paid', async () => {
  const serverKey = 'SB-Mid-server-test-key';
  const db = createFakeFirestore({
    fineBills: {
      's-2_u-1': {
        ...buildFineBillRecord({
          attendanceId: 's-2_u-1',
          attendance: { sessionId: 's-2', practitionerId: 'u-1', labId: 'lab-1' },
          session: { courseId: 'ppk', courseName: 'PPK', className: 'B' },
          amountIdr: 10_000,
          createdAt: 1_800_000_000_000,
        }),
        activeOrderId: 'ORD-SYNC-1',
        latestPaymentStatus: 'pending',
      },
    },
    paymentAttempts: {
      'ORD-SYNC-1': {
        orderId: 'ORD-SYNC-1',
        billId: 's-2_u-1',
        practitionerId: 'u-1',
        amountIdr: 10_000,
        status: 'pending',
      },
    },
  });

  const syncRes = await syncBillPaymentStatus({
    db,
    uid: 'u-1',
    billId: 's-2_u-1',
    midtransConfig: { serverKey, isProduction: false },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status_code: '200',
        order_id: 'ORD-SYNC-1',
        gross_amount: '10000.00',
        transaction_status: 'settlement',
        fraud_status: 'accept',
        payment_type: 'bank_transfer',
        transaction_id: 'tx-sync-1',
      }),
    }),
  });

  assert.equal(syncRes.status, 'paid');
  assert.equal(syncRes.latestPaymentStatus, 'success');
  assert.equal(db.dump('fineBills', 's-2_u-1').status, 'paid');
  assert.equal(db.dump('notificationEvents', 'payment_ORD-SYNC-1_success').type, 'payment_success');
});
