import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/lib/firebase';
import { readProfiles } from '@/services/profile-directory';
import type { EnrichedLabAssignment, PlacementRole } from '@/types/lab-assignment';

type AssignmentResult = {
  courseId: string;
  revision: number;
  assignments: EnrichedLabAssignment[];
  error: string | null;
};

export function useLabAssignments(courseId: string) {
  const [result, setResult] = useState<AssignmentResult | null>(null);
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    if (!courseId) return;
    let revision = 0;
    const fail = (error: unknown) => setResult({
      courseId, revision: nonce, assignments: [],
      error: error instanceof Error ? error.message : String(error),
    });
    const stop = onSnapshot(query(collection(db, 'labAssignments'), where('courseId', '==', courseId)), (snapshot) => {
      const generation = ++revision;
      const rows = snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
      const uids = [...new Set(rows.map(({ data }) => String(data.uid ?? '')).filter(Boolean))];
      void readProfiles({ courseId, uids }).then((profiles) => {
        if (generation !== revision) return;
        const directory = new Map(profiles.map((profile) => [profile.uid, profile]));
        const assignments = rows.map(({ id, data }): EnrichedLabAssignment => {
          const uid = String(data.uid ?? '');
          const meta = directory.get(uid);
          return {
            id, uid, role: (data.role === 'asprak' ? 'asprak' : 'praktikan') as PlacementRole,
            courseId, labId: String(data.labId ?? ''),
            ...(typeof data.classId === 'string' ? { classId: data.classId } : {}),
            effectiveAt: data.effectiveAt ?? null,
            userName: meta?.name ?? uid, userEmail: meta?.email ?? '-',
            ...(meta?.nim ? { userNim: meta.nim } : {}),
          };
        }).sort((a, b) => a.userName.localeCompare(b.userName));
        setResult({ courseId, revision: nonce, assignments, error: null });
      }, (error) => { if (generation === revision) fail(error); });
    }, (error) => { revision += 1; fail(error); });
    return () => { revision += 1; stop(); };
  }, [courseId, nonce]);

  const current = result?.courseId === courseId && result.revision === nonce ? result : null;
  return { assignments: current?.assignments ?? [], loading: Boolean(courseId) && !current, error: current?.error ?? null, retry };
}
