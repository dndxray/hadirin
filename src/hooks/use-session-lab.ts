import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

import { db } from '@/lib/firebase';
import type { Lab } from '@/types/sprint-three';
import { isDocumentId, readLab } from '@/utils/attendance-location';
import { firebaseErrorMessage } from '@/utils/firebase-error';

type LabState = { id?: string; lab: Lab | null; loading: boolean; error: string | null; fromCache: boolean };
// Pakai salinan lab pada sesi jika ada. Untuk sesi tanpa salinan, dengarkan dokumen lab.
export function useSessionLab(id?: string, snapshot?: Lab) {
  const [state, setState] = useState<LabState>({ lab: null, loading: true, error: null, fromCache: false });
  const [revision, setRevision] = useState(0);
  const snapshotState = useMemo<LabState | null>(() => {
    if (!isDocumentId(id) || !snapshot) return null;
    try {
      return {
        id,
        lab: readLab(id, {
          courseId: snapshot.courseId,
          name: snapshot.name,
          locationLabel: snapshot.locationLabel,
          latitude: snapshot.latitude,
          longitude: snapshot.longitude,
          radiusMeters: snapshot.radiusMeters,
          graceMinutes: snapshot.graceMinutes,
        }),
        loading: false,
        error: null,
        fromCache: false,
      };
    } catch (error) {
      return {
        id,
        lab: null,
        loading: false,
        error: (error as Error).message,
        fromCache: false,
      };
    }
  }, [id, snapshot]);

  useEffect(() => {
    if (snapshotState) return;
    if (!isDocumentId(id)) return;
    return onSnapshot(doc(db, 'labs', id), { includeMetadataChanges: true }, (snapshot) => {
      try {
        if (!snapshot.exists()) throw new Error('Laboratorium sesi tidak ditemukan. Hubungi asisten.');
        setState({ id, lab: readLab(id, snapshot.data()), loading: false, error: null, fromCache: snapshot.metadata.fromCache });
      } catch (error) {
        setState({ id, lab: null, loading: false, error: (error as Error).message, fromCache: false });
      }
    }, (error) => setState({ id, lab: null, loading: false,
      error: error.code === 'permission-denied'
        ? 'Akses laboratorium ditolak. Minta PM memeriksa Rules lab Sprint 3 pada project Firebase aplikasi.'
        : `Gagal memuat laboratorium. ${firebaseErrorMessage(error)}`, fromCache: false }));
  }, [id, revision, snapshotState]);
  const current: LabState = !isDocumentId(id)
    ? { lab: null, loading: false, error: 'Laboratorium sesi belum diatur. Hubungi asisten.', fromCache: false }
    : snapshotState ?? (state.id === id ? state : { lab: null, loading: true, error: null, fromCache: false });
  return { ...current, retry: () => setRevision(value => value + 1) };
}
