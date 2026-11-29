import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/lib/firebase';
import type { EnrichedLabAssignment, PlacementRole } from '@/types/lab-assignment';

type UserMeta = { name: string; email: string; nim?: string };

export function useLabAssignments(courseId: string) {
  const [assignments, setAssignments] = useState<EnrichedLabAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!courseId) {
      setAssignments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let usersMap = new Map<string, UserMeta>();
    let rawDocs: { id: string; data: Record<string, unknown> }[] = [];

    const rebuild = () => {
      const merged: EnrichedLabAssignment[] = rawDocs.map(({ id, data }) => {
        const uid = String(data.uid ?? '');
        const meta = usersMap.get(uid);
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
      setAssignments(merged);
      setLoading(false);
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
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );

    const q = query(collection(db, 'labAssignments'), where('courseId', '==', courseId));
    const unsubAssignments = onSnapshot(
      q,
      (snap) => {
        rawDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
        rebuild();
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );

    return () => {
      unsubUsers();
      unsubAssignments();
    };
  }, [courseId, nonce]);

  return { assignments, loading, error, retry };
}