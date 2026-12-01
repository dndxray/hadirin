import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';

export type Participant = {
  uid?: string;
  nim: string;
  name: string;
  avatarId?: string;
  avatarColor?: string;
  labId?: string;
  labName?: string;
};

export type ClassInput = {
  name: string;
  course: string;
  room: string;
};

export type ClassData = ClassInput & {
  id: string;
  courseId: string;
  courseName: string;
  assignedLabIds: string[];
  assignedLabNames: string[];
  participants: Participant[];
};

const classesRef = collection(db, 'classes');

export function subscribeClasses(
  onData: (classes: ClassData[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(classesRef, orderBy('name')),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          const course = data.course ?? data.courseId ?? '';
          return {
            id: d.id,
            name: data.name ?? '',
            course,
            courseId: data.courseId ?? '',
            courseName: course,
            room: data.room ?? '',
            assignedLabIds: [],
            assignedLabNames: [],
            participants: data.participants ?? [],
          };
        }),
      ),
    onError,
  );
}

export function subscribeAsprakClasses(
  uid: string,
  onData: (result: { classes: ClassData[]; assignedCourseNames: string[] }) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  let active = true;
  let unsubClasses: Unsubscribe | null = null;
  let unsubMyAssignments: Unsubscribe | null = null;
  let unsubCourseAssignments: Unsubscribe[] = [];

  let courseMap = new Map<string, string>();
  let labMap = new Map<string, string>();
  let userMap = new Map<
    string,
    { name: string; nim: string; avatarId?: string; avatarColor?: string }
  >();

  let rawClasses: { id: string; name: string; courseId: string; legacyCourse: string; room: string }[] = [];
  let myAsprakAssignments: { courseId: string; labId: string }[] = [];
  let coursePraktikanAssignments: { uid: string; courseId: string; classId: string; labId: string }[] = [];
  let assignmentGroups = new Map<string, { uid: string; courseId: string; classId: string; labId: string }[]>();
  let subscribedScopesKey = '';
  let scopeGeneration = 0;
  let profileLoadVersion = 0;

  const emit = () => {
    if (!active) return;

    const assignedCourseIds = Array.from(new Set(myAsprakAssignments.map((a) => a.courseId)));
    const assignedCourseNames = assignedCourseIds.map(
      (cid) => courseMap.get(cid) ?? cid.toUpperCase(),
    );

    const visibleClasses = rawClasses
      .filter((cls) => assignedCourseIds.includes(cls.courseId))
      .map((cls) => {
        const courseName =
          courseMap.get(cls.courseId) || cls.legacyCourse || cls.courseId.toUpperCase();

        const myLabsForCourse = Array.from(
          new Set(
            myAsprakAssignments
              .filter((a) => a.courseId === cls.courseId && a.labId)
              .map((a) => a.labId),
          ),
        );
        const assignedLabNames = myLabsForCourse.map((lid) => labMap.get(lid) ?? lid);

        const participants: Participant[] = coursePraktikanAssignments
          .filter((p) => p.courseId === cls.courseId && p.classId === cls.id)
          .map((p) => {
            const u = userMap.get(p.uid);
            return {
              uid: p.uid,
              nim: u?.nim || '-',
              name: u?.name || 'Praktikan',
              avatarId: u?.avatarId,
              avatarColor: u?.avatarColor,
              labId: p.labId,
              labName: labMap.get(p.labId) ?? p.labId,
            };
          })
          .sort(
            (a, b) =>
              a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }) ||
              a.nim.localeCompare(b.nim),
          );

        return {
          id: cls.id,
          name: cls.name,
          course: courseName,
          courseId: cls.courseId,
          courseName,
          room: cls.room,
          assignedLabIds: myLabsForCourse,
          assignedLabNames,
          participants,
        };
      });

    onData({ classes: visibleClasses, assignedCourseNames });
  };

  Promise.all([getDocs(collection(db, 'courses')), getDocs(collection(db, 'labs'))])
    .then(([coursesSnap, labsSnap]) => {
      if (!active) return;

      courseMap = new Map(
        coursesSnap.docs.map((d) => [
          d.id,
          String(d.data().name ?? d.data().nama_matkul ?? d.id),
        ]),
      );
      labMap = new Map(
        labsSnap.docs.map((d) => [d.id, String(d.data().name ?? d.id)]),
      );
      unsubClasses = onSnapshot(
        query(classesRef, orderBy('name')),
        (snap) => {
          rawClasses = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              courseId: String(data.courseId ?? ''),
              legacyCourse: String(data.course ?? ''),
              room: String(data.room ?? ''),
            };
          });
          emit();
        },
        onError,
      );

      unsubMyAssignments = onSnapshot(
        query(collection(db, 'labAssignments'), where('uid', '==', uid)),
        (snap) => {
          myAsprakAssignments = snap.docs
            .map((d) => d.data())
            .filter((d) => d.role === 'asprak')
            .map((d) => ({
              courseId: String(d.courseId ?? ''),
              labId: String(d.labId ?? ''),
            }))
            .filter((d) => d.courseId !== '');

          const courseIds = Array.from(
            new Set(myAsprakAssignments.map((a) => a.courseId)),
          ).slice(0, 30);
          const scopes = Array.from(new Map(
            myAsprakAssignments
              .filter((assignment) => courseIds.includes(assignment.courseId) && assignment.labId)
              .map((assignment) => [`${assignment.courseId}::${assignment.labId}`, assignment]),
          ).values());
          const nextKey = scopes
            .map((scope) => `${scope.courseId}::${scope.labId}`)
            .sort()
            .join(',');

          if (nextKey !== subscribedScopesKey) {
            subscribedScopesKey = nextKey;
            scopeGeneration += 1;
            const generation = scopeGeneration;
            unsubCourseAssignments.forEach((unsubscribe) => unsubscribe());
            unsubCourseAssignments = [];
            assignmentGroups.clear();
            coursePraktikanAssignments = [];
            userMap.clear();

            if (scopes.length === 0) {
              profileLoadVersion += 1;
              emit();
              return;
            }

            unsubCourseAssignments = scopes.map((scope) => {
              const scopeKey = `${scope.courseId}::${scope.labId}`;
              return onSnapshot(
                query(
                  collection(db, 'labAssignments'),
                  where('role', '==', 'praktikan'),
                  where('courseId', '==', scope.courseId),
                  where('labId', '==', scope.labId),
                ),
                (pSnap) => {
                  if (!active || generation !== scopeGeneration) return;
                  assignmentGroups.set(scopeKey, pSnap.docs.map((d) => ({
                    uid: String(d.data().uid ?? ''),
                    courseId: String(d.data().courseId ?? ''),
                    classId: String(d.data().classId ?? ''),
                    labId: String(d.data().labId ?? ''),
                  })).filter((assignment) => assignment.uid && assignment.classId));
                  coursePraktikanAssignments = Array.from(assignmentGroups.values()).flat();
                  const version = ++profileLoadVersion;
                  const participantUids = Array.from(new Set(coursePraktikanAssignments.map((item) => item.uid)));
                  void Promise.all(participantUids.map(async (participantUid) => {
                    const profile = await getDoc(doc(db, 'users', participantUid));
                    if (!profile.exists()) return null;
                    const data = profile.data();
                    return [participantUid, {
                      name: String(data.name ?? 'Praktikan'),
                      nim: String(data.nim ?? '-'),
                      ...(typeof data.avatarId === 'string' ? { avatarId: data.avatarId } : {}),
                      ...(typeof data.avatarColor === 'string' ? { avatarColor: data.avatarColor } : {}),
                    }] as const;
                  })).then((profiles) => {
                    if (!active || generation !== scopeGeneration || version !== profileLoadVersion) return;
                    const nextUserMap = new Map<string, {
                      name: string;
                      nim: string;
                      avatarId?: string;
                      avatarColor?: string;
                    }>();
                    profiles.forEach((profile) => {
                      if (profile) nextUserMap.set(profile[0], profile[1]);
                    });
                    userMap = nextUserMap;
                    emit();
                  }).catch((error) => {
                    if (active && generation === scopeGeneration && version === profileLoadVersion) {
                      onError(error instanceof Error ? error : new Error(String(error)));
                    }
                  });
                },
                onError,
              );
            });
          } else {
            emit();
          }
        },
        onError,
      );
    })
    .catch((err) => {
      if (active) onError(err instanceof Error ? err : new Error('Gagal memuat data kelas.'));
    });

  return () => {
    active = false;
    unsubClasses?.();
    unsubMyAssignments?.();
    unsubCourseAssignments.forEach((unsubscribe) => unsubscribe());
  };
}

export function createClass(input: ClassInput, uid: string) {
  return addDoc(classesRef, {
    ...input,
    participants: [],
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
}

export function updateClass(id: string, input: ClassInput) {
  return updateDoc(doc(db, 'classes', id), { ...input });
}

export function removeClass(id: string) {
  return deleteDoc(doc(db, 'classes', id));
}

export function saveParticipants(id: string, participants: Participant[]) {
  return updateDoc(doc(db, 'classes', id), { participants });
}