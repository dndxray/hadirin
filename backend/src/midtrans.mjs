/* global Buffer */
import crypto from 'node:crypto';

const SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/v1/transactions';
const PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/v1/transactions';
const SANDBOX_API_URL = 'https://api.sandbox.midtrans.com/v2';
const PRODUCTION_API_URL = 'https://api.midtrans.com/v2';
const DEFAULT_MIDTRANS_TIMEOUT_MS = 15_000;
const STALE_INITIATING_MS = 120_000;

/**
 * SRS-66: Verifikasi signature SHA-512 webhook Midtrans.
 * Rumus resmi Midtrans: SHA512(order_id + status_code + gross_amount + ServerKey)
 */
export function verifyMidtransSignature({ orderId, statusCode, grossAmount, serverKey, signatureKey }) {
  if (
    typeof orderId !== 'string' || !orderId ||
    typeof statusCode !== 'string' || !statusCode ||
    (typeof grossAmount !== 'string' && typeof grossAmount !== 'number') ||
    typeof serverKey !== 'string' || !serverKey ||
    typeof signatureKey !== 'string' || !signatureKey
  ) {
    return false;
  }

  const raw = `${orderId}${statusCode}${String(grossAmount)}${serverKey}`;
  const expected = crypto.createHash('sha512').update(raw).digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * SRS-67: Memetakan status Midtrans ke status internal ('pending' | 'success' | 'failed').
 */
export function mapMidtransStatus(transactionStatus, fraudStatus) {
  const tx = String(transactionStatus || '').toLowerCase();
  const fraud = String(fraudStatus || '').toLowerCase();

  if (tx === 'settlement') return 'success';
  if (tx === 'capture') {
    if (fraud === 'challenge') return 'pending';
    if (fraud === 'deny') return 'failed';
    return 'success';
  }
  if (tx === 'pending' || tx === 'authorize') return 'pending';
  if (tx === 'deny' || tx === 'cancel' || tx === 'expire' || tx === 'failure' || tx === 'refund' || tx === 'partial_refund') {
    return 'failed';
  }
  return 'pending';
}

/**
 * SRS-69: Mengecek apakah attempt aktif dapat dilanjutkan (masih pending & memiliki redirectUrl).
 */
export function canResumeAttempt(bill, attempt) {
  if (!bill || bill.status === 'paid') return false;
  if (!attempt) return false;
  return attempt.status === 'pending' && typeof attempt.redirectUrl === 'string' && attempt.redirectUrl.length > 0;
}

/**
 * SRS-69: Mengecek apakah diperbolehkan membuat attempt baru untuk tagihan.
 */
export function canCreateNewAttempt(bill, activeAttempt, nowMs = Date.now()) {
  if (!bill || bill.status === 'paid') return false;
  if (!bill.activeOrderId) return true;
  if (!activeAttempt) return true;
  if (activeAttempt.status === 'failed') return true;
  if (activeAttempt.status === 'initiating') {
    const updatedAtMs = typeof activeAttempt.updatedAt === 'number'
      ? activeAttempt.updatedAt
      : activeAttempt.updatedAt?.toMillis?.();
    if (updatedAtMs && nowMs - updatedAtMs > STALE_INITIATING_MS) {
      return true;
    }
  }
  return false;
}

/**
 * Memastikan nominal gross_amount dari webhook cocok dengan amountIdr tagihan.
 */
export function matchesGrossAmount(grossAmount, expectedAmountIdr) {
  const parsed = Number(grossAmount);
  return Number.isFinite(parsed) && Math.round(parsed) === Math.round(Number(expectedAmountIdr));
}

/**
 * Membuat ID order unik yang tetap berada dalam batas panjang Midtrans (<= 50 karakter).
 */
export function generateOrderId(billId, nowMs = Date.now()) {
  const suffix = nowMs.toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  const cleanBill = String(billId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 28);
  return `HDR-${cleanBill}-${suffix}${rand}`.slice(0, 50);
}

/**
 * SRS-64 & SRS-73: Memanggil Midtrans Snap API untuk membuat transaksi pembayaran.
 * Server Key hanya dipakai di backend dan tidak pernah dikembalikan ke pemanggil.
 */
export async function createSnapTransaction({
  serverKey,
  isProduction = false,
  orderId,
  grossAmount,
  itemDetails,
  customerDetails,
  callbacks,
  timeoutMs = DEFAULT_MIDTRANS_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
}) {
  if (!serverKey) {
    throw new Error('Konfigurasi server pembayaran (MIDTRANS_SERVER_KEY) belum diatur.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Fetch API tidak tersedia pada runtime server.');
  }

  const endpoint = isProduction ? PRODUCTION_SNAP_URL : SANDBOX_SNAP_URL;
  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: orderId,
          gross_amount: Math.round(grossAmount),
        },
        ...(itemDetails ? { item_details: itemDetails } : {}),
        ...(customerDetails ? { customer_details: customerDetails } : {}),
        ...(callbacks ? { callbacks } : {}),
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.redirect_url) {
      const gatewayMessages = Array.isArray(data?.error_messages) ? data.error_messages.join(', ') : '';
      throw new Error(gatewayMessages || `Gagal membuat transaksi Midtrans (HTTP ${response.status}).`);
    }

    return {
      token: String(data.token || ''),
      redirectUrl: String(data.redirect_url),
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('Koneksi ke gateway pembayaran melebihi batas waktu. Silakan coba lagi.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * SRS-67 & SRS-73: Memeriksa status transaksi langsung ke Midtrans API (/v2/{orderId}/status)
 * sebagai sinkronisasi resmi ketika webhook belum diterima (mis. saat uji lokal tanpa tunnel).
 */
export async function fetchMidtransTransactionStatus({
  serverKey,
  isProduction = false,
  orderId,
  timeoutMs = DEFAULT_MIDTRANS_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
}) {
  if (!serverKey || !orderId) return null;
  if (typeof fetchImpl !== 'function') return null;

  const base = isProduction ? PRODUCTION_API_URL : SANDBOX_API_URL;
  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${base}/${encodeURIComponent(orderId)}/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: authHeader,
      },
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (response.status === 404 || data?.status_code === '404') {
      // Pengguna membuka Snap tapi belum memilih metode pembayaran di Midtrans
      return null;
    }
    if (!response.ok || !data?.transaction_status) {
      return null;
    }
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
