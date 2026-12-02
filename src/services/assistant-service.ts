import {
  Timestamp,
  addDoc,
  collection,
  doc,
  documentId,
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
import { MAX_LAB_RADIUS_METERS, readLab } from '@/utils/attendance-location';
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

// Jadwal sesi disimpan sebagai Timestamp supaya Firestore Rules bisa
// membandingkannya dengan waktu server (presensi di luar jam ditolak server).
function scheduleFields(data: Record<string, any>) {
  const schedule = getSessionSchedule(data);
  return schedule
    ? {
        opensAt: Timestamp.fromDate(schedule.start),
        closesAt: Timestamp.fromDate(schedule.end),
        scheduledStartAt: Timestamp.fromDate(schedule.start),
        scheduledEndAt: Timestamp.fromDate(schedule.end),
      }
    : {};
}

async function assertAssignedAssistant(uid: string, courseId?: string, labId?: string) {
  if (!courseId || !labId) {
    throw new Error('Mata kuliah dan laboratorium sesi wajib dipilih.');
  }

  const [userSnap, assignmentsSnap, labSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(query(
      collection(db, 'labAssignments'),
      where('uid', '==', uid),
      where('role', 'in', ['asprak', 'asisten']),
      where('courseId', '==', courseId),
      where('labId', '==', labId),
    )),
    getDoc(doc(db, 'labs', labId)),
  ]);

  if (!userSnap.exists() || (!hasRole(userSnap.data(), 'asprak') && !hasRole(userSnap.data(), 'asisten'))) {
    throw new Error('Hanya Asprak yang dapat mengelola sesi.');
  }
  if (assignmentsSnap.empty) {
    throw new Error('Laboratorium ini tidak termasuk penempatan Asprak akunmu.');
  }
  if (!labSnap.exists()) throw new Error('Laboratorium sesi tidak ditemukan.');

  const labData = labSnap.data();
  const lab = readLab(labSnap.id, labData);
  if (lab.courseId !== courseId) {
    throw new Error('Laboratorium tidak sesuai dengan mata kuliah sesi.');
  }
  if (!Number.isInteger(lab.graceMinutes) || lab.graceMinutes < 0) {
    throw new Error('Grace period laboratorium belum valid. Hubungi Aslab.');
  }
  if (lab.radiusMeters < 1 || lab.radiusMeters > MAX_LAB_RADIUS_METERS) {
    throw new Error('Radius laboratorium belum valid. Hubungi Aslab.');
  }

  return lab;
}

const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const QR_TOKEN_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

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
  uid: string
): Promise<{ name: string; nim: string }> {
  if (userProfileCache.has(uid)) {
    return userProfileCache.get(uid)!;
  }

  if (!db) {
    const fallback = { name: `Praktikan (${uid.slice(0, 5)})`, nim: uid.slice(0, 8) };
    userProfileCache.set(uid, fallback);
    return fallback;
  }

  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      const name = data.name || 'Praktikan';
      const nim = data.nim || 'Belum diisi';

      const profile = { name, nim };
      if (data.nim) userProfileCache.set(uid, profile);
      return profile;
    }
  } catch {}

  const defaultProfile = { name: 'Praktikan', nim: uid.slice(0, 8) };
  userProfileCache.set(uid, defaultProfile);
  return defaultProfile;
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

export async function createSession(
  input: SessionInput,
  assistantName: string = 'Asisten'
): Promise<string> {
  const user = auth?.currentUser;
  if (!user || !db) {
    throw new Error('Autentikasi Firebase diperlukan untuk membuat sesi.');
  }

  let dateTimestamp: Timestamp;
  if (input.dateTimestamp instanceof Timestamp) {
    dateTimestamp = input.dateTimestamp;
  } else if (input.date instanceof Timestamp) {
    dateTimestamp = input.date;
  } else if (input.date instanceof Date) {
    dateTimestamp = Timestamp.fromDate(input.date);
  } else if (typeof input.date === 'string' && input.date.trim() && !isNaN(Date.parse(input.date))) {
    dateTimestamp = Timestamp.fromDate(new Date(input.date));
  } else {
    dateTimestamp = Timestamp.fromDate(new Date());
  }

  try {
    const courseId = input.courseId || input.courseCode?.toLowerCase();
    const lab = await assertAssignedAssistant(user.uid, courseId, input.labId);
    const schedule = getSessionSchedule({ ...input, dateTimestamp });
    if (!schedule || schedule.start <= new Date()) {
      throw new Error('Sesi harus dijadwalkan pada waktu mendatang.');
    }

    const docRef = await addDoc(collection(db, 'sessions'), {
      courseName: input.courseName.trim(),
      courseCode: input.courseCode?.trim() || '',
      courseId,
      classId: input.classId || '',
      className: input.className.trim(),
      dateLabel: input.dateLabel.trim(),
      timeRange: input.timeRange.trim(),
      room: input.room.trim(),
      description: input.description?.trim() || '',
      assistantName: assistantName || 'Asisten',
      assistantId: user.uid,
      status: 'upcoming',
      participantIds: [],
      date: dateTimestamp,
      dateTimestamp: dateTimestamp,
      startTime: input.startTime?.trim() || '',
      endTime: input.endTime?.trim() || '',
      ...scheduleFields({ ...input, dateTimestamp }),
      qrToken: generateQrToken(),
      labId: lab.id,
      createdAt: serverTimestamp(),
    });

    return docRef.id;
  } catch (err: any) {
    if (err?.code === 'permission-denied') {
      throw new Error('Izin ditolak (permission-denied).');
    }
    throw new Error(err?.message || 'Gagal menyimpan sesi ke Firestore.');
  }
}

export async function updateSession(
  sessionId: string,
  input: Partial<SessionInput>
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !db) {
    throw new Error('Autentikasi Firebase diperlukan untuk mengubah sesi.');
  }

  const sessionRef = doc(db, 'sessions', sessionId);
  const snap = await getDoc(sessionRef);

  if (!snap.exists()) {
    throw new Error('Sesi praktikum tidak ditemukan.');
  }

  const current = snap.data();
  if (current.assistantId !== user.uid) {
    throw new Error('Kamu bukan Asprak penanggung jawab sesi ini.');
  }
  if (normalizeSessionStatus(current.status) !== 'upcoming' || getSessionStatus(current) !== 'upcoming') {
    throw new Error('Hanya sesi yang belum dimulai yang dapat diubah.');
  }

  const courseId = input.courseId ?? current.courseId;
  const labId = input.labId ?? current.labId;
  const lab = await assertAssignedAssistant(user.uid, courseId, labId);
  const updatePayload: Record<string, any> = {
    updatedAt: serverTimestamp(),
    updatedByUid: user.uid,
    courseId,
    labId: lab.id,
  };

  if (input.courseName !== undefined) updatePayload.courseName = input.courseName.trim();
  if (input.courseCode !== undefined) updatePayload.courseCode = input.courseCode.trim();
  if (input.courseId !== undefined) updatePayload.courseId = input.courseId;
  if (input.className !== undefined) updatePayload.className = input.className.trim();
  if (input.dateLabel !== undefined) updatePayload.dateLabel = input.dateLabel.trim();
  if (input.timeRange !== undefined) updatePayload.timeRange = input.timeRange.trim();
  if (input.room !== undefined) updatePayload.room = input.room.trim();
  if (input.description !== undefined) updatePayload.description = input.description.trim();
  if (input.startTime !== undefined) updatePayload.startTime = input.startTime.trim();
  if (input.endTime !== undefined) updatePayload.endTime = input.endTime.trim();
  if (input.classId !== undefined) {
    updatePayload.classId = input.classId;
  }

  if (input.date !== undefined || input.dateTimestamp !== undefined) {
    let dateTs: Timestamp;
    if (input.dateTimestamp instanceof Timestamp) dateTs = input.dateTimestamp;
    else if (input.date instanceof Timestamp) dateTs = input.date;
    else if (input.date instanceof Date) dateTs = Timestamp.fromDate(input.date);
    else if (typeof input.date === 'string' && !isNaN(Date.parse(input.date))) dateTs = Timestamp.fromDate(new Date(input.date));
    else dateTs = Timestamp.fromDate(new Date());
    updatePayload.date = dateTs;
    updatePayload.dateTimestamp = dateTs;
  }

  Object.assign(updatePayload, scheduleFields({ ...current, ...updatePayload }));

  try {
    await updateDoc(sessionRef, updatePayload);
  } catch (err: any) {
    throw new Error(err?.message || 'Gagal memperbarui sesi.');
  }
}

// FIX: Saat sesi dibuka, tarik peserta terbaru dari labAssignments
export async function setSessionStatus(
  sessionId: string,
  newStatus: 'open' | 'closed'
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !db) throw new Error('Autentikasi Firebase diperlukan.');

  const sessionRef = doc(db, 'sessions', sessionId);
  const snap = await getDoc(sessionRef);

  if (!snap.exists()) throw new Error('Sesi praktikum tidak ditemukan di server.');

  const sessionData = snap.data();
  if (newStatus === 'open') {
    if (normalizeSessionStatus(sessionData.status) !== 'upcoming') {
      throw new Error('Hanya sesi yang belum dibuka yang dapat dimulai.');
    }
    const schedule = getSessionSchedule(sessionData);
    if (!schedule) throw new Error('Jadwal sesi belum lengkap dan tidak dapat dibuka.');
    const lab = await assertAssignedAssistant(user.uid, sessionData.courseId, sessionData.labId);
    if (!sessionData.classId) throw new Error('Kelas sesi belum ditentukan.');
    // Saat sesi dibuka, ambil peserta dari penempatan dengan mata kuliah, kelas, dan lab yang sama.
    const assignmentsSnap = await getDocs(query(
      collection(db, 'labAssignments'),
      where('role', '==', 'praktikan'),
      where('courseId', '==', sessionData.courseId),
      where('classId', '==', sessionData.classId),
      where('labId', '==', sessionData.labId),
    ));
    const participantIds = Array.from(new Set(assignmentsSnap.docs
      .map((item) => item.data().uid)
      .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)));
    if (participantIds.length === 0) {
      throw new Error('Belum ada praktikan yang ditempatkan pada kelas dan laboratorium ini.');
    }

    const participantSnapshots: {
      uid: string;
      name: string;
      nim: string;
      avatarId?: string;
      avatarColor?: string;
    }[] = [];
    for (let i = 0; i < participantIds.length; i += 30) {
      const chunk = participantIds.slice(i, i + 30);
      const usersSnap = await getDocs(query(
        collection(db, 'users'),
        where(documentId(), 'in', chunk),
      ));
      participantSnapshots.push(...usersSnap.docs.map((participant) => {
        const data = participant.data();
        if (!hasRole(data, 'praktikan')) {
          throw new Error('Penempatan memuat akun yang bukan praktikan. Hubungi Aslab.');
        }
        return {
          uid: participant.id,
          name: String(data.name ?? 'Praktikan'),
          nim: String(data.nim ?? '-'),
          ...(typeof data.avatarId === 'string' ? { avatarId: data.avatarId } : {}),
          ...(typeof data.avatarColor === 'string' ? { avatarColor: data.avatarColor } : {}),
        };
      }));
    }
    if (participantSnapshots.length !== participantIds.length) {
      throw new Error('Ada akun praktikan pada penempatan yang tidak dapat ditemukan.');
    }
    // Simpan UID peserta untuk listener praktikan dan salin rincian peserta ke sesi.
    try {
      await updateDoc(sessionRef, {
        status: newStatus,
        participantIds: participantSnapshots.map((participant) => participant.uid),
        participantSnapshots,
        openedAt: serverTimestamp(),
        openedByUid: user.uid,
        scheduledStartAt: Timestamp.fromDate(schedule.start),
        scheduledEndAt: Timestamp.fromDate(schedule.end),
        attendanceRadiusMeters: lab.radiusMeters,
        graceMinutes: lab.graceMinutes,
        labSnapshot: {
          id: lab.id,
          courseId: lab.courseId,
          name: lab.name,
          locationLabel: lab.locationLabel ?? '',
          latitude: lab.latitude,
          longitude: lab.longitude,
          radiusMeters: lab.radiusMeters,
          graceMinutes: lab.graceMinutes,
        },
        updatedAt: serverTimestamp(),
      });
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        throw new Error('Server menolak membuka sesi. Pastikan waktu server sudah masuk jadwal dan sesi belum berakhir, lalu coba lagi.');
      }
      throw error;
    }
    return;
  }

  if (
    sessionData.assistantId !== user.uid ||
    normalizeSessionStatus(sessionData.status) !== 'open'
  ) {
    throw new Error('Sesi ini tidak sedang berjalan sebagai tanggung jawabmu.');
  }
  try {
    await updateDoc(sessionRef, {
      status: 'closed',
      closedAt: serverTimestamp(),
      closedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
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
          const profile = await resolvePractitionerProfile(rec.practitionerId);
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
        const profile = await resolvePractitionerProfile(record.practitionerId);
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
  await assertAssignedAssistant(user.uid, session.courseId, session.labId);

  await updateDoc(ref, {
    status: decision,
    decidedBy: user.uid,
    decidedByUid: user.uid,
    decidedAt: serverTimestamp(),
    decisionNote: decisionNote.trim(),
  });
}