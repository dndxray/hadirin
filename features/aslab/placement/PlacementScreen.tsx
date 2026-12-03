import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthError, authColors } from '@/components/auth-ui';
import { useAuth } from '@/context/auth-context';
import { useAslabScopes } from '@/hooks/use-aslab-scopes';
import { useLabAssignments } from '@/hooks/use-lab-assignments';
import { downloadCsvTemplate } from '@/services/csv-template-service';
import {
  fetchCourseClasses,
  saveLabAssignments,
  type CourseClassItem,
} from '@/services/lab-assignment-service';
import type {
  EnrichedLabAssignment,
  PlacementRole,
} from '@/types/lab-assignment';
import { firebaseErrorMessage } from '@/utils/firebase-error';
import { useLabs } from '../../lab-management/use-labs';
import { AslabPageHeader } from '../components/AslabPageHeader';
import { CoursePicker } from '../components/CoursePicker';
import { MovePlacementModal } from './MovePlacementModal';
import {
  loadUserLookupDirectory,
  parsePlacementCsv,
  validatePlacementRows,
  type RawPlacementCsvRow,
  type UserLookupDirectory,
} from './placement-csv';
import { PlacementFormModal } from './PlacementFormModal';
import { PlacementPreview } from './PlacementPreview';

export function PlacementScreen() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const scopes = useAslabScopes(profile?.uid);
  const { labs } = useLabs();
  const [requestedCourseId, setCourseId] = useState('');
  const courseId = requestedCourseId || scopes.courseIds[0] || labs[0]?.courseId || '';
  const [role, setRole] = useState<PlacementRole>('praktikan');
  const [requestedLabId, setSelectedLabId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [classes, setClasses] = useState<CourseClassItem[]>([]);

  const { assignments, loading, error, retry } = useLabAssignments(courseId);

  const [formOpen, setFormOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<EnrichedLabAssignment | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [rawCsvRows, setRawCsvRows] = useState<RawPlacementCsvRow[]>([]);
  const [directory, setDirectory] = useState<UserLookupDirectory | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const courseLabs = useMemo(
    () => labs.filter((l) => l.courseId === courseId),
    [labs, courseId],
  );

  const selectedLabId =
    courseLabs.find((lab) => lab.id === requestedLabId)?.id ?? courseLabs[0]?.id ?? '';

  useEffect(() => {
    let active = true;
    fetchCourseClasses(courseId)
      .then((list) => {
        if (!active) return;
        setClasses(list);
        setSelectedClassId(list[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setClasses([]);
      });
    return () => {
      active = false;
    };
  }, [courseId]);

  const visibleAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (a.role !== role) return false;
      if (selectedLabId && a.labId !== selectedLabId) return false;
      if (role === 'praktikan' && selectedClassId && a.classId !== selectedClassId) {
        return false;
      }
      return true;
    });
  }, [assignments, role, selectedLabId, selectedClassId]);

  const labNameMap = useMemo(() => {
    const map = new Map<string, string>();
    labs.forEach((l) => map.set(l.id, l.name));
    return map;
  }, [labs]);

  const classNameMap = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classes]);

  const previewRows = useMemo(() => {
    if (!directory || !selectedLabId) return [];
    return validatePlacementRows({
      rows: rawCsvRows,
      role,
      targetLabId: selectedLabId,
      targetClassId: role === 'praktikan' ? selectedClassId : undefined,
      directory,
      existingAssignments: assignments,
    });
  }, [rawCsvRows, role, selectedLabId, selectedClassId, directory, assignments]);

  async function handleDownloadTemplate() {
    setActionError(null);
    try {
      await downloadCsvTemplate(role);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Gagal mengunduh template CSV.');
    }
  }

  async function handlePickCsv() {
    setActionError(null);
    setImportError(null);

    if (!courseId || !selectedLabId) {
      setActionError('Pilih mata kuliah dan laboratorium tujuan terlebih dahulu sebelum impor CSV.');
      return;
    }
    if (role === 'praktikan' && !selectedClassId) {
      setActionError('Pilih kelas tujuan terlebih dahulu sebelum impor CSV praktikan.');
      return;
    }

    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/csv', '*/*'],
        copyToCacheDirectory: true,
      });

      if (picked.canceled || !picked.assets?.[0]) return;

      const asset = picked.assets[0];
      let content = '';
      if (Platform.OS === 'web') {
        const res = await fetch(asset.uri);
        content = await res.text();
      } else {
        content = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }

      const parsed = parsePlacementCsv(content, role);
      const lookup = await loadUserLookupDirectory(courseId, role, parsed.map((row) => row.identifier));

      setRawCsvRows(parsed);
      setDirectory(lookup);
      setPreviewOpen(true);
    } catch (e) {
      setActionError(
        e instanceof Error && !('code' in e) ? e.message : firebaseErrorMessage(e),
      );
    }
  }

  async function handleEditPreviewRow(rowNumber: number, nextIdentifier: string) {
    setRawCsvRows((prev) =>
      prev.map((r) =>
        r.rowNumber === rowNumber
          ? { ...r, identifier: nextIdentifier.trim(), edited: true, skipped: false }
          : r,
      ),
    );
    setImportError(null);
    try {
      const lookup = await loadUserLookupDirectory(courseId, role, [nextIdentifier]);
      setDirectory((current) => current ? {
        byNim: new Map([...current.byNim, ...lookup.byNim]),
        byEmail: new Map([...current.byEmail, ...lookup.byEmail]),
      } : lookup);
    } catch (error) {
      setImportError(firebaseErrorMessage(error));
    }
  }

  function handleToggleSkipRow(rowNumber: number) {
    setRawCsvRows((prev) =>
      prev.map((r) => (r.rowNumber === rowNumber ? { ...r, skipped: !r.skipped } : r)),
    );
  }

  async function handleConfirmImport() {
    const savable = previewRows.filter(
      (r) => (r.status === 'valid' || r.status === 'diedit') && !!r.uid,
    );
    if (savable.length === 0) return;

    setImporting(true);
    setImportError(null);
    try {
      const result = await saveLabAssignments(
        savable.map((r) => ({
          uid: r.uid!,
          role,
          courseId,
          ...(role === 'praktikan' ? { classId: selectedClassId } : {}),
          labId: selectedLabId,
        })),
      );
      if (result.errors.length) {
        const rows = result.errors.map(({ index, message }) => `Baris ${savable[index].rowNumber}. ${message}`);
        setImportError(`${result.saved} tersimpan, ${result.skipped} sudah sesuai, ${rows.length} gagal. ${rows.join(' ')}`);
        return;
      }
      setPreviewOpen(false);
      setRawCsvRows([]);
    } catch (e) {
      setImportError(
        e instanceof Error && !('code' in e) ? e.message : firebaseErrorMessage(e),
      );
    } finally {
      setImporting(false);
    }
  }

  const floatingActionCard = (
    <View style={styles.actionCard}>
      <View style={styles.actionCardTop}>
        <View style={styles.actionIconBg}>
          <Ionicons name="people" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Penempatan Lab</Text>
          <Text style={styles.subtitle}>Distribusi praktikan & asprak per matkul</Text>
        </View>
      </View>

      <View style={styles.headerActions}>
        <Pressable onPress={handleDownloadTemplate} style={[styles.btn, styles.secondaryBtn]}>
          <Ionicons name="download-outline" size={16} color={authColors.navy} />
          <Text style={styles.secondaryBtnText}>Template</Text>
        </Pressable>
        <Pressable onPress={handlePickCsv} style={[styles.btn, styles.secondaryBtn]}>
          <Ionicons name="cloud-upload-outline" size={16} color={authColors.navy} />
          <Text style={styles.secondaryBtnText}>Impor CSV</Text>
        </Pressable>
        <Pressable onPress={() => setFormOpen(true)} style={[styles.btn, styles.primaryBtn]}>
          <Ionicons name="add" size={18} color={authColors.white} />
          <Text style={styles.primaryBtnText}>Tambah</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
      >
        <AslabPageHeader title="Penempatan" subtitle="Atur lab praktikan dan asprak" />
        <View style={{ paddingHorizontal: 20, marginTop: -28 }}>{floatingActionCard}</View>

        <View style={styles.content}>
          <View style={styles.filterCard}>
            <CoursePicker value={courseId} onChange={setCourseId} />

            <Text style={[styles.filterLabel, { marginTop: 8 }]}>Peran</Text>
            <View style={styles.segmentRow}>
              {(['praktikan', 'asprak'] as PlacementRole[]).map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setRole(item)}
                  style={[styles.segmentBtn, role === item && styles.segmentBtnActive]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      role === item && styles.segmentTextActive,
                    ]}
                  >
                    {item === 'praktikan' ? 'Praktikan' : 'Asprak'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.filterLabel, { marginTop: 8 }]}>
              Laboratorium (Filter & Target CSV)
            </Text>
            <View style={styles.chipWrap}>
              {courseLabs.map((lab) => (
                <Pressable
                  key={lab.id}
                  onPress={() => setSelectedLabId(lab.id)}
                  style={[styles.chip, selectedLabId === lab.id && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedLabId === lab.id && styles.chipTextActive,
                    ]}
                  >
                    {lab.name}
                  </Text>
                </Pressable>
              ))}
            </View>

            {role === 'praktikan' && classes.length > 0 ? (
              <>
                <Text style={[styles.filterLabel, { marginTop: 8 }]}>
                  Kelas (Filter & Target CSV)
                </Text>
                <View style={styles.chipWrap}>
                  {classes.map((cls) => (
                    <Pressable
                      key={cls.id}
                      onPress={() => setSelectedClassId(cls.id)}
                      style={[
                        styles.chip,
                        selectedClassId === cls.id && styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selectedClassId === cls.id && styles.chipTextActive,
                        ]}
                      >
                        {cls.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </View>

          <AuthError message={actionError ?? error} />

          {error ? (
            <Pressable onPress={retry} style={styles.retryBtn}>
              <Text style={styles.retryText}>Muat ulang</Text>
            </Pressable>
          ) : null}

          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator color={authColors.navy} />
              <Text style={styles.mutedText}>Memuat penempatan...</Text>
            </View>
          ) : visibleAssignments.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={28} color={authColors.muted} />
              <Text style={styles.emptyTitle}>
                {courseId ? 'Belum ada penempatan' : 'Pilih mata kuliah'}
              </Text>
              <Text style={styles.mutedText}>
                {courseId
                  ? `Gunakan tombol Tambah atau Impor CSV untuk menempatkan ${role}.`
                  : 'Pilih mata kuliah di atas untuk melihat daftar penempatan.'}
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeading}>
                  Daftar {role === 'praktikan' ? 'Praktikan' : 'Asprak'}
                </Text>
                <Text style={styles.countBadge}>{visibleAssignments.length} orang</Text>
              </View>

              {visibleAssignments.map((item) => (
                <View key={item.id} style={styles.itemCard}>
                  <View style={styles.avatarBadge}>
                    <Ionicons
                      name={item.role === 'praktikan' ? 'person' : 'clipboard'}
                      size={18}
                      color={authColors.navy}
                    />
                  </View>

                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.itemName}>{item.userName}</Text>
                    <Text style={styles.itemSub}>
                      {item.role === 'praktikan'
                        ? `NIM: ${item.userNim ?? '-'}`
                        : item.userEmail}
                    </Text>
                    <View style={styles.metaRow}>
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>
                          {labNameMap.get(item.labId) ?? item.labId}
                        </Text>
                      </View>
                      {item.classId ? (
                        <View style={styles.tag}>
                          <Text style={styles.tagText}>
                            {classNameMap.get(item.classId) ?? item.classId}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setMoveTarget(item)}
                    style={styles.moveBtn}
                  >
                    <Ionicons name="swap-horizontal" size={16} color={authColors.navy} />
                    <Text style={styles.moveBtnText}>Pindah</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <PlacementFormModal
        visible={formOpen}
        defaultCourseId={courseId}
        defaultRole={role}
        labs={labs}
        onClose={() => setFormOpen(false)}
      />

      <MovePlacementModal
        visible={!!moveTarget}
        assignment={moveTarget}
        labs={labs}
        onClose={() => setMoveTarget(null)}
      />

      <PlacementPreview
        visible={previewOpen}
        role={role}
        courseName={courseId.toUpperCase()}
        labName={labNameMap.get(selectedLabId) ?? selectedLabId}
        classNameLabel={
          role === 'praktikan'
            ? (classNameMap.get(selectedClassId) ?? selectedClassId)
            : undefined
        }
        rows={previewRows}
        submitting={importing}
        error={importError}
        onEditIdentifier={handleEditPreviewRow}
        onToggleSkip={handleToggleSkipRow}
        onConfirmSave={handleConfirmImport}
        onClose={() => setPreviewOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  actionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    gap: 14,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 5,
  },
  actionCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionIconBg: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#1B2A4E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  subtitle: { fontSize: 12, color: '#3B4F8C', marginTop: 2, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 12,
  },
  secondaryBtn: { backgroundColor: '#E8EDF5' },
  secondaryBtnText: { fontSize: 13, fontWeight: '700', color: authColors.navy },
  primaryBtn: { backgroundColor: '#1B2A4E' },
  primaryBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  content: { paddingHorizontal: 20, paddingTop: 18, gap: 14 },
  filterCard: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    gap: 6,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  filterLabel: { fontSize: 12, fontWeight: '800', color: '#3B4F8C' },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#E8EDF5',
  },
  segmentBtnActive: { backgroundColor: '#1B2A4E' },
  segmentText: { fontSize: 13, fontWeight: '700', color: authColors.navy },
  segmentTextActive: { color: '#FFFFFF' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#E8EDF5',
  },
  chipActive: { backgroundColor: '#1B2A4E' },
  chipText: { fontSize: 12, fontWeight: '700', color: authColors.navy },
  chipTextActive: { color: '#FFFFFF' },
  centered: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  mutedText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  emptyCard: {
    alignItems: 'center',
    padding: 28,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    gap: 6,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionHeading: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  countBadge: { fontSize: 12, fontWeight: '700', color: '#2F5BEA' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  avatarBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#E8EDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  itemSub: { fontSize: 12, color: '#64748B' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#E8EDF5',
  },
  tagText: { fontSize: 11, fontWeight: '700', color: '#3B4F8C' },
  moveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#E8EDF5',
  },
  moveBtnText: { fontSize: 12, fontWeight: '700', color: authColors.navy },
  retryBtn: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#1B2A4E',
  },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
