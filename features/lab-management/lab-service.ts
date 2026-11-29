import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';
import type { Lab } from '@/types/lab'; // Ubah import ke file tipe yang baru
import { readLab } from '@/utils/attendance-location';

import type { LabInput } from './lab-validation';

type SubscribeHandlers = {
  onData: (labs: Lab[], fromServer: boolean) => void;
  onError: (error: unknown) => void;
};

export function subscribeLabs({ onData, onError }: SubscribeHandlers): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'labs')),
    { includeMetadataChanges: true },
    (snapshot) => {
      const labs: Lab[] = [];
      snapshot.docs.forEach((d) => {
        try {
          labs.push(readLab(d.id, d.data()));
        } catch {
          // Dokumen yang isinya tidak lengkap atau tidak valid dilewati.
        }
      });
      labs.sort((a, b) => a.name.localeCompare(b.name));
      onData(labs, !snapshot.metadata.fromCache);
    },
    onError,
  );
}

// Tambahkan field baru ke payload
function toPayload(input: LabInput) {
  return {
    courseId: input.courseId,
    name: input.name,
    locationLabel: input.locationLabel || '',
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: input.radiusMeters,
    graceMinutes: input.graceMinutes,
  };
}

export async function createLab(input: LabInput): Promise<string> {
  const ref = await addDoc(collection(db, 'labs'), toPayload(input));
  return ref.id;
}

export async function updateLab(id: string, input: LabInput): Promise<void> {
  await updateDoc(doc(db, 'labs', id), toPayload(input));
}

// PROTEKSI HAPUS LAB (SRS-39)
export async function isLabInUse(id: string): Promise<boolean> {
  // 1. Cek apakah lab dipakai di sesi (sessions)
  const sessionSnap = await getDocs(
    query(collection(db, 'sessions'), where('labId', '==', id), limit(1)),
  );
  if (!sessionSnap.empty) return true;

  // 2. Cek apakah lab dipakai di penempatan (labAssignments)
  const assignmentSnap = await getDocs(
    query(collection(db, 'labAssignments'), where('labId', '==', id), limit(1)),
  );
  if (!assignmentSnap.empty) return true;

  return false;
}

export async function deleteLab(id: string): Promise<void> {
  const inUse = await isLabInUse(id);
  if (inUse) {
    throw new Error(
      'Lab tidak bisa dihapus karena masih digunakan di jadwal sesi atau penempatan praktikan/asprak. Pindahkan atau hapus data terkait terlebih dahulu.'
    );
  }
  await deleteDoc(doc(db, 'labs', id));
}