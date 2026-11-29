import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import { findPractitionerByNim } from '@/services/enrollment-service';
import type {
  MovePlacementInput,
  PlacementDraftInput,
  PlacementRole,
} from '@/types/lab-assignment';
import { hasRole } from '@/utils/roles';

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

export async function findAsprakByEmail(rawEmail: string): Promise<MatchedAccount> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Format email asprak tidak valid.');
  }
  if (!auth.currentUser) throw new Error('Silakan login terlebih dahulu.');

  const snap = await getDocs(query(collection(db, 'users'), where('email', '==', email)));
  const matches = snap.docs.filter((d) => hasRole(d.data(), 'asprak'));

  if (!matches.length) {
    throw new Error(`Akun asprak dengan email "${email}" tidak ditemukan.`);
  }
  if (matches.length > 1) {
    throw new Error(`Email "${email}" terdaftar pada lebih dari satu akun.`);
  }

  const account = matches[0];
  return {
    uid: account.id,
    name: String(account.data().name || 'Asprak'),
    email: String(account.data().email || email),
    ...(typeof account.data().nim === 'string' ? { nim: account.data().nim } : {}),
  };
}

export async function resolvePlacementAccount(
  role: PlacementRole,
  identifier: string,
): Promise<MatchedAccount> {
  if (role === 'praktikan') {
    const practitioner = await findPractitionerByNim(identifier);
    return {
      uid: practitioner.uid,
      name: practitioner.name,
      email: practitioner.email,
      nim: practitioner.nim,
    };
  }
  return findAsprakByEmail(identifier);
}

export async function saveLabAssignments(items: PlacementDraftInput[]): Promise<number> {
  if (!auth.currentUser) throw new Error('Sesi login berakhir. Masuk kembali.');
  if (items.length === 0) return 0;

  const CHUNK_SIZE = 400;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      if (!item.courseId || !item.labId || !item.uid) {
        throw new Error('Data penempatan tidak lengkap (mata kuliah, lab, dan akun wajib diisi).');
      }
      if (item.role === 'praktikan' && !item.classId?.trim()) {
        throw new Error('Kelas wajib dipilih untuk penempatan praktikan.');
      }

      const assignmentId = buildAssignmentId(item.courseId, item.role, item.uid);
      const ref = doc(db, 'labAssignments', assignmentId);

      batch.set(ref, {
        uid: item.uid,
        role: item.role,
        courseId: item.courseId,
        ...(item.role === 'praktikan' && item.classId ? { classId: item.classId.trim() } : {}),
        labId: item.labId,
        effectiveAt: serverTimestamp(),
      });
    }

    await batch.commit();
  }

  return items.length;
}

export async function moveLabAssignment(input: MovePlacementInput): Promise<void> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Sesi login berakhir. Masuk kembali.');

  await runTransaction(db, async (tx) => {
    const assignmentRef = doc(db, 'labAssignments', input.assignmentId);
    const snap = await tx.get(assignmentRef);

    if (!snap.exists()) {
      throw new Error('Data penempatan tidak ditemukan atau sudah dihapus.');
    }

    const current = snap.data();
    const fromLabId = String(current.labId ?? '');
    const fromClassId = typeof current.classId === 'string' ? current.classId : undefined;
    const nextClassId =
      current.role === 'praktikan'
        ? (input.toClassId?.trim() || fromClassId)
        : undefined;

    if (fromLabId === input.toLabId && fromClassId === nextClassId) {
      throw new Error('Lab dan kelas tujuan sama dengan penempatan saat ini.');
    }

    tx.update(assignmentRef, {
      labId: input.toLabId,
      ...(nextClassId ? { classId: nextClassId } : {}),
      effectiveAt: serverTimestamp(),
    });

    const moveRef = doc(collection(db, 'assignmentMoves'));
    tx.set(moveRef, {
      assignmentId: input.assignmentId,
      uid: String(current.uid ?? ''),
      role: String(current.role ?? ''),
      courseId: String(current.courseId ?? ''),
      fromLabId,
      toLabId: input.toLabId,
      ...(fromClassId ? { fromClassId } : {}),
      ...(nextClassId ? { toClassId: nextClassId } : {}),
      movedBy: actorUid,
      movedAt: serverTimestamp(),
      ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    });
  });
}