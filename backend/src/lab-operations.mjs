import { createHash, randomBytes } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { resolveScheduledStartMs, resolveWibSessionTime, toMillis } from './timeliness.mjs';

const wibOffsetMs = 7 * 3_600_000;
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

export function validId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function hasRole(data, role) {
  const roles = Array.isArray(data?.roles) ? data.roles : [];
  return data?.role === role || roles.includes(role);
}

function assertAssistant(profile) {
  if (profile?.approvalStatus !== 'approved' || (!hasRole(profile, 'asprak') && !hasRole(profile, 'asisten'))) {
    fail(403, 'Akun Asprak belum disetujui.');
  }
}

function wibParts(ms) {
  const local = new Date(ms + wibOffsetMs).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}

function readInput(input, now) {
  const { courseId, classId, labId, startMs, endMs, description = '' } = input ?? {};
  if (![courseId, classId, labId].every(validId) || !Number.isSafeInteger(startMs)
      || !Number.isSafeInteger(endMs) || typeof description !== 'string' || description.length > 2000) {
    fail(400, 'Mata kuliah, kelas, lab, atau jadwal sesi tidak valid.');
  }
  if (startMs <= now || endMs <= startMs || endMs >= 8.64e15 - wibOffsetMs
      || wibParts(startMs).day !== wibParts(endMs).day) {
    fail(400, 'Jadwalkan sesi pada satu tanggal WIB mendatang dengan jam selesai setelah jam mulai.');
  }
  return { courseId, classId, labId, startMs, endMs, description: description.trim() };
}

function resolveInterval(session) {
  const start = resolveScheduledStartMs(session);
  const end = toMillis(session.scheduledEndAt) ?? toMillis(session.closesAt) ?? resolveWibSessionTime(session, 'end');
  if (start !== null && end !== null && end > start) return [start, end];
  return null;
}

function overlaps(start, end, otherStart, otherEnd) {
  return start < otherEnd && end > otherStart;
}

async function buildParticipantRoster(db, tx, uids, { strictPraktikan = false, userReads = null } = {}) {
  const cleanUids = [...new Set(uids.filter(validId))];
  if (!cleanUids.length) return { participantIds: [], participantSnapshots: [] };
  const missing = userReads ? cleanUids.filter((id) => !userReads.has(`users/${id}`)) : cleanUids;
  const fetched = missing.length ? await tx.getAll(...missing.map((id) => db.doc(`users/${id}`))) : [];
  const docMap = new Map(fetched.map((snap) => [snap.id, snap]));
  if (userReads) {
    for (const id of cleanUids) {
      if (!docMap.has(id) && userReads.has(`users/${id}`)) {
        docMap.set(id, await userReads.get(`users/${id}`));
      }
    }
  }
  const participantIds = [];
  const participantSnapshots = [];
  for (const id of cleanUids) {
    const profile = docMap.get(id);
    const data = profile?.data();
    if (!hasRole(data, 'praktikan')) {
      if (strictPraktikan) fail(409, 'Penempatan peserta berisi akun praktikan yang tidak valid.');
      continue;
    }
    participantIds.push(id);
    participantSnapshots.push({
      uid: id,
      name: String(data.name ?? 'Praktikan'),
      nim: String(data.nim ?? '-'),
      ...(typeof data.avatarId === 'string' ? { avatarId: data.avatarId } : {}),
      ...(typeof data.avatarColor === 'string' ? { avatarColor: data.avatarColor } : {}),
    });
  }
  return { participantIds, participantSnapshots };
}

function sameScope(sessionData, scope) {
  return sessionData?.status === 'upcoming'
    && sessionData?.courseId === scope.courseId
    && sessionData?.classId === scope.classId
    && sessionData?.labId === scope.labId;
}

export async function openScheduledSession(db, uid, id, { now = Date.now } = {}) {
  if (!validId(id)) fail(400, 'ID sesi tidak valid.');
  const ref = db.doc(`sessions/${id}`);
  await db.runTransaction(async (tx) => {
    const [snapshot, user] = await Promise.all([tx.get(ref), tx.get(db.doc(`users/${uid}`))]);
    const session = snapshot.data();
    assertAssistant(user.data());
    if (!session || session.assistantId !== uid) fail(403, 'Sesi ini dikelola Asprak lain.');
    if (session.status === 'open') return;
    if (!['upcoming', 'closed'].includes(session.status)) {
      fail(409, 'Hanya sesi yang menunggu atau ditutup dalam rentang jadwal yang dapat dibuka.');
    }
    const { courseId, classId, labId } = session;
    const interval = resolveInterval(session);
    if (!interval || ![courseId, classId, labId].every(validId)) fail(409, 'Perbarui jadwal dan penempatan sesi sebelum membukanya.');
    const [start, end] = interval;
    const currentNow = now();
    if (currentNow < start || currentNow >= end) {
      fail(
        409,
        session.status === 'closed' && currentNow >= end
          ? 'Sesi sudah melewati jam selesai dan tidak dapat dibuka kembali.'
          : 'Sesi hanya dapat dibuka selama rentang jam terjadwal WIB.',
      );
    }
    const lock = db.doc(`labOperationLocks/${labId}`);
    const assistantLock = db.doc(`labOperationLocks/asprak_${uid}`);
    const [labDoc, classDoc, assignment, roster, labSessions, assistantSessions] = await Promise.all([
      tx.get(db.doc(`labs/${labId}`)), tx.get(db.doc(`classes/${classId}`)),
      tx.get(db.doc(`labAssignments/${courseId}_asprak_${uid}`)),
      tx.get(db.collection('labAssignments').where('courseId', '==', courseId).where('classId', '==', classId)
        .where('labId', '==', labId).where('role', '==', 'praktikan')),
      tx.get(db.collection('sessions').where('labId', '==', labId)),
      tx.get(db.collection('sessions').where('assistantId', '==', uid)),
      tx.get(lock),
      tx.get(assistantLock),
    ]);
    const activeCheckNow = now();
    const otherDocs = new Map([...labSessions.docs, ...assistantSessions.docs].map((doc) => [doc.id, doc]));
    const staleOpenRefs = [];
    for (const other of otherDocs.values()) {
      if (other.id === id) continue;
      const otherData = other.data();
      if (otherData?.status !== 'open') continue;
      const otherInterval = resolveInterval(otherData);
      if (!otherInterval || otherInterval[1] > activeCheckNow) {
        fail(
          409,
          otherData?.labId === labId
            ? 'Masih ada sesi lain yang sedang aktif di laboratorium ini. Tutup sesi tersebut terlebih dahulu.'
            : 'Kamu masih memiliki sesi lain yang sedang aktif. Tutup sesi tersebut terlebih dahulu.',
        );
      }
      staleOpenRefs.push(other.ref);
    }
    const lab = labDoc.data();
    if (lab?.courseId !== courseId || assignment.get('labId') !== labId || classDoc.get('courseId') !== courseId) {
      fail(409, 'Penempatan Asprak, kelas, atau laboratorium sudah berubah. Hubungi Aslab.');
    }
    const rawParticipantIds = [...new Set(roster.docs.map((doc) => doc.get('uid')).filter(validId))];
    if (!rawParticipantIds.length || rawParticipantIds.length > 500) {
      fail(409, 'Jumlah peserta sesi harus antara 1 dan 500.');
    }
    const { participantIds, participantSnapshots } = await buildParticipantRoster(db, tx, rawParticipantIds, {
      strictPraktikan: true,
    });
    const graceMinutes = lab.graceMinutes ?? 0;
    if (typeof lab.name !== 'string' || !lab.name.trim() || !Number.isFinite(graceMinutes) || graceMinutes < 0 || graceMinutes > 120
        || !Number.isFinite(lab.latitude) || Math.abs(lab.latitude) > 90 || !Number.isFinite(lab.longitude)
        || Math.abs(lab.longitude) > 180 || !Number.isFinite(lab.radiusMeters) || lab.radiusMeters < 1 || lab.radiusMeters > 1000) {
      fail(409, 'Koordinat atau radius presensi laboratorium tidak valid.');
    }
    const stamp = FieldValue.serverTimestamp();
    if (now() >= end) fail(409, 'Sesi sudah melewati jam selesai.');
    for (const staleRef of staleOpenRefs) {
      tx.update(staleRef, { status: 'closed', updatedAt: stamp });
    }
    tx.update(ref, {
      status: 'open',
      participantIds,
      participantSnapshots,
      openedAt: session.openedAt ?? stamp,
      ...(session.status === 'closed'
        ? { reopenedAt: stamp, closedAt: FieldValue.delete(), closedByUid: FieldValue.delete() }
        : {}),
      openedByUid: uid,
      scheduledStartAt: Timestamp.fromMillis(start),
      scheduledEndAt: Timestamp.fromMillis(end),
      attendanceRadiusMeters: lab.radiusMeters,
      graceMinutes,
      labSnapshot: {
        id: labId, courseId, name: lab.name, locationLabel: lab.locationLabel ?? '', latitude: lab.latitude,
        longitude: lab.longitude, radiusMeters: lab.radiusMeters, graceMinutes,
      },
      updatedAt: stamp,
    });
    tx.set(lock, { updatedAt: stamp });
    tx.set(assistantLock, { updatedAt: stamp });
  });
  return { opened: true };
}

export async function saveScheduledSessions(db, uid, body, { now = Date.now } = {}) {
  const { input, requestId, sessionId } = body ?? {};
  const editing = sessionId !== undefined;
  if (!Array.isArray(input) || input.length < 1 || input.length > 16
      || (editing ? !validId(sessionId) || input.length !== 1 : !validId(requestId))) {
    fail(400, 'Permintaan jadwal praktikum tidak valid.');
  }
  const items = input.map((item) => readInput(item, now()));
  const ids = editing ? [sessionId] : items.map((_, index) => (
    createHash('sha256').update(JSON.stringify([uid, requestId, index])).digest('hex')
  ));
  const sessionRefs = ids.map((id) => db.collection('sessions').doc(id));

  await db.runTransaction(async (tx) => {
    const [profileDoc, ...current] = await Promise.all([
      tx.get(db.doc(`users/${uid}`)), ...sessionRefs.map((ref) => tx.get(ref)),
    ]);
    const profile = profileDoc.data();
    assertAssistant(profile);
    const currentNow = now();
    const stored = current.map((doc) => doc.data());
    if (editing && !stored[0]) fail(404, 'Sesi praktikum tidak ditemukan.');
    if (editing && stored[0].assistantId !== uid) fail(403, 'Sesi ini dikelola Asprak lain.');
    if (editing && (stored[0].status !== 'upcoming' || (resolveInterval(stored[0])?.[0] ?? 0) <= currentNow)) {
      fail(409, 'Hanya sesi yang belum dimulai yang dapat diubah.');
    }

    const labIds = [...new Set([...items.map((item) => item.labId), ...(editing ? [stored[0].labId] : [])])].sort();
    if (!labIds.every(validId)) fail(400, 'Dokumen sesi belum memiliki laboratorium yang valid.');
    const locks = labIds.map((id) => db.doc(`labOperationLocks/${id}`));
    const assistantLock = db.doc(`labOperationLocks/asprak_${uid}`);
    const [labEntries, assistantSessions] = await Promise.all([
      Promise.all(labIds.map(async (id, index) => {
        const [lab, sessions] = await Promise.all([
          tx.get(db.doc(`labs/${id}`)),
          tx.get(db.collection('sessions').where('labId', '==', id)),
          tx.get(locks[index]),
        ]);
        return [id, { lab: lab.data(), sessions: sessions.docs }];
      })),
      tx.get(db.collection('sessions').where('assistantId', '==', uid)),
      tx.get(assistantLock),
    ]);
    const byLab = new Map(labEntries);

    const uniqueScopes = [...new Map(
      items.map((item) => [`${item.courseId}::${item.classId}::${item.labId}`, {
        courseId: item.courseId, classId: item.classId, labId: item.labId,
      }]),
    ).entries()];
    const rosterSnaps = await Promise.all(uniqueScopes.map(async ([key, scope]) => [
      key,
      await tx.get(
        db.collection('labAssignments')
          .where('courseId', '==', scope.courseId)
          .where('classId', '==', scope.classId)
          .where('labId', '==', scope.labId)
          .where('role', '==', 'praktikan'),
      ),
    ]));
    const scopeUids = new Map(rosterSnaps.map(([key, snap]) => [
      key,
      [...new Set(snap.docs.map((doc) => doc.get('uid')).filter(validId))].slice(0, 500),
    ]));
    const allRosterUids = [...new Set([...scopeUids.values()].flat())];
    const userDocs = allRosterUids.length
      ? await tx.getAll(...allRosterUids.map((id) => db.doc(`users/${id}`)))
      : [];
    const userReads = new Map(userDocs.map((doc) => [`users/${doc.id}`, Promise.resolve(doc)]));
    const rosterByScope = new Map(await Promise.all(uniqueScopes.map(async ([key]) => [
      key,
      await buildParticipantRoster(db, tx, scopeUids.get(key) ?? [], { userReads }),
    ])));

    const metadata = await Promise.all(items.map(async (item) => {
      const { courseId, classId, labId } = item;
      const lab = byLab.get(labId).lab;
      const [course, classDoc, placement] = await Promise.all([
        tx.get(db.doc(`courses/${courseId}`)), tx.get(db.doc(`classes/${classId}`)),
        tx.get(db.doc(`labAssignments/${courseId}_asprak_${uid}`)),
      ]);
      if (!lab || lab.courseId !== courseId || !course.exists || classDoc.get('courseId') !== courseId) {
        fail(400, 'Kelas dan laboratorium harus berasal dari mata kuliah yang dipilih.');
      }
      if (placement.get('labId') !== labId) fail(403, 'Kamu belum ditempatkan di laboratorium tersebut.');
      const roster = rosterByScope.get(`${courseId}::${classId}::${labId}`) ?? {
        participantIds: [],
        participantSnapshots: [],
      };
      return {
        lab,
        className: classDoc.get('name') ?? classId,
        courseName: course.get('name') ?? courseId,
        ...roster,
      };
    }));

    for (const [index, item] of items.entries()) {
      if (item.startMs <= now()) fail(409, 'Jam mulai sesi sudah lewat. Pilih waktu mendatang.');
      const alreadySaved = !editing && stored[index];
      if (alreadySaved && !(stored[index].assistantId === uid && stored[index].labId === item.labId
          && stored[index].courseId === item.courseId && stored[index].classId === item.classId
          && toMillis(stored[index].scheduledStartAt) === item.startMs && toMillis(stored[index].scheduledEndAt) === item.endMs
          && stored[index].description === item.description)) {
        fail(409, 'Permintaan ini sudah tersimpan dengan jadwal yang berbeda. Muat ulang daftar sesi.');
      }
      const labConflicts = byLab.get(item.labId).sessions.some((snapshot) => {
        if (ids.includes(snapshot.id)) return false;
        const interval = resolveInterval(snapshot.data());
        return interval && overlaps(item.startMs, item.endMs, ...interval);
      }) || items.slice(0, index).some((earlier) => (
        overlaps(item.startMs, item.endMs, earlier.startMs, earlier.endMs)
      ));
      if (labConflicts) {
        const day = dateFormatter.format(item.startMs);
        fail(409, `Jadwal bentrok di ${metadata[index].lab.name} pada ${day}. Pilih jam lain.`);
      }
      const assistantConflicts = assistantSessions.docs.some((snapshot) => {
        if (ids.includes(snapshot.id)) return false;
        const interval = resolveInterval(snapshot.data());
        return interval && overlaps(item.startMs, item.endMs, ...interval);
      });
      if (assistantConflicts) {
        const day = dateFormatter.format(item.startMs);
        fail(409, `Jadwal bentrok dengan sesi lain yang kamu ampu pada ${day}. Pilih jam lain.`);
      }
    }

    const stamp = FieldValue.serverTimestamp();
    locks.forEach((ref) => tx.set(ref, { updatedAt: stamp }));
    tx.set(assistantLock, { updatedAt: stamp });
    for (const [index, item] of items.entries()) {
      if (!editing && stored[index]) continue;
      const { lab, className, courseName, participantIds, participantSnapshots } = metadata[index];
      const start = wibParts(item.startMs);
      const end = wibParts(item.endMs);
      const date = Timestamp.fromMillis(Date.parse(`${start.day}T00:00:00+07:00`));
      const startAt = Timestamp.fromMillis(item.startMs);
      const endAt = Timestamp.fromMillis(item.endMs);
      const data = {
        courseId: item.courseId, courseName, courseCode: item.courseId,
        classId: item.classId, className, labId: item.labId, room: lab.name,
        description: item.description, date, dateTimestamp: date, dateLabel: dateFormatter.format(item.startMs),
        startTime: start.time, endTime: end.time, timeRange: `${start.time}–${end.time} WIB`,
        opensAt: startAt, closesAt: endAt, scheduledStartAt: startAt, scheduledEndAt: endAt,
        participantIds, participantSnapshots,
      };
      if (editing) {
        const previous = stored[index];
        const changed = previous.labId !== item.labId || previous.classId !== item.classId
          || previous.courseId !== item.courseId || resolveInterval(previous)?.[0] !== item.startMs
          || resolveInterval(previous)?.[1] !== item.endMs;
        const activity = changed ? db.collection('notificationActivity').doc() : null;
        tx.update(sessionRefs[index], {
          ...data, updatedAt: stamp, updatedByUid: uid, ...(activity ? { scheduleActivityId: activity.id } : {}),
        });
        if (activity) tx.create(activity, {
          session: { ...data, id: ids[index], status: 'upcoming' }, published: false, createdAt: stamp,
        });
      } else tx.create(sessionRefs[index], {
        ...data, assistantId: uid, assistantName: profile.name || 'Asprak', status: 'upcoming',
        qrToken: randomBytes(24).toString('base64url'), createdAt: stamp,
      });
    }
  });
  return { ids };
}

export async function expireScheduledSessions(db, now = Date.now()) {
  const expired = await db.collection('sessions').where('status', '==', 'open')
    .where('scheduledEndAt', '<=', Timestamp.fromMillis(now)).limit(50).get();
  await Promise.all(expired.docs.map(({ ref }) => db.runTransaction(async (tx) => {
    const latest = (await tx.get(ref)).data();
    const end = toMillis(latest?.scheduledEndAt);
    if (latest?.status !== 'open' || end === null || end > now) return;
    tx.update(ref, { status: 'closed', closedAt: FieldValue.serverTimestamp() });
  })));
  return expired.size;
}

export async function deleteEmptyLab(db, uid, labId) {
  if (!validId(labId)) fail(400, 'ID laboratorium tidak valid.');
  await db.runTransaction(async (tx) => {
    const labRef = db.doc(`labs/${labId}`);
    const lock = db.doc(`labOperationLocks/${labId}`);
    const [lab, profile] = await Promise.all([tx.get(labRef), tx.get(db.doc(`users/${uid}`)), tx.get(lock)]);
    if (!hasRole(profile.data(), 'aslab')) fail(403, 'Penghapusan lab hanya dapat dilakukan oleh Aslab.');
    if (!lab.exists) return;
    const courseId = lab.get('courseId');
    if (!validId(courseId)) fail(409, 'Mata kuliah laboratorium belum valid.');
    const [scope, sessions, assignments] = await Promise.all([
      tx.get(db.doc(`aslabScopes/${courseId}_${uid}`)),
      tx.get(db.collection('sessions').where('labId', '==', labId).limit(1)),
      tx.get(db.collection('labAssignments').where('labId', '==', labId).limit(1)),
    ]);
    if (!scope.exists) fail(403, 'Laboratorium di luar cakupan mata kuliah akunmu.');
    if (!sessions.empty || !assignments.empty) fail(409, 'Laboratorium masih dirujuk oleh sesi atau penempatan.');
    tx.delete(labRef);
    tx.set(lock, { updatedAt: FieldValue.serverTimestamp() });
  });
  return { deleted: true };
}

async function validatePlacement(db, tx, actor, item, reads = new Map()) {
  const { uid, role, courseId, classId, labId } = item ?? {};
  if (![uid, courseId, labId].every(validId) || !['praktikan', 'asprak'].includes(role)
    || (role === 'praktikan' && !validId(classId))) {
    fail(400, 'Akun, mata kuliah, kelas, atau laboratorium tidak valid.');
  }
  const lock = db.doc(`labOperationLocks/${labId}`);
  const read = (ref) => {
    if (!reads.has(ref.path)) reads.set(ref.path, tx.get(ref));
    return reads.get(ref.path);
  };
  const [scope, user, lab, classDoc] = await Promise.all([
    read(db.doc(`aslabScopes/${courseId}_${actor}`)), read(db.doc(`users/${uid}`)),
    read(db.doc(`labs/${labId}`)), role === 'praktikan' ? read(db.doc(`classes/${classId}`)) : null,
    read(lock),
  ]);
  if (!scope.exists) fail(403, 'Mata kuliah berada di luar cakupan akunmu.');
  if (!lab.exists || lab.get('courseId') !== courseId || (classDoc && classDoc.get('courseId') !== courseId)) {
    fail(400, 'Laboratorium dan kelas tujuan harus berasal dari mata kuliah yang dipilih.');
  }
  const profile = user.data();
  if (role === 'praktikan' && !hasRole(profile, 'praktikan')) fail(400, 'Akun praktikan tidak ditemukan.');
  if (role === 'asprak' && (profile?.approvalStatus !== 'approved' || (!hasRole(profile, 'asprak') && !hasRole(profile, 'asisten')))) {
    fail(400, 'Akun Asprak belum disetujui atau tidak ditemukan.');
  }
  return {
    lock, uid, role, courseId, labId, ...(role === 'praktikan' ? { classId } : {}),
  };
}

export async function savePlacements(db, actor, items) {
  if (!Array.isArray(items) || items.length > 200) fail(400, 'Satu impor dapat berisi maksimal 200 baris.');
  return db.runTransaction(async (tx) => {
    const profile = (await tx.get(db.doc(`users/${actor}`))).data();
    if (!hasRole(profile, 'aslab')) fail(403, 'Penempatan hanya dapat diatur oleh Aslab.');
    const inspected = new Set();
    const writes = [];
    const errors = [];
    const reads = new Map();
    let skipped = 0;
    const candidates = await Promise.all(items.map(async (item) => {
      try {
        const { lock, ...data } = await validatePlacement(db, tx, actor, item, reads);
        const id = `${data.courseId}_${data.role}_${data.uid}`;
        const ref = db.doc(`labAssignments/${id}`);
        const previous = (await tx.get(ref)).data();
        return { id, lock, ref, data, previous };
      } catch (error) {
        if (!error.statusCode) throw error;
        return { message: error.message };
      }
    }));
    for (const [index, entry] of candidates.entries()) {
      if ('message' in entry) { errors.push({ index, message: entry.message }); continue; }
      const { id, lock, ref, data, previous } = entry;
      if (inspected.has(id)) { errors.push({ index, message: 'Akun ini muncul lagi dalam satu impor.' }); continue; }
      inspected.add(id);
      if (previous && (previous.labId !== data.labId || previous.classId !== data.classId)) {
        errors.push({ index, message: 'Akun sudah punya penempatan lain. Gunakan menu pindah agar perubahan tercatat.' });
      } else if (previous) skipped += 1;
      else writes.push({ lock, ref, data });
    }
    const praktikanScopes = new Map();
    for (const { data } of writes) {
      if (data.role !== 'praktikan') continue;
      const key = `${data.courseId}::${data.classId}::${data.labId}`;
      const list = praktikanScopes.get(key) ?? [];
      list.push(data.uid);
      praktikanScopes.set(key, list);
    }
    const scopeSyncs = [];
    if (praktikanScopes.size > 0) {
      const scopeEntries = await Promise.all([...praktikanScopes.entries()].map(async ([key, addedUids]) => {
        const [courseId, classId, labId] = key.split('::');
        const [sessionsSnap, rosterSnap] = await Promise.all([
          tx.get(db.collection('sessions').where('labId', '==', labId)),
          tx.get(
            db.collection('labAssignments')
              .where('courseId', '==', courseId)
              .where('classId', '==', classId)
              .where('labId', '==', labId)
              .where('role', '==', 'praktikan'),
          ),
        ]);
        const targetSessions = sessionsSnap.docs.filter((doc) => sameScope(doc.data(), { courseId, classId, labId }));
        if (!targetSessions.length) return null;
        const mergedUids = [...new Set([...rosterSnap.docs.map((doc) => doc.get('uid')), ...addedUids])].slice(0, 500);
        const roster = await buildParticipantRoster(db, tx, mergedUids, { userReads: reads });
        return { targetSessions, ...roster };
      }));
      for (const entry of scopeEntries) {
        if (entry) scopeSyncs.push(entry);
      }
    }
    const stamp = FieldValue.serverTimestamp();
    const locks = new Map();
    for (const { lock, ref, data } of writes) {
      tx.create(ref, { ...data, effectiveAt: stamp });
      locks.set(lock.path, lock);
    }
    for (const { targetSessions, participantIds, participantSnapshots } of scopeSyncs) {
      for (const sessionDoc of targetSessions) {
        tx.update(sessionDoc.ref, { participantIds, participantSnapshots, updatedAt: stamp });
      }
    }
    for (const lock of locks.values()) tx.set(lock, { updatedAt: stamp });
    return { saved: writes.length, skipped, errors };
  });
}

export async function movePlacement(db, actor, input) {
  const { assignmentId, toLabId, toClassId, reason } = input ?? {};
  if (!validId(assignmentId) || (reason !== undefined && (typeof reason !== 'string' || reason.length > 1000))) {
    fail(400, 'Data perpindahan tidak valid.');
  }
  const assignment = db.doc(`labAssignments/${assignmentId}`);
  const move = db.collection('assignmentMoves').doc();
  await db.runTransaction(async (tx) => {
    const reads = new Map();
    const [profile, snap] = await Promise.all([tx.get(db.doc(`users/${actor}`)), tx.get(assignment)]);
    if (!hasRole(profile.data(), 'aslab')) fail(403, 'Penempatan hanya dapat dipindahkan oleh Aslab.');
    if (!snap.exists) fail(404, 'Penempatan tidak ditemukan.');
    const previous = snap.data();
    const { lock, ...target } = await validatePlacement(db, tx, actor, {
      ...previous, labId: toLabId, classId: toClassId || previous.classId,
    }, reads);
    if (previous.labId === target.labId && previous.classId === target.classId) {
      fail(409, 'Lab dan kelas tujuan sama dengan penempatan saat ini.');
    }
    const oldLock = db.doc(`labOperationLocks/${previous.labId}`);
    if (oldLock.path !== lock.path) await tx.get(oldLock);
    const scopeUpdates = [];
    if (target.role === 'praktikan') {
      const affectedScopes = [
        { courseId: target.courseId, classId: previous.classId, labId: previous.labId, mode: 'remove' },
        { courseId: target.courseId, classId: target.classId, labId: target.labId, mode: 'add' },
      ];
      const fetchedScopes = await Promise.all(affectedScopes.map(async (scope) => {
        if (!validId(scope.classId) || !validId(scope.labId)) return null;
        const [sessionsSnap, rosterSnap] = await Promise.all([
          tx.get(db.collection('sessions').where('labId', '==', scope.labId)),
          tx.get(
            db.collection('labAssignments')
              .where('courseId', '==', scope.courseId)
              .where('classId', '==', scope.classId)
              .where('labId', '==', scope.labId)
              .where('role', '==', 'praktikan'),
          ),
        ]);
        const targetSessions = sessionsSnap.docs.filter((doc) => sameScope(doc.data(), scope));
        if (!targetSessions.length) return null;
        const baseUids = rosterSnap.docs.map((doc) => doc.get('uid')).filter(validId);
        const nextUids = scope.mode === 'remove'
          ? baseUids.filter((id) => id !== target.uid)
          : [...new Set([...baseUids, target.uid])].slice(0, 500);
        return { targetSessions, nextUids };
      }));
      for (const entry of fetchedScopes) {
        if (!entry) continue;
        const roster = await buildParticipantRoster(db, tx, entry.nextUids, { userReads: reads });
        scopeUpdates.push({ targetSessions: entry.targetSessions, ...roster });
      }
    }
    const stamp = FieldValue.serverTimestamp();
    tx.set(assignment, { ...target, effectiveAt: stamp });
    tx.create(move, {
      assignmentId, uid: target.uid, role: target.role, courseId: target.courseId,
      fromLabId: previous.labId, toLabId: target.labId,
      ...(previous.classId ? { fromClassId: previous.classId } : {}),
      ...(target.classId ? { toClassId: target.classId } : {}),
      movedBy: actor, movedAt: stamp, ...(reason?.trim() ? { reason: reason.trim() } : {}),
    });
    for (const { targetSessions, participantIds, participantSnapshots } of scopeUpdates) {
      for (const sessionDoc of targetSessions) {
        tx.update(sessionDoc.ref, { participantIds, participantSnapshots, updatedAt: stamp });
      }
    }
    tx.set(lock, { updatedAt: stamp });
    if (oldLock.path !== lock.path) tx.set(oldLock, { updatedAt: stamp });
  });
  return { moved: true };
}
