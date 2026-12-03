import { FieldPath } from 'firebase-admin/firestore';
import { hasRole, validId } from './lab-operations.mjs';

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function hasAssistantRole(profile) {
  return profile?.approvalStatus === 'approved' && (hasRole(profile, 'asprak') || hasRole(profile, 'asisten'));
}

async function hasAslabScope(db, profile, uid, courseId) {
  return hasRole(profile, 'aslab') && validId(courseId) && (await db.doc(`aslabScopes/${courseId}_${uid}`).get()).exists;
}

function minimalProfile(doc, includeEmail = false) {
  const data = doc.data() ?? {};
  return {
    uid: doc.id, name: String(data.name ?? 'Pengguna'), nim: String(data.nim ?? ''),
    ...(includeEmail ? { email: String(data.email ?? '') } : {}),
    ...(typeof data.avatarId === 'string' ? { avatarId: data.avatarId } : {}),
    ...(typeof data.avatarColor === 'string' ? { avatarColor: data.avatarColor } : {}),
  };
}

function idList(input) {
  if (!Array.isArray(input) || input.length > 200 || !input.every(validId)) fail(400, 'Daftar ID tidak valid.');
  return [...new Set(input)];
}

export async function lookupPlacementAccounts(db, actor, body) {
  const { courseId, role, identifiers } = body ?? {};
  const profile = (await db.doc(`users/${actor}`).get()).data();
  if (!(await hasAslabScope(db, profile, actor, courseId))) fail(403, 'Mata kuliah berada di luar cakupan akunmu.');
  if (!['praktikan', 'asprak'].includes(role) || !Array.isArray(identifiers) || identifiers.length > 200
      || identifiers.some((id) => typeof id !== 'string' || id.length > 254)) fail(400, 'Daftar pencarian penempatan tidak valid.');
  const field = role === 'praktikan' ? 'nim' : 'email';
  const keys = [...new Set(identifiers.map((value) => role === 'praktikan' ? value.trim().toUpperCase() : value.trim().toLowerCase()).filter(Boolean))];
  const matches = [];
  for (let offset = 0; offset < keys.length; offset += 30) {
    const snapshot = await db.collection('users').where(field, 'in', keys.slice(offset, offset + 30)).get();
    matches.push(...snapshot.docs.flatMap((doc) => {
      const data = doc.data();
      const roleMatches = role === 'praktikan' ? hasRole(data, 'praktikan') : hasAssistantRole(data);
      return roleMatches ? [minimalProfile(doc, true)] : [];
    }));
  }
  return { profiles: matches };
}

export async function readRelatedProfiles(db, actor, body) {
  const { courseId, sessionId, billIds, uids } = body ?? {};
  const profile = (await db.doc(`users/${actor}`).get()).data();
  let allowed;
  let includeEmail = false;
  if (billIds !== undefined) {
    const ids = idList(billIds);
    if (!hasRole(profile, 'aslab')) fail(403, 'Akses data tagihan dibatasi untuk Aslab.');
    const bills = await Promise.all(ids.map((id) => db.doc(`fineBills/${id}`).get()));
    const courses = [...new Set(bills.map((bill) => bill.get('courseId')).filter(validId))];
    const scoped = new Set((await Promise.all(courses.map(async (id) => (
      (await hasAslabScope(db, profile, actor, id)) ? id : null
    )))).filter(Boolean));
    allowed = bills.filter((bill) => scoped.has(bill.get('courseId'))).map((bill) => bill.get('practitionerId'));
    includeEmail = true;
  } else if (validId(sessionId)) {
    const session = (await db.doc(`sessions/${sessionId}`).get()).data();
    if (!session || !(session.assistantId === actor && hasAssistantRole(profile))) {
      fail(403, 'Daftar peserta sesi hanya dapat dibaca oleh Asprak penanggung jawab.');
    }
    const roster = Array.isArray(session.participantIds) ? session.participantIds : [];
    allowed = idList(uids).filter((uid) => roster.includes(uid));
  } else if (validId(courseId)) {
    const ids = idList(uids);
    const aslab = await hasAslabScope(db, profile, actor, courseId);
    const ownLab = hasAssistantRole(profile) ? (await db.doc(`labAssignments/${courseId}_asprak_${actor}`).get()).get('labId') : null;
    if (!aslab && !ownLab) fail(403, 'Kamu belum memiliki akses ke daftar kelas mata kuliah ini.');
    includeEmail = aslab;
    const placements = await Promise.all(ids.map(async (uid) => {
      const student = (await db.doc(`labAssignments/${courseId}_praktikan_${uid}`).get()).data();
      if (student && (aslab || student.labId === ownLab)) return uid;
      if (!aslab) return null;
      return (await db.doc(`labAssignments/${courseId}_asprak_${uid}`).get()).exists ? uid : null;
    }));
    allowed = placements.filter(Boolean);
  } else {
    fail(400, 'Scope profil tidak valid.');
  }
  const ids = [...new Set(allowed.filter(validId))];
  const rows = [];
  for (let offset = 0; offset < ids.length; offset += 30) {
    const snapshot = await db.collection('users').where(FieldPath.documentId(), 'in', ids.slice(offset, offset + 30)).get();
    rows.push(...snapshot.docs.map((doc) => minimalProfile(doc, includeEmail)));
  }
  return { profiles: rows };
}

export async function readAslabBillAttempts(db, actor, billId) {
  if (!validId(billId)) fail(400, 'ID tagihan tidak valid.');
  const [bill, profile] = await Promise.all([db.doc(`fineBills/${billId}`).get(), db.doc(`users/${actor}`).get()]);
  if (!(await hasAslabScope(db, profile.data(), actor, bill.get('courseId')))) fail(403, 'Tagihan di luar cakupan akunmu.');
  const attempts = await db.collection('paymentAttempts').where('billId', '==', billId).get();
  return { attempts: attempts.docs.map((item) => {
    const attempt = item.data();
    return { id: item.id, orderId: attempt.orderId, amountIdr: attempt.amountIdr, status: attempt.status,
      paymentType: attempt.paymentType ?? null, gatewayStatus: attempt.gatewayStatus ?? null,
      createdAtMs: attempt.createdAt?.toMillis?.() ?? null };
  }).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)) };
}
