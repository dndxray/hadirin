import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTypescript } from './helpers/load-typescript.mjs';

const csvApi = loadTypescript('features/aslab/placement/placement-csv.ts', {
  '@/services/profile-directory': { lookupPlacementProfiles: async () => [] },
});

test('parsePlacementCsv parses praktikan and asprak CSV with BOM and quotes', () => {
  const praktikanRows = csvApi.parsePlacementCsv(
    '\uFEFFnim,nama,email\r\n"23001001","Budi Santoso",budi@example.com\r\n23001002,Ani,\r\n',
    'praktikan',
  );
  assert.equal(praktikanRows.length, 2);
  assert.deepEqual(praktikanRows[0], {
    rowNumber: 2,
    identifier: '23001001',
    name: 'Budi Santoso',
    email: 'budi@example.com',
  });
  assert.equal(praktikanRows[1].rowNumber, 3);
  assert.equal(praktikanRows[1].identifier, '23001002');

  const asprakRows = csvApi.parsePlacementCsv(
    'email,name\nAsprak.Satu@Example.com,Sari\n',
    'asprak',
  );
  assert.deepEqual(asprakRows, [
    {
      rowNumber: 2,
      identifier: 'asprak.satu@example.com',
      name: 'Sari',
      email: 'asprak.satu@example.com',
    },
  ]);
});

test('parsePlacementCsv rejects empty CSV or missing required header', () => {
  assert.throws(() => csvApi.parsePlacementCsv('nim,nama\n', 'praktikan'), /kosong/);
  assert.throws(() => csvApi.parsePlacementCsv('email,nama\na@b.com,A', 'praktikan'), /"nim"/);
  assert.throws(() => csvApi.parsePlacementCsv('nim,nama\n123,A', 'asprak'), /"email"/);
});

test('validatePlacementRows classifies valid, edited, manual skip, duplicate, missing, and conflicting placements', () => {
  const directory = {
    byNim: new Map([
      ['23001', { uid: 'u-valid', name: 'Valid User', email: 'valid@example.com' }],
      ['23002', { uid: 'u-same', name: 'Same User', email: 'same@example.com' }],
      ['23003', { uid: 'u-conflict', name: 'Conflict User', email: 'conflict@example.com' }],
      ['23004', { uid: 'u-skip', name: 'Skip User', email: 'skip@example.com' }],
      ['23005', { uid: 'u-edit', name: 'Edited User', email: 'edit@example.com' }],
      ['23006', { uid: 'u-dup', name: 'Dup Account', email: 'dup@example.com', duplicate: true }],
    ]),
    byEmail: new Map(),
  };

  const existingAssignments = [
    {
      id: 'c1_u-same',
      courseId: 'c1',
      uid: 'u-same',
      role: 'praktikan',
      labId: 'lab-a',
      classId: 'kelas-1',
    },
    {
      id: 'c1_u-conflict',
      courseId: 'c1',
      uid: 'u-conflict',
      role: 'praktikan',
      labId: 'lab-b',
      classId: 'kelas-1',
    },
  ];

  const rows = [
    { rowNumber: 2, identifier: '23001', name: '', email: '' },
    { rowNumber: 3, identifier: '23001', name: '', email: '' },
    { rowNumber: 4, identifier: '', name: '', email: '' },
    { rowNumber: 5, identifier: '99999', name: 'Unknown', email: '' },
    { rowNumber: 6, identifier: '23006', name: '', email: '' },
    { rowNumber: 7, identifier: '23002', name: '', email: '' },
    { rowNumber: 8, identifier: '23003', name: '', email: '' },
    { rowNumber: 9, identifier: '23004', name: '', email: '', skipped: true },
    { rowNumber: 10, identifier: '23005', name: '', email: '', edited: true },
  ];

  const result = csvApi.validatePlacementRows({
    rows,
    role: 'praktikan',
    targetLabId: 'lab-a',
    targetClassId: 'kelas-1',
    directory,
    existingAssignments,
  });

  assert.equal(result[0].status, 'valid');
  assert.equal(result[0].uid, 'u-valid');

  assert.equal(result[1].status, 'error');
  assert.match(result[1].message, /Duplikat NIM/);

  assert.equal(result[2].status, 'error');
  assert.match(result[2].message, /NIM kosong/);

  assert.equal(result[3].status, 'error');
  assert.match(result[3].message, /tidak ditemukan/);

  assert.equal(result[4].status, 'error');
  assert.match(result[4].message, /lebih dari satu akun/);

  assert.equal(result[5].status, 'skip');
  assert.equal(result[5].skipped, undefined);
  assert.match(result[5].message, /lab & kelas yang sama/);

  assert.equal(result[6].status, 'error');
  assert.match(result[6].message, /menu Pindah/);

  assert.equal(result[7].status, 'skip');
  assert.equal(result[7].skipped, true);
  assert.match(result[7].message, /Dilewati secara manual/);

  assert.equal(result[8].status, 'diedit');
  assert.equal(result[8].edited, true);
});
