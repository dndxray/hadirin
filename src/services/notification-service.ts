import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';

export type NotifType =
  | 'session_opened'
  | 'session_updated'
  | 'permission_decided'
  | 'fine_bill_created'
  | 'payment_pending'
  | 'payment_success'
  | 'payment_failed';

export type AppNotification = {
  id: string;
  toUserId: string;
  type: NotifType;
  title: string;
  body: string;
  sessionId?: string;
  billId?: string;
  recipientId?: string;
  createdAt: number;
  read: boolean;
};

export function subscribeMyNotifications(
  uid: string,
  onData: (items: AppNotification[], fromCache: boolean) => void,
  onError?: (e: Error) => void,
) {
  if (!db) {
    onError?.(new Error('Firestore belum siap.'));
    return () => {};
  }
  const q = query(collection(db, 'notifications'), where('toUserId', '==', uid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            createdAt: data.createdAt?.toMillis?.() ?? Number(data.createdAt ?? 0),
          } as AppNotification;
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(items, snap.metadata.fromCache);
    },
    (e) => onError?.(e),
  );
}

export async function markNotificationRead(id: string) {
  await updateDoc(doc(db, 'notifications', id), { read: true });
}