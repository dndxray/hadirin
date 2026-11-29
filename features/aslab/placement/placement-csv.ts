import { collection, getDocs } from 'firebase/firestore';

import { db } from '@/lib/firebase';
import type {
  EnrichedLabAssignment,
  PlacementPreviewRow,
  PlacementRole,
} from '@/types/lab-assignment';
import { hasRole } from '@/utils/roles';

export type RawPlacementCsvRow = {
  rowNumber: number;
  identifier: string;
  name: string;
  email: string;
  edited?: boolean;
};

export type UserLookupDirectory = {
  byNim: Map<string, { uid: string; name: string; email: string; duplicate?: boolean }>;
  byEmail: Map<string, { uid: string; name: string; email: string; duplicate?: boolean }>;
};

function parseCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.length > 0));
}

export function parsePlacementCsv(text: string, role: PlacementRole): RawPlacementCsvRow[] {
  const table = parseCsvLines(text);
  if (table.length < 2) {
    throw new Error('File CSV kosong atau hanya berisi header.');
  }

  const headers = table[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const nimIdx = headers.indexOf('nim');
  const emailIdx = headers.indexOf('email');
  const nameIdx = headers.findIndex((h) => h === 'nama' || h === 'name');

  if (role === 'praktikan' && nimIdx === -1) {
    throw new Error('Header CSV praktikan wajib memiliki kolom "nim".');
  }
  if (role === 'asprak' && emailIdx === -1) {
    throw new Error('Header CSV asprak wajib memiliki kolom "email".');
  }

  return table.slice(1).map((cols, idx) => {
    const rawNim = nimIdx >= 0 ? (cols[nimIdx] ?? '').trim() : '';
    const rawEmail = emailIdx >= 0 ? (cols[emailIdx] ?? '').trim().toLowerCase() : '';
    const rawName = nameIdx >= 0 ? (cols[nameIdx] ?? '').trim() : '';

    return {
      rowNumber: idx + 2,
      identifier: role === 'praktikan' ? rawNim : rawEmail,
      name: rawName,
      email: rawEmail,
    };
  });
}

export async function loadUserLookupDirectory(): Promise<UserLookupDirectory> {
  const snap = await getDocs(collection(db, 'users'));
  const byNim: UserLookupDirectory['byNim'] = new Map();
  const byEmail: UserLookupDirectory['byEmail'] = new Map();

  snap.forEach((docSnap) => {
    const data = docSnap.data();
    const uid = docSnap.id;
    const name = String(data.name ?? 'Pengguna');
    const email = String(data.email ?? '').trim().toLowerCase();
    const nim = typeof data.nim === 'string' ? data.nim.trim() : '';

    if (hasRole(data, 'praktikan') && nim) {
      const existing = byNim.get(nim);
      if (existing) byNim.set(nim, { ...existing, duplicate: true });
      else byNim.set(nim, { uid, name, email });
    }

    if (hasRole(data, 'asprak') && email) {
      const existing = byEmail.get(email);
      if (existing) byEmail.set(email, { ...existing, duplicate: true });
      else byEmail.set(email, { uid, name, email });
    }
  });

  return { byNim, byEmail };
}

export function validatePlacementRows(params: {
  rows: RawPlacementCsvRow[];
  role: PlacementRole;
  targetLabId: string;
  targetClassId?: string;
  directory: UserLookupDirectory;
  existingAssignments: EnrichedLabAssignment[];
}): PlacementPreviewRow[] {
  const { rows, role, targetLabId, targetClassId, directory, existingAssignments } = params;
  const seenIdentifiers = new Set<string>();
  const existingByUid = new Map<string, EnrichedLabAssignment>();

  for (const item of existingAssignments) {
    if (item.role === role) {
      existingByUid.set(item.uid, item);
    }
  }

  return rows.map((row) => {
    const key = role === 'praktikan' ? row.identifier.trim() : row.identifier.trim().toLowerCase();

    if (!key) {
      return {
        rowNumber: row.rowNumber,
        identifier: row.identifier,
        name: row.name || '-',
        email: row.email || '-',
        status: 'error',
        message: role === 'praktikan' ? 'NIM kosong.' : 'Email kosong.',
        edited: row.edited,
      };
    }

    if (seenIdentifiers.has(key)) {
      return {
        rowNumber: row.rowNumber,
        identifier: key,
        name: row.name || '-',
        email: row.email || '-',
        status: 'error',
        message: `Duplikat ${role === 'praktikan' ? 'NIM' : 'email'} di dalam file CSV.`,
        edited: row.edited,
      };
    }
    seenIdentifiers.add(key);

    const matched =
      role === 'praktikan' ? directory.byNim.get(key) : directory.byEmail.get(key);

    if (!matched) {
      return {
        rowNumber: row.rowNumber,
        identifier: key,
        name: row.name || '-',
        email: row.email || '-',
        status: 'error',
        message:
          role === 'praktikan'
            ? 'Akun praktikan dengan NIM ini tidak ditemukan.'
            : 'Akun asprak dengan email ini tidak ditemukan.',
        edited: row.edited,
      };
    }

    if (matched.duplicate) {
      return {
        rowNumber: row.rowNumber,
        identifier: key,
        name: matched.name,
        email: matched.email,
        status: 'error',
        message: 'Terdeteksi lebih dari satu akun dengan identitas sama.',
        edited: row.edited,
      };
    }

    const currentPlacement = existingByUid.get(matched.uid);
    const sameLab = currentPlacement?.labId === targetLabId;
    const sameClass =
      role === 'asprak' || (currentPlacement?.classId ?? '') === (targetClassId ?? '');

    if (currentPlacement && sameLab && sameClass) {
      return {
        rowNumber: row.rowNumber,
        identifier: key,
        name: matched.name,
        email: matched.email,
        uid: matched.uid,
        status: 'skip',
        message: 'Sudah ditempatkan di lab & kelas yang sama.',
        edited: row.edited,
      };
    }

    if (row.edited) {
      return {
        rowNumber: row.rowNumber,
        identifier: key,
        name: matched.name,
        email: matched.email,
        uid: matched.uid,
        status: 'diedit',
        message: currentPlacement
          ? 'Baris diedit — akan memperbarui penempatan lama.'
          : 'Baris diedit & siap disimpan.',
        edited: true,
      };
    }

    return {
      rowNumber: row.rowNumber,
      identifier: key,
      name: matched.name,
      email: matched.email,
      uid: matched.uid,
      status: 'valid',
      message: currentPlacement
        ? 'Siap diperbarui ke penempatan baru.'
        : 'Valid & siap ditempatkan.',
    };
  });
}