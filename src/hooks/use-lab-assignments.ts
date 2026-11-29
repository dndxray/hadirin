import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/lib/firebase';
import type { EnrichedLabAssignment, PlacementRole } from '@/types/lab-assignment';

type UserMeta = { name: string; email: string; nim?: string };
type AssignmentResult = {
  courseId: string;
  revision: number;
  assignments: EnrichedLabAssignment[];
  error: string | null;
};

export function useLabAssignments(courseId: string) {
  const [result, setResult] = useState<AssignmentResult | null>(null);
  const [nonce, setNonce] = useState(0);

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!courseId) return;

    let usersMap: Map<string, UserMeta> | null = null;
    let rawDocs: { id: string; data: Record<string, unknown> }[] | null = null;

    const reportError = (error: Error) => {
      setResult({ courseId, revision: nonce, assignments: [], error: error.message });
    };
    const rebuild = () => {
      const users = usersMap;
      if (!users || !rawDocs) return;
      const merged: EnrichedLabAssignment[] = rawDocs.map(({ id, data }) => {
        const uid = String(data.uid ?? '');
        const meta = users.get(uid);
        return {
          id,
          uid,
          role: (data.role === 'asprak' ? 'asprak' : 'praktikan') as PlacementRole,
          courseId: String(data.courseId ?? courseId),
          ...(typeof data.classId === 'string' ? { classId: data.classId } : {}),
          labId: String(data.labId ?? ''),
          effectiveAt: (data.effectiveAt as EnrichedLabAssignment['effectiveAt']) ?? null,
          userName: meta?.name ?? uid,
          userEmail: meta?.email ?? '-',
          ...(meta?.nim ? { userNim: meta.nim } : {}),
        };
      });

      merged.sort((a, b) => a.userName.localeCompare(b.userName));
      setResult({ courseId, revision: nonce, assignments: merged, error: null });
    };

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const nextMap = new Map<string, UserMeta>();
        snap.forEach((d) => {
          const u = d.data();
          nextMap.set(d.id, {
            name: String(u.name ?? 'Pengguna'),
            email: String(u.email ?? ''),
            ...(typeof u.nim === 'string' ? { nim: u.nim } : {}),
          });
        });
        usersMap = nextMap;
        rebuild();
      },
      reportError,
    );

    const q = query(collection(db, 'labAssignments'), where('courseId', '==', courseId));
    const unsubAssignments = onSnapshot(
      q,
      (snap) => {
        rawDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
        rebuild();
      },
      reportError,
    );

    return () => {
      unsubUsers();
      unsubAssignments();
    };
  }, [courseId, nonce]);

  const current = result?.courseId === courseId && result.revision === nonce ? result : null;
  return {
    assignments: current?.assignments ?? [],
    loading: Boolean(courseId) && !current,
    error: current?.error ?? null,
    retry,
  };
}