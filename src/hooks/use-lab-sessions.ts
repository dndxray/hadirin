import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { db } from '@/lib/firebase';
import type { Lab } from '@/types/lab';
import { firebaseErrorMessage } from '@/utils/firebase-error';
import { getSessionSchedule, getSessionStatus } from '@/utils/session-status';

export type ClassSchedule = {
  id: string;
  course: string;
  name: string;
  room: string;
  time: string;
  active: boolean;
};

type SessionRow = { id: string; data: Record<string, unknown> };
type SessionsState = { key: string; rows: SessionRow[]; error: string | null };

export function useLabSessions(lab: Lab | null) {
  const { profile } = useAuth();
  const uid = profile?.uid;
  const role = profile?.role;
  const id = lab?.id;
  const courseId = lab?.courseId;
  const key = `${uid}:${role}:${id}:${courseId}`;
  const [state, setState] = useState<SessionsState>();
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!id || !uid || !role || !courseId) return;
    const scope = role === 'aslab' ? where('courseId', '==', courseId)
      : role === 'praktikan' ? where('participantIds', 'array-contains', uid)
        : where('assistantId', '==', uid);
    const sessions = query(collection(db, 'sessions'), where('labId', '==', id), scope);
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    const stop = onSnapshot(sessions, (snapshot) => {
      setNow(Date.now());
      setState({ key, rows: snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() })), error: null });
    }, (error) => {
      const message = error.code === 'permission-denied'
        ? 'Akun ini tidak memiliki akses ke jadwal lab tersebut.' : firebaseErrorMessage(error);
      setState({ key, rows: [], error: message });
    });
    return () => { clearInterval(timer); stop(); };
  }, [id, uid, role, courseId, key, revision]);

  const current = state?.key === key ? state : undefined;
  const sessions = useMemo<ClassSchedule[]>(() => {
    const date = new Date(now);
    return (current?.rows ?? []).flatMap(({ id, data }) => {
      const status = getSessionStatus(data, date);
      if (status === 'closed') return [];
      return [{
        id, course: String(data.courseName ?? ''), name: String(data.className ?? ''),
        room: lab?.name ?? '', time: `${data.dateLabel ?? ''} · ${data.timeRange ?? ''}`,
        active: status === 'open', start: getSessionSchedule(data)?.start.getTime() ?? Infinity,
      }];
    }).sort((a, b) => Number(b.active) - Number(a.active) || a.start - b.start);
  }, [current, lab?.name, now]);

  return { sessions, loading: !!(id && uid && role && courseId && !current), error: current?.error ?? null,
    retry: () => { setState(undefined); setRevision((value) => value + 1); } };
}
