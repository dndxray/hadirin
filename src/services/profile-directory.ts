import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';

import { db } from '@/lib/firebase';
import { hasRole } from '@/utils/roles';
import {
  backendRequiredError,
  callBackendJson,
  isBackendUnavailableError,
} from './backend-client';

export type RelatedProfile = {
  uid: string;
  name: string;
  nim: string;
  email?: string;
  avatarId?: string;
  avatarColor?: string;
};

function mapProfile(uid: string, data: Record<string, any>, includeEmail = false): RelatedProfile {
  return {
    uid,
    name: String(data.name ?? 'Pengguna'),
    nim: String(data.nim ?? ''),
    ...(includeEmail ? { email: String(data.email ?? '') } : {}),
    ...(typeof data.avatarId === 'string' ? { avatarId: data.avatarId } : {}),
    ...(typeof data.avatarColor === 'string' ? { avatarColor: data.avatarColor } : {}),
  };
}

function isPermissionDenied(error: unknown): boolean {
  return (error as { code?: string })?.code === 'permission-denied';
}

export async function lookupPlacementProfiles(
  courseId: string,
  role: 'praktikan' | 'asprak',
  identifiers: string[],
) {
  const lookups = [
    ...new Set(
      identifiers
        .map((value) => (role === 'praktikan' ? value.trim().toUpperCase() : value.trim().toLowerCase()))
        .filter(Boolean),
    ),
  ];
  if (lookups.length === 0) return [];

  const profiles: RelatedProfile[] = [];
  for (let offset = 0; offset < lookups.length; offset += 200) {
    const chunk = lookups.slice(offset, offset + 200);
    try {
      const result = await callBackendJson<{ profiles: RelatedProfile[] }>('/api/placements/lookup', {
        method: 'POST',
        body: { courseId, role, identifiers: chunk },
      });
      profiles.push(...result.profiles);
    } catch (error) {
      if (offset > 0 || !isBackendUnavailableError(error)) throw error;
      try {
        const field = role === 'praktikan' ? 'nim' : 'email';
        for (let i = 0; i < lookups.length; i += 30) {
          const snap = await getDocs(query(collection(db, 'users'), where(field, 'in', lookups.slice(i, i + 30))));
          snap.docs.forEach((d) => {
            const data = d.data();
            const roleOk =
              role === 'praktikan'
                ? hasRole(data, 'praktikan')
                : data.approvalStatus === 'approved' && (hasRole(data, 'asprak') || hasRole(data, 'asisten'));
            if (roleOk) profiles.push(mapProfile(d.id, data, true));
          });
        }
        return profiles;
      } catch (fbError) {
        if (isPermissionDenied(fbError)) throw backendRequiredError('mencari akun penempatan');
        throw fbError;
      }
    }
  }
  return profiles;
}

export async function readProfiles(
  queryParams:
    | { courseId: string; uids: string[] }
    | { sessionId: string; uids: string[] }
    | { billIds: string[] },
) {
  const ids = [...new Set('billIds' in queryParams ? queryParams.billIds : queryParams.uids)].filter(Boolean);
  if (ids.length === 0) return [];

  const profiles: RelatedProfile[] = [];
  for (let offset = 0; offset < ids.length; offset += 120) {
    const chunk = ids.slice(offset, offset + 120);
    const body = 'billIds' in queryParams ? { billIds: chunk } : { ...queryParams, uids: chunk };
    try {
      const result = await callBackendJson<{ profiles: RelatedProfile[] }>('/api/profiles/related', {
        method: 'POST',
        body,
      });
      profiles.push(...result.profiles);
    } catch (error) {
      if (offset > 0 || !isBackendUnavailableError(error)) throw error;
      try {
        let targetUids = ids;
        const includeEmail = 'courseId' in queryParams || 'billIds' in queryParams;
        if ('billIds' in queryParams) {
          const bills = await Promise.all(ids.map((id) => getDoc(doc(db, 'fineBills', id))));
          targetUids = [
            ...new Set(
              bills
                .map((b) => (b.exists() ? String(b.data().practitionerId ?? '') : ''))
                .filter(Boolean),
            ),
          ];
        }
        if (targetUids.length === 0) return [];
        let deniedCount = 0;
        const snaps = await Promise.all(
          targetUids.map((uid) =>
            getDoc(doc(db, 'users', uid)).catch((e) => {
              if (isPermissionDenied(e)) deniedCount += 1;
              return null;
            }),
          ),
        );
        if (deniedCount === targetUids.length) {
          throw backendRequiredError('memuat profil peserta');
        }
        snaps.forEach((snap) => {
          if (snap?.exists()) profiles.push(mapProfile(snap.id, snap.data(), includeEmail));
        });
        return profiles;
      } catch (fbError) {
        if (isPermissionDenied(fbError)) throw backendRequiredError('memuat profil peserta');
        throw fbError;
      }
    }
  }
  return profiles;
}
