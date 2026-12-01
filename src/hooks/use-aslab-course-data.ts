import { collection, getDocs, onSnapshot, query, where, type DocumentData, type Unsubscribe } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '@/lib/firebase';
import { firebaseErrorMessage } from '@/utils/firebase-error';

type ScopedCollection = 'sessions' | 'labAssignments' | 'fineBills';

type ScopedResult = {
  uid: string;
  collectionName: ScopedCollection;
  courseIds: string[];
  rows: (DocumentData & { id: string })[];
  error: string | null;
};

const EMPTY: Pick<ScopedResult, 'courseIds' | 'rows' | 'error'> = {
  courseIds: [],
  rows: [],
  error: null,
};

export function useAslabCourseData(uid: string | undefined, collectionName: ScopedCollection) {
  const [result, setResult] = useState<ScopedResult | null>(null);

  useEffect(() => {
    if (!uid) return;

    let active = true;
    let failed = false;
    let subscriptions: Unsubscribe[] = [];

    const fail = (error: unknown) => {
      if (!active) return;
      failed = true;
      subscriptions.forEach((unsubscribe) => unsubscribe());
      setResult({ uid, collectionName, ...EMPTY, error: firebaseErrorMessage(error) });
    };

    getDocs(query(collection(db, 'aslabScopes'), where('uid', '==', uid)))
      .then((scopes) => {
        if (!active) return;
        const courseIds = [...new Set(scopes.docs
          .map((scope) => scope.data().courseId)
          .filter((courseId): courseId is string => typeof courseId === 'string' && courseId.length > 0))];

        if (courseIds.length === 0) {
          setResult({ uid, collectionName, ...EMPTY, error: 'Akun ini belum ditugaskan ke mata kuliah.' });
          return;
        }

        // Rules memeriksa scope mata kuliah pada setiap kueri.
        const rowsByCourse = new Map<string, ScopedResult['rows']>();
        subscriptions = courseIds.map((courseId) =>
          onSnapshot(
            query(collection(db, collectionName), where('courseId', '==', courseId)),
            (snapshot) => {
              if (!active || failed) return;
              rowsByCourse.set(courseId, snapshot.docs.map((item) => ({ ...item.data(), id: item.id })));
              if (rowsByCourse.size === courseIds.length) {
                setResult({ uid, collectionName, courseIds, rows: [...rowsByCourse.values()].flat(), error: null });
              }
            },
            fail,
          ),
        );
      })
      .catch(fail);

    return () => {
      active = false;
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [uid, collectionName]);

  const current = result && result.uid === uid && result.collectionName === collectionName ? result : null;
  return { ...(current ?? EMPTY), loading: Boolean(uid) && !current };
}
