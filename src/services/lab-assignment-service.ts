import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import {
  backendRequiredError,
  callBackendJson,
  isBackendUnavailableError,
} from '@/services/backend-client';
import { lookupPlacementProfiles } from '@/services/profile-directory';
import type {
  MovePlacementInput,
  PlacementDraftInput,
  PlacementRole,
} from '@/types/lab-assignment';

export type MatchedAccount = {
  uid: string;
  name: string;
  email: string;
  nim?: string;
};

export type CourseClassItem = {
  id: string;
  courseId: string;
  name: string;
};

export function buildAssignmentId(courseId: string, role: PlacementRole, uid: string): string {
  return `${courseId.trim()}_${role}_${uid.trim()}`;
}

export async function fetchCourseClasses(courseId: string): Promise<CourseClassItem[]> {
  if (!courseId) return [];
  const snap = await getDocs(query(collection(db, 'classes'), where('courseId', '==', courseId)));
  return snap.docs
    .map((d) => ({
      id: d.id,
      courseId: String(d.data().courseId ?? courseId),
      name: String(d.data().name ?? d.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolvePlacementAccount(
  courseId: string,
  role: PlacementRole,
  identifier: string,
): Promise<MatchedAccount> {
  const matches = await lookupPlacementProfiles(courseId, role, [identifier]);
  if (!matches.length) throw new Error(role === 'asprak' ? 'Akun Asprak yang disetujui tidak ditemukan.' : 'Akun praktikan dengan NIM tersebut tidak ditemukan.');
  if (matches.length > 1) throw new Error('Identitas cocok dengan beberapa akun. Hubungi pengelola.');
  const account = matches[0];
  return { ...account, email: account.email ?? '' };
}

export type PlacementSaveResult = {
  saved: number;
  skipped: number;
  errors: { index: number; message: string }[];
};

async function saveLabAssignmentsDirect(items: PlacementDraftInput[]): Promise<PlacementSaveResult> {
  const result: PlacementSaveResult = { saved: 0, skipped: 0, errors: [] };
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const id = buildAssignmentId(item.courseId, item.role, item.uid);
    const ref = doc(db, 'labAssignments', id);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        const prev = existing.data();
        const sameLab = prev.labId === item.labId;
        const sameClass = item.role === 'asprak' || (prev.classId ?? '') === (item.classId ?? '');
        if (sameLab && sameClass) {
          result.skipped += 1;
        } else {
          result.errors.push({
            index,
            message: 'Akun sudah punya penempatan lain. Gunakan menu pindah agar perubahan tercatat.',
          });
        }
        continue;
      }
      await setDoc(ref, {
        uid: item.uid,
        role: item.role,
        courseId: item.courseId,
        labId: item.labId,
        ...(item.role === 'praktikan' && item.classId ? { classId: item.classId } : {}),
        effectiveAt: serverTimestamp(),
      });
      result.saved += 1;
    } catch (error) {
      if ((error as { code?: string })?.code === 'permission-denied') {
        throw backendRequiredError('menyimpan penempatan');
      }
      result.errors.push({
        index,
        message: error instanceof Error ? error.message : 'Gagal menyimpan penempatan.',
      });
    }
  }
  return result;
}

export async function saveLabAssignments(items: PlacementDraftInput[]): Promise<PlacementSaveResult> {
  const result: PlacementSaveResult = { saved: 0, skipped: 0, errors: [] };
  for (let offset = 0; offset < items.length; offset += 100) {
    try {
      const batch = await callBackendJson<PlacementSaveResult>('/api/placements/save', {
        method: 'POST', body: { items: items.slice(offset, offset + 100) }, timeoutMs: 45_000,
      });
      result.saved += batch.saved;
      result.skipped += batch.skipped;
      result.errors.push(...batch.errors.map(({ index, message }) => ({ index: offset + index, message })));
    } catch (error) {
      if (offset === 0 && isBackendUnavailableError(error)) {
        return saveLabAssignmentsDirect(items);
      }
      if (offset === 0) throw error;
      const message = error instanceof Error ? error.message : 'Koneksi terputus saat menyimpan penempatan.';
      result.errors.push(...items.slice(offset).map((_, index) => ({ index: offset + index, message })));
      break;
    }
  }
  return result;
}

export async function moveLabAssignment(input: MovePlacementInput): Promise<void> {
  try {
    await callBackendJson('/api/placements/move', { method: 'POST', body: input });
  } catch (error) {
    if (!isBackendUnavailableError(error)) throw error;
    const actorUid = auth.currentUser?.uid;
    if (!actorUid) throw new Error('Autentikasi diperlukan untuk memindahkan penempatan.');
    const assignmentRef = doc(db, 'labAssignments', input.assignmentId);
    const moveRef = doc(collection(db, 'assignmentMoves'));
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(assignmentRef);
        if (!snap.exists()) throw new Error('Data penempatan tidak ditemukan.');
        const current = snap.data();
        const nextClassId = current.role === 'praktikan' ? (input.toClassId ?? current.classId) : undefined;
        tx.update(assignmentRef, {
          labId: input.toLabId,
          ...(nextClassId ? { classId: nextClassId } : {}),
          effectiveAt: serverTimestamp(),
        });
        tx.set(moveRef, {
          uid: current.uid,
          role: current.role,
          courseId: current.courseId,
          fromLabId: current.labId,
          toLabId: input.toLabId,
          ...(current.classId ? { fromClassId: current.classId } : {}),
          ...(nextClassId ? { toClassId: nextClassId } : {}),
          ...(input.reason ? { reason: input.reason } : {}),
          movedBy: actorUid,
          movedAt: serverTimestamp(),
        });
      });
    } catch (fbError) {
      if ((fbError as { code?: string })?.code === 'permission-denied') {
        throw backendRequiredError('memindahkan penempatan');
      }
      throw fbError;
    }
  }
}
