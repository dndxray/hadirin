import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import type { CheckoutResponse, FineBill, PaymentAttempt } from '@/types/payment';
import { firebaseErrorMessage } from '@/utils/firebase-error';

const DEFAULT_BACKEND_TIMEOUT_MS = 15_000;

function toMillis(value: Timestamp | number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  return null;
}

export function getBackendBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_BACKEND_URL?.trim() || '';
  return raw.replace(/\/+$/, '');
}

export function formatRupiah(amountIdr: number): string {
  const safe = Number.isFinite(amountIdr) ? Math.round(amountIdr) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function formatDateTimeId(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return 'Waktu belum tersedia';
  return new Date(ms).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapFineBill(id: string, raw: Record<string, any>): FineBill {
  return {
    id,
    attendanceId: String(raw.attendanceId || id),
    sessionId: String(raw.sessionId || ''),
    practitionerId: String(raw.practitionerId || ''),
    courseId: String(raw.courseId || ''),
    labId: String(raw.labId || ''),
    session: raw.session || {
      courseName: 'Sesi Praktikum',
      className: '',
      dateLabel: '',
      timeRange: '',
      room: '',
      assistantName: '',
    },
    amountIdr: typeof raw.amountIdr === 'number' ? raw.amountIdr : 0,
    status: raw.status === 'paid' ? 'paid' : 'unpaid',
    latestPaymentStatus: raw.latestPaymentStatus ?? null,
    activeOrderId: typeof raw.activeOrderId === 'string' ? raw.activeOrderId : null,
    paidOrderId: typeof raw.paidOrderId === 'string' ? raw.paidOrderId : null,
    createdAt: toMillis(raw.createdAt),
    paidAt: toMillis(raw.paidAt),
    timeliness: 'late',
  };
}

function mapPaymentAttempt(id: string, raw: Record<string, any>): PaymentAttempt {
  return {
    id,
    orderId: String(raw.orderId || id),
    billId: String(raw.billId || ''),
    sessionId: String(raw.sessionId || ''),
    practitionerId: String(raw.practitionerId || ''),
    amountIdr: typeof raw.amountIdr === 'number' ? raw.amountIdr : 0,
    session: raw.session ?? null,
    status: raw.status === 'success' || raw.status === 'failed' || raw.status === 'initiating'
      ? raw.status
      : 'pending',
    gatewayStatus: String(raw.gatewayStatus || 'pending'),
    paymentType: typeof raw.paymentType === 'string' ? raw.paymentType : undefined,
    redirectUrl: typeof raw.redirectUrl === 'string' ? raw.redirectUrl : null,
    snapToken: typeof raw.snapToken === 'string' ? raw.snapToken : null,
    errorMessage: typeof raw.errorMessage === 'string' ? raw.errorMessage : undefined,
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt),
    verifiedAt: toMillis(raw.verifiedAt),
  };
}

export function subscribeFineBills(
  uid: string,
  onData: (bills: FineBill[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(collection(db, 'fineBills'), where('practitionerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const bills = snapshot.docs
        .map((d) => mapFineBill(d.id, d.data()))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(bills);
    },
    (error) => {
      onError(`Gagal memuat daftar tagihan. ${firebaseErrorMessage(error)}`);
    }
  );
}

export function subscribeFineBill(
  billId: string,
  onData: (bill: FineBill | null) => void,
  onError: (message: string) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'fineBills', billId),
    (snap) => {
      onData(snap.exists() ? mapFineBill(snap.id, snap.data()) : null);
    },
    (error) => {
      onError(`Gagal memuat detail tagihan. ${firebaseErrorMessage(error)}`);
    }
  );
}

export function subscribePaymentAttempts(
  uid: string,
  onData: (attempts: PaymentAttempt[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(collection(db, 'paymentAttempts'), where('practitionerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const attempts = snapshot.docs
        .map((d) => mapPaymentAttempt(d.id, d.data()))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(attempts);
    },
    (error) => {
      onError(`Gagal memuat riwayat pembayaran. ${firebaseErrorMessage(error)}`);
    }
  );
}

export function subscribeBillAttempts(
  billId: string,
  uid: string,
  onData: (attempts: PaymentAttempt[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'paymentAttempts'),
    where('billId', '==', billId),
    where('practitionerId', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const attempts = snapshot.docs
        .map((d) => mapPaymentAttempt(d.id, d.data()))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(attempts);
    },
    (error) => {
      onError(`Gagal memuat riwayat percobaan pembayaran. ${firebaseErrorMessage(error)}`);
    }
  );
}

async function callBackendJson<T>(
  path: string,
  options: { method: 'GET' | 'POST'; body?: unknown; timeoutMs?: number }
): Promise<T> {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) {
    throw new Error('Alamat server pembayaran (EXPO_PUBLIC_BACKEND_URL) belum dikonfigurasi.');
  }

  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  }

  const idToken = await user.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_BACKEND_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || `Permintaan server gagal (HTTP ${response.status}).`);
    }
    return data as T;
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('Server pembayaran tidak merespons tepat waktu. Periksa koneksi lalu coba lagi.');
    }
    throw error instanceof Error ? error : new Error('Gagal menghubungi server pembayaran.');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Best-effort memicu evaluasi keterlambatan di backend setelah presensi tersimpan.
 * Tidak menggagalkan presensi yang sudah sah jika backend sedang tidak aktif.
 */
export async function triggerAttendanceTimelinessProcessing(attendanceId: string): Promise<void> {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) return;
  try {
    await callBackendJson('/api/attendance/process', {
      method: 'POST',
      body: { attendanceId },
      timeoutMs: 10_000,
    });
  } catch {
    // Sengaja diabaikan pada layer UI check-in; evaluasi tetap bisa diproses backend kemudian.
  }
}

/**
 * SRS-64 & SRS-69: Membuat atau melanjutkan transaksi Midtrans Snap Sandbox lewat backend.
 */
export async function requestFineCheckout(billId: string): Promise<CheckoutResponse> {
  return callBackendJson<CheckoutResponse>('/api/payments/checkout', {
    method: 'POST',
    body: { billId },
  });
}

/**
 * SRS-65 & SRS-67: Memuat ulang status tagihan dari backend atau Firestore setelah kembali dari checkout.
 */
export async function refreshBillPaymentStatus(billId: string): Promise<FineBill | null> {
  const baseUrl = getBackendBaseUrl();
  if (baseUrl) {
    try {
      await callBackendJson(`/api/payments/status/${encodeURIComponent(billId)}`, {
        method: 'GET',
        timeoutMs: 10_000,
      });
    } catch {
      // Tetap lanjutkan pembacaan langsung dari Firestore sebagai sumber kebenaran tersimpan.
    }
  }
  const snap = await getDoc(doc(db, 'fineBills', billId));
  return snap.exists() ? mapFineBill(snap.id, snap.data()) : null;
}
