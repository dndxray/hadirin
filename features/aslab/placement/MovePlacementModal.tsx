import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthButton, AuthError, AuthField, authColors } from '@/components/auth-ui';
import {
  fetchCourseClasses,
  moveLabAssignment,
  type CourseClassItem,
} from '@/services/lab-assignment-service';
import type { Lab } from '@/types/lab';
import type { EnrichedLabAssignment } from '@/types/lab-assignment';
import { firebaseErrorMessage } from '@/utils/firebase-error';

type Props = {
  visible: boolean;
  assignment: EnrichedLabAssignment | null;
  labs: Lab[];
  onClose: () => void;
};

export function MovePlacementModal({
  visible,
  assignment,
  labs,
  onClose,
}: Props) {
  const [toLabId, setToLabId] = useState('');
  const [toClassId, setToClassId] = useState('');
  const [reason, setReason] = useState('');
  const [classes, setClasses] = useState<CourseClassItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const courseLabs = labs.filter((l) => l.courseId === assignment?.courseId);

  const activeAssignmentId = visible ? assignment?.id ?? null : null;
  const [previousAssignmentId, setPreviousAssignmentId] = useState<string | null>(null);
  if (previousAssignmentId !== activeAssignmentId) {
    setPreviousAssignmentId(activeAssignmentId);
    if (visible && assignment) {
      setToLabId(courseLabs.find((lab) => lab.id !== assignment.labId)?.id ?? assignment.labId);
      setToClassId(assignment.classId ?? '');
      setReason('');
      setClasses([]);
      setError(null);
    }
  }

  const classCourseId = visible && assignment?.role === 'praktikan' ? assignment.courseId : '';
  useEffect(() => {
    if (!classCourseId) return;
    let active = true;
    fetchCourseClasses(classCourseId)
      .then((list) => {
        if (active) setClasses(list);
      })
      .catch(() => {
        if (active) setClasses([]);
      });
    return () => {
      active = false;
    };
  }, [classCourseId, activeAssignmentId]);

  if (!assignment) return null;

  async function handleMove() {
    if (!assignment) return;
    if (!toLabId) {
      setError('Pilih laboratorium tujuan.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await moveLabAssignment({
        assignmentId: assignment.id,
        toLabId,
        ...(assignment.role === 'praktikan' ? { toClassId } : {}),
        reason,
      });
      onClose();
    } catch (e) {
      setError(
        e instanceof Error && !('code' in e) ? e.message : firebaseErrorMessage(e),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Pindah Laboratorium</Text>
              <Text style={styles.subtitle}>
                {assignment.userName} ({assignment.userNim ?? assignment.userEmail})
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={authColors.ink} />
            </Pressable>
          </View>

          <View style={styles.infoBanner}>
            <Ionicons name="information-circle-outline" size={18} color={authColors.navy} />
            <Text style={styles.infoText}>
              Perpindahan dicatat ke riwayat dan berlaku untuk sesi berikutnya. Sesi yang sudah berstatus open tetap memakai snapshot lama.
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Lab Tujuan</Text>
            <View style={styles.chipWrap}>
              {courseLabs.map((lab) => (
                <Pressable
                  key={lab.id}
                  onPress={() => setToLabId(lab.id)}
                  style={[styles.chip, toLabId === lab.id && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      toLabId === lab.id && styles.chipTextActive,
                    ]}
                  >
                    {lab.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {assignment.role === 'praktikan' && classes.length > 0 ? (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Kelas</Text>
              <View style={styles.chipWrap}>
                {classes.map((cls) => (
                  <Pressable
                    key={cls.id}
                    onPress={() => setToClassId(cls.id)}
                    style={[styles.chip, toClassId === cls.id && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        toClassId === cls.id && styles.chipTextActive,
                      ]}
                    >
                      {cls.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <AuthField
            label="Catatan perpindahan (opsional)"
            icon="document-text-outline"
            value={reason}
            onChangeText={setReason}
            placeholder="Contoh: Penyesuaian kapasitas lab"
          />

          <AuthError message={error} />

          <AuthButton
            title="Konfirmasi Pindah Lab"
            loading={submitting}
            onPress={handleMove}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: authColors.white,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  subtitle: { fontSize: 13, color: authColors.muted, marginTop: 2 },
  infoBanner: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: authColors.field,
  },
  infoText: { flex: 1, fontSize: 12, lineHeight: 17, color: authColors.ink },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontWeight: '700', color: authColors.ink },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: authColors.border,
    backgroundColor: authColors.field,
  },
  chipActive: { backgroundColor: authColors.navy, borderColor: authColors.navy },
  chipText: { fontSize: 13, fontWeight: '700', color: authColors.ink },
  chipTextActive: { color: authColors.white },
});