import {
  canCreateNewAttempt,
  canResumeAttempt,
  createSnapTransaction,
  fetchMidtransTransactionStatus,
  generateOrderId,
  mapMidtransStatus,
  matchesGrossAmount,
  verifyMidtransSignature,
} from './midtrans.mjs';
import { buildNotificationEvent } from './timeliness.mjs';

const defaultClock = {
  serverTimestamp: () => new Date(),
};

/**
 * SRS-64, SRS-69, SRS-73:
 * Membuat transaksi Midtrans Snap Sandbox baru atau melanjutkan attempt pending yang aktif.
 */
export async function createOrResumeCheckout({
  db,
  uid,
  billId,
  customerEmail,
  customerName,
  midtransConfig,
  fetchImpl,
  clock = defaultClock,
}) {
  if (!uid) {
    const err = new Error('Autentikasi pengguna diperlukan.');
    err.statusCode = 401;
    throw err;
  }
  if (!billId || typeof billId !== 'string') {
    const err = new Error('ID tagihan tidak valid.');
    err.statusCode = 400;
    throw err;
  }

  const billRef = db.collection('fineBills').doc(billId);

  // Tahap 1: Transaksi atomik untuk cek hak akses, cek apakah bisa resume, atau lock orderId baru
  const prep = await db.runTransaction(async (transaction) => {
    const billSnap = await transaction.get(billRef);
    if (!billSnap.exists) {
      const err = new Error('Tagihan denda tidak ditemukan.');
      err.statusCode = 404;
      throw err;
    }

    const bill = billSnap.data();
    if (bill.practitionerId !== uid) {
      const err = new Error('Kamu tidak berhak membayar tagihan milik pengguna lain.');
      err.statusCode = 403;
      throw err;
    }
    if (bill.status === 'paid') {
      const err = new Error('Tagihan ini sudah lunas.');
      err.statusCode = 409;
      throw err;
    }

    let activeAttempt = null;
    if (bill.activeOrderId) {
      const attemptSnap = await transaction.get(db.collection('paymentAttempts').doc(bill.activeOrderId));
      if (attemptSnap.exists) {
        activeAttempt = attemptSnap.data();
      }
    }

    if (canResumeAttempt(bill, activeAttempt)) {
      return {
        mode: 'resume',
        orderId: bill.activeOrderId,
        redirectUrl: activeAttempt.redirectUrl,
        snapToken: activeAttempt.snapToken || '',
        amountIdr: bill.amountIdr,
      };
    }

    if (!canCreateNewAttempt(bill, activeAttempt)) {
      const err = new Error('Checkout sedang diproses. Muat ulang status beberapa saat lagi.');
      err.statusCode = 409;
      throw err;
    }

    const newOrderId = generateOrderId(billId);
    const attemptRef = db.collection('paymentAttempts').doc(newOrderId);

    transaction.set(attemptRef, {
      orderId: newOrderId,
      billId,
      sessionId: bill.sessionId || '',
      practitionerId: uid,
      amountIdr: bill.amountIdr,
      session: bill.session || null,
      status: 'initiating',
      gatewayStatus: 'initiating',
      redirectUrl: null,
      snapToken: null,
      createdAt: clock.serverTimestamp(),
      updatedAt: clock.serverTimestamp(),
    });

    transaction.update(billRef, {
      activeOrderId: newOrderId,
      latestPaymentStatus: 'pending',
    });

    return {
      mode: 'create',
      orderId: newOrderId,
      amountIdr: bill.amountIdr,
      session: bill.session || {},
    };
  });

  if (prep.mode === 'resume') {
    return {
      orderId: prep.orderId,
      redirectUrl: prep.redirectUrl,
      snapToken: prep.snapToken,
      amountIdr: prep.amountIdr,
      resumed: true,
    };
  }

  // Tahap 2: Panggil Midtrans Snap API di luar transaksi Firestore
  const attemptRef = db.collection('paymentAttempts').doc(prep.orderId);
  try {
    const snap = await createSnapTransaction({
      serverKey: midtransConfig.serverKey,
      isProduction: midtransConfig.isProduction,
      orderId: prep.orderId,
      grossAmount: prep.amountIdr,
      itemDetails: [
        {
          id: billId.slice(0, 50),
          price: prep.amountIdr,
          quantity: 1,
          name: `Denda ${prep.session?.courseName || 'Praktikum'}`.slice(0, 50),
        },
      ],
      customerDetails: {
        ...(customerName ? { first_name: customerName } : {}),
        ...(customerEmail ? { email: customerEmail } : {}),
      },
      callbacks: {
        finish: `hadirin://tagihan/${encodeURIComponent(billId)}`,
      },
      fetchImpl,
    });

    await attemptRef.update({
      status: 'pending',
      gatewayStatus: 'pending',
      redirectUrl: snap.redirectUrl,
      snapToken: snap.token,
      updatedAt: clock.serverTimestamp(),
    });

    return {
      orderId: prep.orderId,
      redirectUrl: snap.redirectUrl,
      snapToken: snap.token,
      amountIdr: prep.amountIdr,
      resumed: false,
    };
  } catch (error) {
    // Jika Midtrans gagal sebelum checkout dibuat, bersihkan lock agar praktikan bisa mencoba lagi
    await db.runTransaction(async (transaction) => {
      const billSnap = await transaction.get(billRef);
      transaction.update(attemptRef, {
        status: 'failed',
        gatewayStatus: 'gateway_error',
        errorMessage: error.message || 'Gagal menghubungi gateway pembayaran.',
        updatedAt: clock.serverTimestamp(),
      });
      if (billSnap.exists && billSnap.data()?.activeOrderId === prep.orderId && billSnap.data()?.status !== 'paid') {
        transaction.update(billRef, {
          activeOrderId: null,
          latestPaymentStatus: 'failed',
        });
      }
    });
    throw error;
  }
}

/**
 * Helper internal: menerapkan pembaruan status terverifikasi Midtrans ke paymentAttempts, fineBills, dan notificationEvents.
 */
async function applyMidtransStatusUpdate({ db, orderId, payload, clock }) {
  const mappedStatus = mapMidtransStatus(payload?.transaction_status, payload?.fraud_status);

  return db.runTransaction(async (transaction) => {
    const attemptRef = db.collection('paymentAttempts').doc(orderId);
    const attemptSnap = await transaction.get(attemptRef);
    if (!attemptSnap.exists) {
      const err = new Error('Order pembayaran tidak ditemukan.');
      err.statusCode = 404;
      throw err;
    }

    const attempt = attemptSnap.data();
    const billRef = db.collection('fineBills').doc(attempt.billId);
    const billSnap = await transaction.get(billRef);
    if (!billSnap.exists) {
      const err = new Error('Tagihan terkait order tidak ditemukan.');
      err.statusCode = 404;
      throw err;
    }

    const bill = billSnap.data();
    if (payload?.gross_amount !== undefined && !matchesGrossAmount(payload.gross_amount, bill.amountIdr)) {
      const err = new Error('Nominal transaksi tidak cocok dengan tagihan tercatat.');
      err.statusCode = 400;
      throw err;
    }

    // SRS-69: Notifikasi gagal yang terlambat tidak boleh menurunkan status tagihan yang sudah lunas
    if (bill.status === 'paid' && mappedStatus !== 'success') {
      transaction.update(attemptRef, {
        status: attempt.status === 'success' ? 'success' : mappedStatus,
        gatewayStatus: String(payload.transaction_status || ''),
        paymentType: String(payload.payment_type || ''),
        updatedAt: clock.serverTimestamp(),
      });
      return {
        orderId,
        billId: attempt.billId,
        billStatus: 'paid',
        paymentStatus: mappedStatus,
        ignoredDowngrade: true,
      };
    }

    // Idempoten: jika attempt sudah di status yang sama dan tagihan sudah sinkron, tidak perlu memicu event ulang
    const alreadySameState = attempt.status === mappedStatus &&
      (mappedStatus !== 'success' || bill.status === 'paid');

    transaction.update(attemptRef, {
      status: mappedStatus,
      gatewayStatus: String(payload.transaction_status || ''),
      fraudStatus: String(payload.fraud_status || ''),
      paymentType: String(payload.payment_type || ''),
      transactionId: String(payload.transaction_id || ''),
      updatedAt: clock.serverTimestamp(),
      ...(mappedStatus === 'success' ? { verifiedAt: clock.serverTimestamp() } : {}),
    });

    if (mappedStatus === 'success') {
      transaction.update(billRef, {
        status: 'paid',
        latestPaymentStatus: 'success',
        paidAt: bill.paidAt || clock.serverTimestamp(),
        paidOrderId: orderId,
        activeOrderId: null,
      });
    } else if (mappedStatus === 'failed') {
      if (bill.status !== 'paid') {
        transaction.update(billRef, {
          latestPaymentStatus: 'failed',
          ...(bill.activeOrderId === orderId ? { activeOrderId: null } : {}),
        });
      }
    } else if (bill.status !== 'paid') {
      transaction.update(billRef, {
        latestPaymentStatus: 'pending',
      });
    }

    if (!alreadySameState) {
      const eventId = `payment_${orderId}_${mappedStatus}`;
      const eventRef = db.collection('notificationEvents').doc(eventId);
      const courseLabel = bill.session?.courseName || 'Praktikum';
      const copy = mappedStatus === 'success'
        ? {
            title: 'Pembayaran Denda Berhasil',
            body: `Tagihan denda ${courseLabel} sebesar Rp ${Number(bill.amountIdr).toLocaleString('id-ID')} telah lunas.`,
          }
        : mappedStatus === 'failed'
        ? {
            title: 'Pembayaran Denda Gagal',
            body: `Pembayaran denda ${courseLabel} gagal atau kedaluwarsa. Kamu dapat mencoba bayar ulang.`,
          }
        : {
            title: 'Menunggu Pembayaran Denda',
            body: `Instruksi pembayaran denda ${courseLabel} menunggu penyelesaian.`,
          };

      transaction.set(
        eventRef,
        buildNotificationEvent({
          eventId,
          type: `payment_${mappedStatus}`,
          recipientId: bill.practitionerId,
          billId: attempt.billId,
          sessionId: bill.sessionId,
          orderId,
          transition: mappedStatus,
          title: copy.title,
          body: copy.body,
          createdAt: clock.serverTimestamp(),
        }),
        { merge: true }
      );
    }

    return {
      orderId,
      billId: attempt.billId,
      billStatus: mappedStatus === 'success' ? 'paid' : bill.status,
      paymentStatus: mappedStatus,
      ignoredDowngrade: false,
    };
  });
}

/**
 * SRS-66, SRS-67, SRS-68, SRS-69:
 * Memverifikasi dan memproses webhook notifikasi dari Midtrans secara atomik dan idempoten.
 */
export async function handleMidtransWebhook({ db, payload, serverKey, clock = defaultClock }) {
  const orderId = payload?.order_id;
  const statusCode = payload?.status_code;
  const grossAmount = payload?.gross_amount;
  const signatureKey = payload?.signature_key;

  const isSignatureValid = verifyMidtransSignature({
    orderId,
    statusCode,
    grossAmount,
    serverKey,
    signatureKey,
  });

  if (!isSignatureValid) {
    const err = new Error('Signature webhook Midtrans tidak valid.');
    err.statusCode = 401;
    throw err;
  }

  return applyMidtransStatusUpdate({ db, orderId, payload, clock });
}

/**
 * SRS-65 & SRS-67:
 * Mengambil status tagihan milik uid dan menyinkronkan status attempt aktif langsung dari Midtrans API
 * jika tagihan masih unpaid (berguna saat webhook terlambat atau saat uji lokal tanpa tunnel).
 */
export async function syncBillPaymentStatus({
  db,
  uid,
  billId,
  midtransConfig,
  fetchImpl,
  clock = defaultClock,
}) {
  const billSnap = await db.collection('fineBills').doc(billId).get();
  if (!billSnap.exists) {
    const err = new Error('Tagihan tidak ditemukan.');
    err.statusCode = 404;
    throw err;
  }

  const bill = billSnap.data();
  if (bill.practitionerId !== uid) {
    const err = new Error('Kamu tidak berhak melihat tagihan ini.');
    err.statusCode = 403;
    throw err;
  }

  if (bill.status === 'unpaid' && bill.activeOrderId && midtransConfig?.serverKey) {
    const gatewayData = await fetchMidtransTransactionStatus({
      serverKey: midtransConfig.serverKey,
      isProduction: midtransConfig.isProduction,
      orderId: bill.activeOrderId,
      fetchImpl,
    });
    if (gatewayData?.transaction_status) {
      await applyMidtransStatusUpdate({
        db,
        orderId: bill.activeOrderId,
        payload: gatewayData,
        clock,
      });
    }
  }

  const freshBillSnap = await db.collection('fineBills').doc(billId).get();
  const freshBill = freshBillSnap.exists ? freshBillSnap.data() : bill;
  const lookupOrderId = freshBill.paidOrderId || freshBill.activeOrderId;
  let activeAttempt = null;
  if (lookupOrderId) {
    const attemptSnap = await db.collection('paymentAttempts').doc(lookupOrderId).get();
    if (attemptSnap.exists) {
      activeAttempt = attemptSnap.data();
    }
  }

  return {
    billId,
    status: freshBill.status,
    latestPaymentStatus: freshBill.latestPaymentStatus ?? null,
    activeOrderId: freshBill.activeOrderId ?? null,
    paidOrderId: freshBill.paidOrderId ?? null,
    activeAttempt,
  };
}
