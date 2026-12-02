import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';

const serviceAccount = JSON.parse(fs.readFileSync('./service-account.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function dumpCollection(colRef) {
  const snap = await colRef.get();
  const result = {};
  for (const doc of snap.docs) {
    result[doc.id] = { data: doc.data(), subcollections: {} };
    const subs = await doc.ref.listCollections();
    for (const sub of subs) {
      result[doc.id].subcollections[sub.id] = await dumpCollection(sub);
    }
  }
  return result;
}

const out = {};
for (const col of await db.listCollections()) {
  out[col.id] = await dumpCollection(col);
  console.log(`Backup: ${col.id} (${Object.keys(out[col.id]).length} dokumen)`);
}

const file = `backup-${new Date().toISOString().slice(0, 10)}.json`;
fs.writeFileSync(file, JSON.stringify(out, null, 2));
console.log(`Selesai -> ${file}`);