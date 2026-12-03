import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '@/lib/firebase';
import { firebaseErrorMessage } from '@/utils/firebase-error';

export function useAslabScopes(uid?: string) {
  const [state, setState] = useState<{ uid: string; courseIds: string[]; error: string | null }>();
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(collection(db, 'aslabScopes'), where('uid', '==', uid)), (snapshot) => {
      const courseIds = [...new Set(snapshot.docs.map((row) => row.get('courseId'))
        .filter((id): id is string => typeof id === 'string' && id.length > 0))];
      setState({ uid, courseIds, error: null });
    }, (error) => setState({ uid, courseIds: [], error: firebaseErrorMessage(error) }));
  }, [uid]);
  const current = state?.uid === uid ? state : undefined;
  return { courseIds: current?.courseIds ?? [], loading: !!uid && !current, error: current?.error ?? null };
}
