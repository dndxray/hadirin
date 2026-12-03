import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthButton, AuthError, authColors } from '@/components/auth-ui';
import { downloadCsvTemplate } from '@/services/csv-template-service';
import { CoursePicker } from '../aslab/components/CoursePicker';
import { parseCsvText } from '@/utils/csv';
import { firebaseErrorMessage } from '@/utils/firebase-error';

import { createLab } from './lab-service';
import { validateLabForm, type LabFormErrors, type LabFormValues } from './lab-validation';

type Props = {
  visible: boolean;
  onClose: () => void;
};

type PreviewRow = {
  rowNumber: number;
  raw: Omit<LabFormValues, 'courseId'>;
  included: boolean;
  errors: LabFormErrors;
  isValid: boolean;
  saveStatus?: 'saved' | 'failed';
  saveError?: string;
};

const REQUIRED_HEADERS = ['nama_lab', 'lokasi', 'latitude', 'longitude', 'radius_meter'];

export function LabCsvImportModal({ visible, onClose }: Props) {
  const [courseId, setCourseId] = useState('');
  const [courseError, setCourseError] = useState<string | undefined>();
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previousVisible, setPreviousVisible] = useState(visible);
  if (previousVisible !== visible) {
    setPreviousVisible(visible);
    if (visible) {
      setCourseId('');
      setCourseError(undefined);
      setFileName(null);
      setRows([]);
      setGlobalError(null);
      setSaving(false);
    }
  }

  function revalidateRows(targetCourseId: string, currentRows: PreviewRow[]): PreviewRow[] {
    return currentRows.map((item) => {
      const check = validateLabForm({ ...item.raw, courseId: targetCourseId });
      const { courseId: _ignored, ...rowErrors } = check.errors;
      const isValid = Object.keys(rowErrors).length === 0;
      return {
        ...item,
        errors: rowErrors,
        isValid,
        included: isValid ? item.included : false,
      };
    });
  }

  function handleSelectCourse(newCourseId: string) {
    setCourseId(newCourseId);
    setCourseError(undefined);
    if (rows.length > 0) {
      setRows((prev) => revalidateRows(newCourseId, prev));
    }
  }

  async function handleDownloadTemplate() {
    if (saving) return;
    setGlobalError(null);
    try {
      await downloadCsvTemplate('lab');
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : 'Gagal mengunduh template CSV.');
    }
  }

  async function handlePickFile() {
    if (saving) return;
    setGlobalError(null);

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

      const parsed = parseCsvText(content);
      const missingHeaders = REQUIRED_HEADERS.filter((h) => !parsed.headers.includes(h));
      if (missingHeaders.length > 0) {
        setGlobalError(`Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}`);
        setRows([]);
        setFileName(asset.name);
        return;
      }

      if (parsed.rows.length === 0) {
        setGlobalError('File CSV kosong atau tidak memiliki baris data.');
        setRows([]);
        setFileName(asset.name);
        return;
      }

      const mapped: PreviewRow[] = parsed.rows.map((record, index) => {
        const raw: Omit<LabFormValues, 'courseId'> = {
          name: record.nama_lab ?? '',
          locationLabel: record.lokasi ?? '',
          latitude: record.latitude ?? '',
          longitude: record.longitude ?? '',
          radiusMeters: record.radius_meter ?? '',
          graceMinutes: record.grace_menit?.trim() ? record.grace_menit : '10',
        };
        const check = validateLabForm({ ...raw, courseId: courseId || 'placeholder' });
        const { courseId: _ignored, ...rowErrors } = check.errors;
        const isValid = Object.keys(rowErrors).length === 0;

        return {
          rowNumber: index + 2,
          raw,
          included: isValid,
          errors: rowErrors,
          isValid,
        };
      });

      setFileName(asset.name);
      setRows(mapped);
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : 'Gagal membaca file CSV.');
    }
  }

  function toggleRow(index: number) {
    if (saving) return;
    setRows((prev) =>
      prev.map((item, i) => {
        if (i !== index || !item.isValid || item.saveStatus === 'saved') return item;
        return { ...item, included: !item.included };
      }),
    );
  }

  async function handleConfirmSave() {
    if (saving) return;
    setGlobalError(null);

    if (!courseId) {
      setCourseError('Pilih mata kuliah terlebih dahulu untuk batch ini.');
      return;
    }

    const targets = rows.filter((r) => r.included && r.isValid && r.saveStatus !== 'saved');
    if (targets.length === 0) {
      setGlobalError('Tidak ada baris valid yang dipilih untuk disimpan.');
      return;
    }

    setSaving(true);
    let successCount = 0;

    const updated = [...rows];
    for (let i = 0; i < updated.length; i += 1) {
      const item = updated[i];
      if (!item.included || !item.isValid || item.saveStatus === 'saved') continue;

      const recheck = validateLabForm({ ...item.raw, courseId });
      if (!recheck.input) {
        updated[i] = { ...item, isValid: false, included: false, errors: recheck.errors };
        continue;
      }

      try {
        await createLab(recheck.input);
        updated[i] = { ...item, saveStatus: 'saved', saveError: undefined };
        successCount += 1;
      } catch (error) {
        updated[i] = { ...item, saveStatus: 'failed', saveError: firebaseErrorMessage(error) };
      }
    }

    setRows(updated);
    setSaving(false);

    if (successCount === targets.length) {
      onClose();
    } else {
      setGlobalError(`${successCount} dari ${targets.length} baris berhasil disimpan. Periksa baris yang gagal di bawah.`);
    }
  }

  const readyCount = rows.filter((r) => r.included && r.isValid && r.saveStatus !== 'saved').length;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!saving) onClose(); }}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={() => !saving && onClose()} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Impor CSV Laboratorium</Text>
            <Pressable onPress={() => !saving && onClose()} hitSlop={12}>
              <Ionicons name="close" size={22} color={authColors.muted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <CoursePicker value={courseId} onChange={handleSelectCourse} error={courseError} />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={handleDownloadTemplate} disabled={saving} style={[styles.pickBtn, { flex: 1 }]}>
                <Ionicons name="download-outline" size={18} color={authColors.navy} />
                <Text style={styles.pickText}>Template CSV</Text>
              </Pressable>
              <Pressable onPress={handlePickFile} disabled={saving} style={[styles.pickBtn, { flex: 1.4 }]}>
                <Ionicons name="document-text-outline" size={18} color={authColors.navy} />
                <Text style={styles.pickText} numberOfLines={1}>{fileName ? `File: ${fileName}` : 'Pilih File CSV'}</Text>
              </Pressable>
            </View>

            <AuthError message={globalError} />

            {rows.length > 0 ? (
              <View style={styles.previewBox}>
                <Text style={styles.previewTitle}>
                  Preview Baris ({readyCount} siap disimpan dari {rows.length} baris)
                </Text>
                {rows.map((item, idx) => {
                  const errorMessages = Object.values(item.errors).filter(Boolean);
                  return (
                    <Pressable
                      key={item.rowNumber}
                      onPress={() => toggleRow(idx)}
                      style={[
                        styles.rowCard,
                        !item.isValid && styles.rowInvalid,
                        item.saveStatus === 'saved' && styles.rowSaved,
                      ]}
                    >
                      <View style={styles.rowTop}>
                        <Ionicons
                          name={
                            item.saveStatus === 'saved'
                              ? 'checkmark-circle'
                              : !item.isValid
                                ? 'close-circle'
                                : item.included
                                  ? 'checkbox'
                                  : 'square-outline'
                          }
                          size={20}
                          color={
                            item.saveStatus === 'saved'
                              ? authColors.green
                              : !item.isValid
                                ? authColors.danger
                                : authColors.navy
                          }
                        />
                        <Text style={styles.rowTitle}>
                          Baris {item.rowNumber}: {item.raw.name || '(Nama kosong)'}
                        </Text>
                      </View>

                      <Text style={styles.rowMeta}>
                        {item.raw.locationLabel || '-'} · ({item.raw.latitude}, {item.raw.longitude}) · Radius {item.raw.radiusMeters}m
                      </Text>

                      {errorMessages.length > 0 ? (
                        <Text style={styles.rowError}>{errorMessages.join(' ')}</Text>
                      ) : item.saveStatus === 'failed' ? (
                        <Text style={styles.rowError}>{item.saveError}</Text>
                      ) : item.saveStatus === 'saved' ? (
                        <Text style={styles.rowSuccess}>Tersimpan</Text>
                      ) : !item.included ? (
                        <Text style={styles.rowSkip}>Dilewati (ketuk untuk ikutkan)</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <AuthButton
              title={readyCount > 0 ? `Simpan ${readyCount} Laboratorium` : 'Simpan Batch'}
              loading={saving}
              onPress={handleConfirmSave}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: authColors.white, paddingTop: 18 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
  title: { fontSize: 18, fontWeight: '800', color: authColors.ink },
  body: { padding: 20, gap: 14 },
  pickBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: authColors.navy, backgroundColor: '#F8FAFC' },
  pickText: { fontSize: 14, fontWeight: '700', color: authColors.navy },
  previewBox: { gap: 8 },
  previewTitle: { fontSize: 13, fontWeight: '700', color: authColors.ink },
  rowCard: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: authColors.border, backgroundColor: authColors.white, gap: 4 },
  rowInvalid: { borderColor: authColors.danger, backgroundColor: authColors.dangerSoft },
  rowSaved: { borderColor: authColors.green, backgroundColor: '#F0FDF4' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: authColors.ink },
  rowMeta: { fontSize: 12, color: authColors.muted, paddingLeft: 28 },
  rowError: { fontSize: 12, color: authColors.danger, fontWeight: '600', paddingLeft: 28 },
  rowSuccess: { fontSize: 12, color: authColors.green, fontWeight: '700', paddingLeft: 28 },
  rowSkip: { fontSize: 12, color: authColors.muted, fontStyle: 'italic', paddingLeft: 28 },
});