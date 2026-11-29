import type { SessionSummary } from './practitioner';

export type BillStatus = 'unpaid' | 'paid';
export type PaymentAttemptStatus = 'initiating' | 'pending' | 'success' | 'failed';

export type FineBill = {
  id: string;
  attendanceId: string;
  sessionId: string;
  practitionerId: string;
  courseId: string;
  labId: string;
  session: SessionSummary;
  amountIdr: number;
  status: BillStatus;
  latestPaymentStatus: 'pending' | 'success' | 'failed' | null;
  activeOrderId: string | null;
  paidOrderId: string | null;
  createdAt: number | null;
  paidAt: number | null;
  timeliness: 'late';
};

export type PaymentAttempt = {
  id: string;
  orderId: string;
  billId: string;
  sessionId: string;
  practitionerId: string;
  amountIdr: number;
  session: SessionSummary | null;
  status: PaymentAttemptStatus;
  gatewayStatus: string;
  paymentType?: string;
  redirectUrl: string | null;
  snapToken?: string | null;
  errorMessage?: string;
  createdAt: number | null;
  updatedAt: number | null;
  verifiedAt?: number | null;
};

export type CheckoutResponse = {
  orderId: string;
  redirectUrl: string;
  snapToken: string;
  amountIdr: number;
  resumed: boolean;
};
