import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';
import {
  backendRequiredError,
  callBackendJson,
  isBackendUnavailableError,
} from '@/services/backend-client';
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

export async function deleteLab(id: string): Promise<void> {
  try {
    await callBackendJson('/api/labs/delete', { method: 'POST', body: { labId: id } });
  } catch (error) {
    if (!isBackendUnavailableError(error)) throw error;
    try {
      const labRef = doc(db, 'labs', id);
      const labSnap = await getDoc(labRef);
      if (!labSnap.exists()) return;
      const courseId = String(labSnap.data().courseId ?? '');
      if (courseId) {
        const [sessSnap, assignSnap] = await Promise.all([
          getDocs(query(collection(db, 'sessions'), where('courseId', '==', courseId), where('labId', '==', id), limit(1))),
          getDocs(query(collection(db, 'labAssignments'), where('courseId', '==', courseId), where('labId', '==', id), limit(1))),
        ]);
        if (!sessSnap.empty || !assignSnap.empty) {
          throw new Error('Laboratorium masih dirujuk oleh sesi atau penempatan.');
        }
      }
      await deleteDoc(labRef);
    } catch (fbError) {
      if ((fbError as { code?: string })?.code === 'permission-denied') {
        throw backendRequiredError('menghapus laboratorium');
      }
      throw fbError;
    }
  }
}
