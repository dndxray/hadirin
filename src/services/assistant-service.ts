import {
  Timestamp,
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import { addDoc } from 'firebase/firestore';
import {
  backendRequiredError,
  callBackendJson,
  isBackendUnavailableError,
} from '@/services/backend-client';
import { readProfiles } from '@/services/profile-directory';
import { normalizeNim } from '@/utils/nim';
import { hasRole } from '@/utils/roles';
import { getSessionSchedule, getSessionStatus, normalizeSessionStatus } from '@/utils/session-status';
import type {
  Attendance,
  PermissionRequestItem,
  Session,
} from '../../features/asisten/types';
import { classifyReason } from './ai/classifier';

export type SessionInput = {
  courseName: string;
  courseCode?: string;
  courseId?: string;
  classId?: string;
  className: string;
  dateLabel: string;
  timeRange: string;
  room: string;
  description?: string;
  participantIds?: string[];
  date?: Date | Timestamp | string;
  dateTimestamp?: Timestamp;
  startTime?: string;
  endTime?: string;
  labId?: string;
  radiusM?: number;
};

// In-memory cache for user profile resolution (UID -> { name, nim })
const userProfileCache = new Map<string, { name: string; nim: string }>();
const aiInFlight = new Set<string>();
const sessionStatusSyncInFlight = new Set<string>();

const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const QR_TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateQrToken(length = 32): string {
  const bytes = new Uint8Array(length);
  const webCrypto = (globalThis as any).crypto;
  if (webCrypto?.getRandomValues) {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let token = '';
  for (let i = 0; i < length; i += 1) {
    token += QR_TOKEN_ALPHABET[bytes[i] % QR_TOKEN_ALPHABET.length];
  }
  return token;
}

export async function ensureSessionQrToken(sessionId: string): Promise<string> {
  const user = auth?.currentUser;
  if (!user || !db) {
    throw new Error('Autentikasi Firebase diperlukan untuk membuat QR sesi.');
  }

  const sessionRef = doc(db, 'sessions', sessionId);
  const snap = await getDoc(sessionRef);
  if (!snap.exists()) {
    throw new Error('Sesi praktikum tidak ditemukan.');
  }

  const existing = snap.data().qrToken;
  if (typeof existing === 'string' && QR_TOKEN_PATTERN.test(existing)) {
    return existing;
  }

  const token = generateQrToken();
  try {
    await updateDoc(sessionRef, { qrToken: token });
  } catch (err: any) {
    if (err?.code === 'permission-denied') {
      throw new Error('Izin ditolak (permission-denied).');
    }
    throw new Error(err?.message || 'Gagal membuat token QR sesi.');
  }
  return token;
}

export async function resolvePractitionerProfile(
  uid: string,
  sessionId: string,
): Promise<{ name: string; nim: string }> {
  const key = `${auth.currentUser?.uid}:${sessionId}:${uid}`;
  if (userProfileCache.has(key)) return userProfileCache.get(key)!;
  try {
    const [profile] = await readProfiles({ sessionId, uids: [uid] });
    if (profile) {
      userProfileCache.set(key, profile);
      return profile;
    }
  } catch {}
  return { name: 'Praktikan', nim: uid.slice(0, 8) };
}

export type ClassParticipant = { nim: string; name: string };

export type ParticipantMapping = {
  uids: string[];
  unmatched: ClassParticipant[];
};

// Classes store {nim, name}; sessions require Firebase UIDs. Match by explicit
// NIM only. Name/email fallbacks can enroll the wrong account, and duplicate
// NIMs must be resolved by the operator rather than choosing the first account.
export async function resolveParticipantUids(
  participants: ClassParticipant[]
): Promise<ParticipantMapping> {
  if (participants.length === 0) {
    return { uids: [], unmatched: [] };
  }

  if (!db) {
    return { uids: [], unmatched: participants };
  }

  try {
    const snapshot = await getDocs(collection(db, 'users'));
    const directory = snapshot.docs.map((document) => {
      const data = document.data();
      return {
        uid: document.id,
        name: String(data.name ?? '').trim(),
        nim: String(data.nim ?? '').trim(),
        email: String(data.email ?? '').trim(),
        role: data.role,
        roles: data.roles,
      };
    });

    const uids = new Set<string>();
    const unmatched: ClassParticipant[] = [];

    for (const participant of participants) {
      const nim = normalizeNim(participant.nim);
      const matches = directory.filter(
        (user) => hasRole(user, 'praktikan') && !!user.nim && normalizeNim(user.nim) === nim,
      );

      if (matches.length === 1) {
        uids.add(matches[0].uid);
      } else {
        unmatched.push(participant);
      }
    }

    return { uids: Array.from(uids), unmatched };
  } catch {
    return { uids: [], unmatched: participants };
  }
}

type ScheduledSessionInput = {
  courseId?: string;
  classId?: string;
  labId?: string;
  startMs: number;
  endMs: number;
  description: string;
};

function toScheduledSession(input: Record<string, unknown>): ScheduledSessionInput {
  const schedule = getSessionSchedule(input, false);
  if (!schedule) throw new Error('Tanggal dan jam sesi belum lengkap atau tidak valid.');
  return {
    courseId: typeof input.courseId === 'string' ? input.courseId : undefined,
    classId: typeof input.classId === 'string' ? input.classId : undefined,
    labId: typeof input.labId === 'string' ? input.labId : undefined,
    startMs: schedule.start.getTime(),
    endMs: schedule.end.getTime(),
    description: typeof input.description === 'string' ? input.description.trim() : '',
  };
}

async function resolveScopeParticipants(courseId: string, labId: string, classId?: string) {
  const assignSnap = await getDocs(
    query(
      collection(db, 'labAssignments'),
      where('role', '==', 'praktikan'),
      where('courseId', '==', courseId),
      where('labId', '==', labId),
    ),
  );
  const filteredAssigns = assignSnap.docs.filter((d) => !classId || d.data().classId === classId);
  const uids = [...new Set(filteredAssigns.map((d) => String(d.data().uid ?? '')).filter(Boolean))];
  if (uids.length === 0) {
    return { uids: [] as string[], participantSnapshots: [] as { uid: string; name: string; nim: string }[] };
  }
  const profiles = await readProfiles({ courseId, uids });
  const profileMap = new Map(profiles.map((p) => [p.uid, p]));
  const participantSnapshots = uids.map((uid) => ({
    uid,
    name: profileMap.get(uid)?.name ?? 'Praktikan',
    nim: profileMap.get(uid)?.nim ?? '-',
  }));
  return { uids, participantSnapshots };
}

async function assertNoActiveSessionConflict(
  uid: string,
  labId: string,
  excludeSessionId?: string,
): Promise<void> {
  const nowMs = Date.now();
  const [labSnap, assistantSnap] = await Promise.all([
    getDocs(query(collection(db, 'sessions'), where('labId', '==', labId))),
    getDocs(query(collection(db, 'sessions'), where('assistantId', '==', uid))),
  ]);
  const seen = new Set<string>();
  for (const snap of [...labSnap.docs, ...assistantSnap.docs]) {
    if (snap.id === excludeSessionId || seen.has(snap.id)) continue;
    seen.add(snap.id);
    const data = snap.data();
    if (normalizeSessionStatus(data.status) !== 'open') continue;
    const schedule = getSessionSchedule(data);
    if (!schedule || schedule.end.getTime() > nowMs) {
      throw new Error(
        data.labId === labId
          ? 'Masih ada sesi lain yang sedang aktif di laboratorium ini. Tutup sesi tersebut terlebih dahulu.'
          : 'Kamu masih memiliki sesi lain yang sedang aktif. Tutup sesi tersebut terlebih dahulu.',
      );
    }
  }
}

export async function createSessions(inputs: SessionInput[], requestId: string): Promise<string[]> {
  try {
    const result = await callBackendJson<{ ids: string[] }>('/api/sessions/schedule', {
      method: 'POST',
      body: { input: inputs.map(toScheduledSession), requestId },
      timeoutMs: 30_000,
    });
    return result.ids;
  } catch (error) {
    if (!isBackendUnavailableError(error)) throw error;
    const user = auth.currentUser;
    if (!user) throw new Error('Autentikasi diperlukan untuk membuat sesi.');
    try {
      const ids: string[] = [];
      const createdRanges: { startMs: number; endMs: number }[] = [];
      const assistantSnap = await getDocs(
        query(collection(db, 'sessions'), where('assistantId', '==', user.uid)),
      );
      const rosterCache = new Map<string, Awaited<ReturnType<typeof resolveScopeParticipants>>>();
      for (const input of inputs) {
        const scheduled = toScheduledSession(input as unknown as Record<string, unknown>);
        if (!scheduled.labId || !scheduled.courseId) {
          throw new Error('Mata kuliah dan laboratorium sesi wajib dipilih.');
        }
        const labSnap = await getDocs(
          query(collection(db, 'sessions'), where('labId', '==', scheduled.labId)),
        );
        const hasConflict = [...assistantSnap.docs, ...labSnap.docs].some((d) => {
          const data = d.data();
          const sRange = getSessionSchedule(data);
          if (!sRange) return false;
          return scheduled.startMs < sRange.end.getTime() && scheduled.endMs > sRange.start.getTime();
        }) || createdRanges.some((r) => scheduled.startMs < r.endMs && scheduled.endMs > r.startMs);
        if (hasConflict) {
          throw new Error('Jadwal bentrok dengan sesi lain di laboratorium atau jam yang sama.');
        }
        const scopeKey = `${scheduled.courseId}::${scheduled.labId}::${scheduled.classId ?? ''}`;
        let roster = rosterCache.get(scopeKey);
        if (!roster) {
          roster = await resolveScopeParticipants(scheduled.courseId, scheduled.labId, scheduled.classId);
          rosterCache.set(scopeKey, roster);
        }
        const ref = await addDoc(collection(db, 'sessions'), {
          courseName: input.courseName,
          ...(input.courseCode ? { courseCode: input.courseCode } : {}),
          courseId: scheduled.courseId,
          ...(scheduled.classId ? { classId: scheduled.classId } : {}),
          className: input.className,
          dateLabel: input.dateLabel,
          timeRange: input.timeRange,
          room: input.room,
          ...(scheduled.description ? { description: scheduled.description } : {}),
          assistantName: user.displayName || 'Asprak',
          assistantId: user.uid,
          status: 'upcoming',
          participantIds: roster.uids,
          participantSnapshots: roster.participantSnapshots,
          date: Timestamp.fromMillis(scheduled.startMs),
          dateTimestamp: Timestamp.fromMillis(scheduled.startMs),
          startTime: input.startTime ?? '',
          endTime: input.endTime ?? '',
          opensAt: Timestamp.fromMillis(scheduled.startMs),
          closesAt: Timestamp.fromMillis(scheduled.endMs),
          scheduledStartAt: Timestamp.fromMillis(scheduled.startMs),
          scheduledEndAt: Timestamp.fromMillis(scheduled.endMs),
          qrToken: generateQrToken(),
          labId: scheduled.labId,
          createdAt: serverTimestamp(),
        });
        createdRanges.push({ startMs: scheduled.startMs, endMs: scheduled.endMs });
        ids.push(ref.id);
      }
      return ids;
    } catch (fbError) {
      if ((fbError as { code?: string })?.code === 'permission-denied') {
        throw backendRequiredError('membuat jadwal sesi');
      }
      throw fbError;
    }
  }
}

export async function createSession(input: SessionInput): Promise<string> {
  const [id] = await createSessions([input], generateQrToken());
  return id;
}

export async function updateSession(sessionId: string, input: Partial<SessionInput>): Promise<void> {
  if (!auth.currentUser) throw new Error('Autentikasi diperlukan untuk mengubah sesi.');
  const snapshot = await getDoc(doc(db, 'sessions', sessionId));
  if (!snapshot.exists()) throw new Error('Sesi praktikum tidak ditemukan.');
  const merged = { ...snapshot.data(), ...input };
  try {
    await callBackendJson('/api/sessions/schedule', {
      method: 'POST',
      body: { input: [toScheduledSession(merged)], sessionId },
    });
  } catch (error) {
    if (!isBackendUnavailableError(error)) throw error;
    const scheduled = toScheduledSession(merged);
    try {
      const roster = scheduled.courseId && scheduled.labId
        ? await resolveScopeParticipants(scheduled.courseId, scheduled.labId, scheduled.classId)
        : null;
      await updateDoc(doc(db, 'sessions', sessionId), {
        ...(input.courseName !== undefined ? { courseName: input.courseName } : {}),
        ...(input.courseId !== undefined ? { courseId: input.courseId } : {}),
        ...(input.classId !== undefined ? { classId: input.classId } : {}),
        ...(input.className !== undefined ? { className: input.className } : {}),
        ...(input.dateLabel !== undefined ? { dateLabel: input.dateLabel } : {}),
        ...(input.timeRange !== undefined ? { timeRange: input.timeRange } : {}),
        ...(input.room !== undefined ? { room: input.room } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.labId !== undefined ? { labId: input.labId } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(roster ? { participantIds: roster.uids, participantSnapshots: roster.participantSnapshots } : {}),
        date: Timestamp.fromMillis(scheduled.startMs),
        dateTimestamp: Timestamp.fromMillis(scheduled.startMs),
        opensAt: Timestamp.fromMillis(scheduled.startMs),
        closesAt: Timestamp.fromMillis(scheduled.endMs),
        scheduledStartAt: Timestamp.fromMillis(scheduled.startMs),
        scheduledEndAt: Timestamp.fromMillis(scheduled.endMs),
        updatedAt: serverTimestamp(),
        updatedByUid: auth.currentUser.uid,
      });
    } catch (fbError) {
      if ((fbError as { code?: string })?.code === 'permission-denied') {
        throw backendRequiredError('mengubah jadwal sesi');
      }
      throw fbError;
    }
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Autentikasi diperlukan untuk menghapus sesi.');
  try {
    await deleteDoc(doc(db, 'sessions', sessionId));
  } catch (error) {
    if ((error as { code?: string })?.code === 'permission-denied') {
      throw new Error('Sesi hanya dapat dihapus oleh penanggung jawab sebelum sesi dibuka.');
    }
    throw error;
  }
}

export async function setSessionStatus(sessionId: string, newStatus: 'open' | 'closed'): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Autentikasi Firebase diperlukan.');
  if (newStatus === 'open') {
    try {
      await callBackendJson('/api/sessions/open', { method: 'POST', body: { sessionId } });
      return;
    } catch (error) {
      if (!isBackendUnavailableError(error)) throw error;
      try {
        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionSnap = await getDoc(sessionRef);
        if (!sessionSnap.exists()) throw new Error('Sesi praktikum tidak ditemukan.');
        const session = sessionSnap.data();
        const storedStatus = normalizeSessionStatus(session.status);
        if (storedStatus !== 'upcoming' && storedStatus !== 'closed' && storedStatus !== 'open') {
          throw new Error('Status sesi tidak dapat dibuka.');
        }
        const schedule = getSessionSchedule(session);
        const nowMs = Date.now();
        if (!schedule || nowMs < schedule.start.getTime() || nowMs >= schedule.end.getTime()) {
          throw new Error('Sesi hanya dapat dibuka selama rentang jam terjadwal WIB.');
        }
        await assertNoActiveSessionConflict(user.uid, String(session.labId ?? ''), sessionId);
        const labSnap = await getDoc(doc(db, 'labs', String(session.labId ?? '')));
        if (!labSnap.exists()) throw new Error('Laboratorium sesi tidak ditemukan.');
        const lab = labSnap.data();
        const { uids, participantSnapshots } = await resolveScopeParticipants(
          String(session.courseId ?? ''),
          String(session.labId ?? ''),
          typeof session.classId === 'string' ? session.classId : undefined,
        );
        if (uids.length === 0) {
          throw new Error('Belum ada praktikan yang ditempatkan di lab & kelas sesi ini.');
        }
        const graceMinutes = typeof lab.graceMinutes === 'number' ? lab.graceMinutes : 0;
        await updateDoc(sessionRef, {
          status: 'open',
          participantIds: uids,
          participantSnapshots,
          openedAt: session.openedAt ?? serverTimestamp(),
          ...(storedStatus === 'closed'
            ? { reopenedAt: serverTimestamp(), closedAt: deleteField(), closedByUid: deleteField() }
            : {}),
          openedByUid: user.uid,
          attendanceRadiusMeters: lab.radiusMeters,
          graceMinutes,
          labSnapshot: {
            id: labSnap.id,
            courseId: lab.courseId,
            name: lab.name,
            locationLabel: lab.locationLabel ?? '',
            latitude: lab.latitude,
            longitude: lab.longitude,
            radiusMeters: lab.radiusMeters,
            graceMinutes,
          },
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (fbError) {
        if ((fbError as { code?: string })?.code === 'permission-denied') {
          throw backendRequiredError('membuka sesi');
        }
        throw fbError;
      }
    }
  }

  const sessionRef = doc(db, 'sessions', sessionId);
  const snapshot = await getDoc(sessionRef);
  const session = snapshot.data();
  if (session?.assistantId !== user.uid || normalizeSessionStatus(session.status) !== 'open') {
    throw new Error('Sesi ini tidak sedang berjalan sebagai tanggung jawabmu.');
  }
  try {
    await updateDoc(sessionRef, {
      status: 'closed', closedAt: serverTimestamp(), closedByUid: user.uid, updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if ((error as { code?: string })?.code === 'permission-denied') {
      throw new Error('Server menolak menutup sesi. Sesi mungkin sudah berakhir atau bukan lagi tanggung jawab akun ini.');
    }
    throw error;
  }
}

export async function syncSessionStatuses(
  sessions: { id: string; status?: string; [key: string]: any }[]
): Promise<void> {
  if (!db) return;
  const pending = sessions
    .map((session) => ({
      id: session.id,
      current: normalizeSessionStatus(session.status),
      next: getSessionStatus(session),
      hasServerEnd: session.scheduledEndAt instanceof Timestamp,
    }))
    .filter((item) => item.current !== item.next && item.next === 'closed' && item.hasServerEnd);

  await Promise.all(pending.map(async (item) => {
    if (sessionStatusSyncInFlight.has(item.id)) return;
    sessionStatusSyncInFlight.add(item.id);
    try {
      await updateDoc(doc(db!, 'sessions', item.id), { status: item.next });
    } finally {
      sessionStatusSyncInFlight.delete(item.id);
    }
  }));
}

export function subscribeAssistantSessions(
  uid: string,
  onData: (sessions: Session[], fromCache: boolean) => void,
  onError: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onError(new Error('Firestore belum siap.'));
    return () => {};
  }
  const q = query(collection(db, 'sessions'), where('assistantId', '==', uid));

  let latestSessions: Session[] = [];
  let hasServerSnapshot = false;
  const syncExpiredSessions = () => {
    if (hasServerSnapshot) {
      void syncSessionStatuses(latestSessions).catch((error) => {
        onError(error instanceof Error ? error : new Error(String(error)));
      });
    }
  };
  const unsubscribe = onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot: any) => {
      const items: Session[] = snapshot.docs.map((d: any) => {
        const raw = d.data();
        const dateValue = raw.dateTimestamp ?? raw.date;
        const date = dateValue?.toDate?.() ?? (dateValue instanceof Date ? dateValue : null);
        const dateStr = date
          ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
          : (typeof dateValue === 'string' ? dateValue : raw.dateLabel || '');

        return {
          id: d.id,
          courseName: raw.courseName ?? '',
          courseCode: raw.courseCode ?? '',
          courseId: raw.courseId ?? '',
          classId: raw.classId ?? '',
          kelas: raw.className ?? raw.kelas ?? '',
          className: raw.className ?? raw.kelas ?? '',
          date: dateStr,
          dateTimestamp: dateValue,
          scheduledStartAt: raw.scheduledStartAt,
          scheduledEndAt: raw.scheduledEndAt,
          dateLabel: raw.dateLabel ?? dateStr,
          startTime: raw.startTime ?? '',
          endTime: raw.endTime ?? '',
          timeRange: raw.timeRange ?? '',
          room: raw.room ?? '',
          labId: raw.labId,
          qrToken: raw.qrToken,
          assistantId: raw.assistantId ?? '',
          assistantName: raw.assistantName ?? '',
          status: normalizeSessionStatus(raw.status) ?? 'upcoming',
          description: raw.description,
          participantIds: raw.participantIds ?? [],
          participantSnapshots: raw.participantSnapshots ?? [],
        };
      });
      latestSessions = items;
      hasServerSnapshot = !snapshot.metadata.fromCache;
      onData(items, snapshot.metadata.fromCache);
      syncExpiredSessions();
    },
    onError
  );
  const interval = setInterval(syncExpiredSessions, 60_000);
  return () => {
    clearInterval(interval);
    unsubscribe();
  };
}

export function subscribeSessionAttendances(
  sessionId: string,
  onData: (attendances: Attendance[], fromCache: boolean) => void,
  onError: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onError(new Error('Firestore belum siap.'));
    return () => {};
  }
  const q = query(collection(db, 'attendance'), where('sessionId', '==', sessionId));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    async (snapshot: any) => {
      const records = snapshot.docs.map((d: any) => {
        const raw = d.data();
        return {
          id: d.id,
          sessionId: raw.sessionId ?? sessionId,
          practitionerId: raw.practitionerId ?? '',
          practitionerName: raw.practitionerName || '',
          practitionerNim: raw.practitionerNim || '',
          checkedInAt: raw.checkedInAt?.toMillis?.() ?? raw.checkedInAt ?? Date.now(),
          timeliness: raw.timeliness === 'on_time' || raw.timeliness === 'late' ? raw.timeliness : null,
          status: 'PRESENT' as const,
        };
      });

      const enriched: Attendance[] = await Promise.all(
        records.map(async (rec: any) => {
          if (rec.practitionerName && rec.practitionerNim) return rec;
          const profile = await resolvePractitionerProfile(rec.practitionerId, sessionId);
          return {
            ...rec,
            practitionerName: rec.practitionerName || profile.name,
            practitionerNim: rec.practitionerNim || profile.nim,
          };
        })
      );

      onData(
        enriched.sort((a, b) => Number(a.checkedInAt) - Number(b.checkedInAt)),
        snapshot.metadata.fromCache,
      );
    },
    onError
  );
}

export function subscribePermissionRequests(
  sessionIds: string[],
  onData: (permissions: PermissionRequestItem[], fromCache: boolean) => void,
  onError: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onError(new Error('Firestore belum siap.'));
    return () => {};
  }
  const ids = Array.from(new Set(sessionIds.filter(Boolean)));
  if (ids.length === 0) {
    onData([], false);
    return () => {};
  }

  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const results = new Map<number, PermissionRequestItem[]>();
  const cacheStates = new Map<number, boolean>();
  const emit = () => onData(
    Array.from(results.values()).flat().sort((a, b) => Number(b.createdAt) - Number(a.createdAt)),
    Array.from(cacheStates.values()).some(Boolean),
  );

  const unsubscribes = chunks.map((chunk, index) => onSnapshot(
    query(collection(db, 'permissionRequests'), where('sessionId', 'in', chunk)),
    { includeMetadataChanges: true },
    async (snapshot) => {
      const records = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          sessionId: raw.sessionId ?? '',
          practitionerId: raw.practitionerId ?? '',
          practitionerName: raw.practitionerName || '',
          practitionerNim: raw.practitionerNim || '',
          reason: raw.reason ?? '',
          status: raw.status ?? 'pending',
          createdAt: raw.createdAt?.toMillis?.() ?? raw.createdAt ?? Date.now(),
          session: raw.session ?? {},
          ai: raw.ai ?? { status: 'pending' },
          decisionNote: raw.decisionNote,
          decidedBy: raw.decidedByUid ?? raw.decidedBy,
          decidedAt: raw.decidedAt?.toMillis?.() ?? raw.decidedAt ?? null,
        } as PermissionRequestItem;
      });

      const enriched = await Promise.all(records.map(async (record) => {
        if (record.practitionerName && record.practitionerNim) return record;
        const profile = await resolvePractitionerProfile(record.practitionerId, record.sessionId);
        return {
          ...record,
          practitionerName: record.practitionerName || profile.name,
          practitionerNim: record.practitionerNim || profile.nim,
        };
      }));
      results.set(index, enriched);
      cacheStates.set(index, snapshot.metadata.fromCache);
      emit();
    },
    onError,
  ));
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
}

export function subscribeAssistantPermissionRequests(
  uid: string,
  onData: (permissions: PermissionRequestItem[], fromCache: boolean) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  let active = true;
  let sessionUnsubscribe: Unsubscribe | null = null;
  let permissionUnsubscribes: Unsubscribe[] = [];
  let previousIds = '';
  let sessionsFromCache = false;
  const results = new Map<number, PermissionRequestItem[]>();
  const cacheStates = new Map<number, boolean>();

  const stopPermissions = () => {
    permissionUnsubscribes.forEach((unsubscribe) => unsubscribe());
    permissionUnsubscribes = [];
    results.clear();
    cacheStates.clear();
  };
  sessionUnsubscribe = subscribeAssistantSessions(uid, (sessions, fromCache) => {
    sessionsFromCache = fromCache;
    const ids = sessions.map((session) => session.id);
    const key = ids.slice().sort().join(',');
    if (!active) return;
    if (key === previousIds) {
      if (results.size > 0) {
        onData(
          Array.from(results.values()).flat().sort((a, b) => Number(b.createdAt) - Number(a.createdAt)),
          sessionsFromCache || Array.from(cacheStates.values()).some(Boolean),
        );
      }
      return;
    }
    previousIds = key;
    stopPermissions();
    if (ids.length === 0) {
      onData([], sessionsFromCache);
      return;
    }

    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
    permissionUnsubscribes = chunks.map((chunk, index) => subscribePermissionRequests(
      chunk,
      (items, fromCache) => {
        if (!active) return;
        results.set(index, items);
        cacheStates.set(index, fromCache);
        onData(
          Array.from(results.values()).flat().sort((a, b) => Number(b.createdAt) - Number(a.createdAt)),
          sessionsFromCache || Array.from(cacheStates.values()).some(Boolean),
        );
      },
      onError,
    ));
  }, onError);

  return () => {
    active = false;
    sessionUnsubscribe?.();
    stopPermissions();
  };
}

export async function processPendingPermissionAi(
  requests: Pick<PermissionRequestItem, 'id' | 'reason' | 'ai'>[],
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !db) throw new Error('Autentikasi Firebase diperlukan.');
  const pending = requests.filter((item) => item.ai.status === 'pending');

  await Promise.all(pending.map(async (item) => {
    if (aiInFlight.has(item.id)) return;
    aiInFlight.add(item.id);
    try {
      const result = await classifyReason(item.reason);
      await updateDoc(doc(db, 'permissionRequests', item.id), { ai: result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Analisis alasan izin gagal.';
      await updateDoc(doc(db, 'permissionRequests', item.id), {
        ai: { status: 'failed', error: message },
      });
    } finally {
      aiInFlight.delete(item.id);
    }
  }));
}

export async function decidePermissionRequest(
  id: string,
  decision: 'approved' | 'rejected',
  decisionNote: string = ''
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !db) throw new Error('Autentikasi Firebase diperlukan.');

  const ref = doc(db, 'permissionRequests', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Dokumen pengajuan izin tidak ditemukan.');
  const current = snap.data();
  if (current.status !== 'pending') throw new Error('Pengajuan izin ini sudah diputuskan sebelumnya.');
  const sessionSnap = await getDoc(doc(db, 'sessions', String(current.sessionId ?? '')));
  if (!sessionSnap.exists()) throw new Error('Sesi untuk pengajuan izin ini tidak ditemukan.');
  const session = sessionSnap.data();
  if (session.assistantId !== user.uid) {
    throw new Error('Kamu bukan Asprak penanggung jawab sesi ini.');
  }
  const placement = await getDoc(doc(db, 'labAssignments', `${session.courseId}_asprak_${user.uid}`));
  if (placement.data()?.labId !== session.labId) throw new Error('Kamu sudah tidak ditempatkan di laboratorium sesi ini.');

  await updateDoc(ref, {
    status: decision,
    decidedBy: user.uid,
    decidedByUid: user.uid,
    decidedAt: serverTimestamp(),
    decisionNote: decisionNote.trim(),
  });
}
