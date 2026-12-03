import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  AuthButton,
  AuthError,
  AuthField,
  AuthOptionGroup,
  authColors,
} from '@/components/auth-ui';
import {
  fetchCourseClasses,
  resolvePlacementAccount,
  saveLabAssignments,
  type CourseClassItem,
} from '@/services/lab-assignment-service';
import type { Lab } from '@/types/lab';
import type { PlacementRole } from '@/types/lab-assignment';
import { firebaseErrorMessage } from '@/utils/firebase-error';
import { CoursePicker } from '../components/CoursePicker';

type Props = {
  visible: boolean;
  defaultCourseId: string;
  defaultRole: PlacementRole;
  labs: Lab[];
  onClose: () => void;
};

export function PlacementFormModal({
  visible,
  defaultCourseId,
  defaultRole,
  labs,
  onClose,
}: Props) {
  const [role, setRole] = useState<PlacementRole>(defaultRole);
  const [courseId, setCourseId] = useState(defaultCourseId);
  const [classId, setClassId] = useState('');
  const [requestedLabId, setLabId] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [classes, setClasses] = useState<CourseClassItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaults = visible ? defaultRole + '/' + defaultCourseId : null;
  const [previousDefaults, setPreviousDefaults] = useState(defaults);
  if (previousDefaults !== defaults) {
    setPreviousDefaults(defaults);
    if (visible) {
      setRole(defaultRole);
      setCourseId(defaultCourseId);
      setIdentifier('');
      setError(null);
    }
  }

  const filteredLabs = labs.filter((lab) => lab.courseId === courseId);
  const labId = filteredLabs.find((lab) => lab.id === requestedLabId)?.id ?? filteredLabs[0]?.id ?? '';

  useEffect(() => {
    let active = true;
    fetchCourseClasses(courseId)
      .then((list) => {
        if (!active) return;
        setClasses(list);
        setClassId(list[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setClasses([]);
      });
    return () => {
      active = false;
    };
  }, [courseId]);

  async function handleSubmit() {
    if (!courseId) {
      setError('Pilih mata kuliah terlebih dahulu.');
      return;
    }
    if (!labId) {
      setError('Pilih laboratorium tujuan.');
      return;
    }
    if (role === 'praktikan' && !classId.trim()) {
      setError('Pilih kelas terlebih dahulu.');
      return;
    }
    if (!identifier.trim()) {
      setError(role === 'praktikan' ? 'NIM praktikan wajib diisi.' : 'Email asprak wajib diisi.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const account = await resolvePlacementAccount(courseId, role, identifier);
      const result = await saveLabAssignments([
        {
          uid: account.uid,
          role,
          courseId,
          ...(role === 'praktikan' ? { classId } : {}),
          labId,
        },
      ]);
      if (result.errors[0]) throw new Error(result.errors[0].message);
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
            <Text style={styles.title}>Tambah Penempatan</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={authColors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <AuthOptionGroup
              label="Peran"
              options={[
                { value: 'praktikan', label: 'Praktikan', icon: 'school-outline' },
                { value: 'asprak', label: 'Asprak', icon: 'clipboard-outline' },
              ]}
              value={role}
              onChange={setRole}
            />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mata Kuliah</Text>
              <CoursePicker value={courseId} onChange={setCourseId} />
            </View>

            {role === 'praktikan' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Kelas</Text>
                {classes.length > 0 ? (
                  <View style={styles.chipWrap}>
                    {classes.map((cls) => (
                      <Pressable
                        key={cls.id}
                        onPress={() => setClassId(cls.id)}
                        style={[styles.chip, classId === cls.id && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            classId === cls.id && styles.chipTextActive,
                          ]}
                        >
                          {cls.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <AuthField
                    label="ID Kelas"
                    icon="people-outline"
                    value={classId}
                    onChangeText={setClassId}
                    placeholder="Contoh: web-a"
                  />
                )}
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Laboratorium</Text>
              {filteredLabs.length === 0 ? (
                <Text style={styles.emptyHint}>
                  Belum ada lab untuk mata kuliah ini.
                </Text>
              ) : (
                <View style={styles.chipWrap}>
                  {filteredLabs.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => setLabId(item.id)}
                      style={[styles.chip, labId === item.id && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          labId === item.id && styles.chipTextActive,
                        ]}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <AuthField
              label={role === 'praktikan' ? 'NIM Praktikan' : 'Email Asprak'}
              icon={role === 'praktikan' ? 'id-card-outline' : 'mail-outline'}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={
                role === 'praktikan' ? '24060124140165' : 'asprak@gmail.com'
              }
              autoCapitalize="none"
            />

            <AuthError message={error} />

            <AuthButton
              title="Simpan Penempatan"
              loading={submitting}
              onPress={handleSubmit}
            />
          </ScrollView>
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
    maxHeight: '88%',
    backgroundColor: authColors.white,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  body: { gap: 14, paddingBottom: 8 },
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
  emptyHint: { fontSize: 13, color: authColors.danger },
});
