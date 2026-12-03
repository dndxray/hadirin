import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { collection, onSnapshot } from 'firebase/firestore';

import { authColors } from '@/components/auth-ui';
import { useAuth } from '@/context/auth-context';
import { useAslabScopes } from '@/hooks/use-aslab-scopes';
import { db } from '@/lib/firebase';

type Course = { id: string; name: string };

type Props = {
  value: string;
  onChange: (courseId: string) => void;
  error?: string;
};

export function CoursePicker({ value, onChange, error }: Props) {
  const { profile } = useAuth();
  const scopes = useAslabScopes(profile?.role === 'aslab' ? profile.uid : undefined);
  const [courses, setCourses] = useState<Course[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
  const unsub = onSnapshot(
    collection(db, 'courses'),
    (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, name: d.data().name || 'Tanpa Nama' }));
      setCourses(data);
    },
    (err) => console.warn('[CoursePicker] gagal baca courses:', err.code),
  );
  return () => unsub();
}, []);

  const available = courses.filter((course) => scopes.courseIds.includes(course.id));
  const selected = available.find((c) => c.id === value);

  return (
    <View>
      <Text style={styles.label}>Mata Kuliah</Text>
      <Pressable style={[styles.input, error && styles.inputError]} onPress={() => setOpen(true)}>
        <Text style={[styles.inputText, !selected && { color: '#94A3B8' }]}>
          {selected ? selected.name : 'Pilih Mata Kuliah'}
        </Text>
        <Ionicons name="chevron-down" size={20} color={authColors.muted} />
      </Pressable>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade">
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Pilih Mata Kuliah</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {available.length === 0 ? (
                <Text style={{ textAlign: 'center', color: authColors.muted, marginVertical: 20 }}>
                  {scopes.error ?? (scopes.loading ? 'Memuat mata kuliah...' : 'Belum ada mata kuliah dalam cakupan akunmu.')}
                </Text>
              ) : (
                available.map((c) => (
                  <Pressable
                    key={c.id}
                    style={styles.item}
                    onPress={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                  >
                    <Text style={styles.itemText}>{c.name}</Text>
                    {value === c.id ? (
                      <Ionicons name="checkmark" size={20} color={authColors.navy} />
                    ) : null}
                  </Pressable>
                ))
              )}
            </ScrollView>
            <Pressable style={styles.closeBtn} onPress={() => setOpen(false)}>
              <Text style={styles.closeText}>Tutup</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: authColors.muted, marginBottom: 6 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: authColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
  },
  inputError: { borderColor: authColors.danger },
  inputText: { fontSize: 14, fontWeight: '500', color: authColors.ink },
  errorText: { fontSize: 12, color: authColors.danger, marginTop: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  sheet: { backgroundColor: '#FFF', borderRadius: 20, width: '100%', maxWidth: 400, padding: 20 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: authColors.navy, marginBottom: 16, textAlign: 'center' },
  item: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  itemText: { fontSize: 15, color: authColors.ink, fontWeight: '500' },
  closeBtn: { marginTop: 16, paddingVertical: 12, backgroundColor: '#F1F5F9', borderRadius: 12, alignItems: 'center' },
  closeText: { color: authColors.muted, fontWeight: '700', fontSize: 14 },
});
