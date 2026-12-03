import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AuthButton, AuthError, authColors } from '@/components/auth-ui';
import type {
  PlacementPreviewRow,
  PlacementRole,
  PreviewRowStatus,
} from '@/types/lab-assignment';

type Props = {
  visible: boolean;
  role: PlacementRole;
  courseName: string;
  labName: string;
  classNameLabel?: string;
  rows: PlacementPreviewRow[];
  submitting: boolean;
  error: string | null;
  onEditIdentifier: (rowNumber: number, nextIdentifier: string) => void;
  onToggleSkip?: (rowNumber: number) => void;
  onConfirmSave: () => void;
  onClose: () => void;
};

const STATUS_META: Record<
  PreviewRowStatus,
  { label: string; bg: string; fg: string }
> = {
  valid: { label: 'Valid', bg: '#DCFCE7', fg: '#166534' },
  diedit: { label: 'Diedit', bg: '#DBEAFE', fg: '#1D4ED8' },
  skip: { label: 'Skip', bg: '#FEF3C7', fg: '#92400E' },
  error: { label: 'Error', bg: '#FEE2E2', fg: '#991B1B' },
};

export function PlacementPreview({
  visible,
  role,
  courseName,
  labName,
  classNameLabel,
  rows,
  submitting,
  error,
  onEditIdentifier,
  onToggleSkip,
  onConfirmSave,
  onClose,
}: Props) {
  const [filter, setFilter] = useState<'all' | PreviewRowStatus>('all');
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const counts = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc[r.status] += 1;
        return acc;
      },
      { valid: 0, diedit: 0, skip: 0, error: 0 },
    );
  }, [rows]);

  const savableCount = counts.valid + counts.diedit;

  const filteredRows = useMemo(() => {
    if (filter === 'all') return rows;
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  function startEdit(row: PlacementPreviewRow) {
    setEditingRow(row.rowNumber);
    setDraftValue(row.identifier);
  }

  function applyEdit(rowNumber: number) {
    onEditIdentifier(rowNumber, draftValue);
    setEditingRow(null);
    setDraftValue('');
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                Preview Impor {role === 'praktikan' ? 'Praktikan' : 'Asprak'}
              </Text>
              <Text style={styles.subtitle}>
                {courseName} • {labName}
                {classNameLabel ? ` • ${classNameLabel}` : ''}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={authColors.ink} />
            </Pressable>
          </View>

          <View style={styles.summaryBar}>
            <FilterChip
              label={`Semua (${rows.length})`}
              active={filter === 'all'}
              onPress={() => setFilter('all')}
            />
            <FilterChip
              label={`Valid (${counts.valid})`}
              active={filter === 'valid'}
              onPress={() => setFilter('valid')}
            />
            <FilterChip
              label={`Diedit (${counts.diedit})`}
              active={filter === 'diedit'}
              onPress={() => setFilter('diedit')}
            />
            <FilterChip
              label={`Skip (${counts.skip})`}
              active={filter === 'skip'}
              onPress={() => setFilter('skip')}
            />
            <FilterChip
              label={`Error (${counts.error})`}
              active={filter === 'error'}
              onPress={() => setFilter('error')}
            />
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            nestedScrollEnabled
          >
            {filteredRows.map((row) => {
              const badge = STATUS_META[row.status];
              const isEditing = editingRow === row.rowNumber;

              return (
                <View key={row.rowNumber} style={styles.rowCard}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowNum}>Baris {row.rowNumber}</Text>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.fg }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  {isEditing ? (
                    <View style={styles.editRow}>
                      <TextInput
                        value={draftValue}
                        onChangeText={setDraftValue}
                        placeholder={role === 'praktikan' ? 'Masukkan NIM' : 'Masukkan Email'}
                        autoCapitalize="none"
                        style={styles.editInput}
                      />
                      <Pressable
                        onPress={() => applyEdit(row.rowNumber)}
                        style={styles.saveMiniBtn}
                      >
                        <Text style={styles.saveMiniText}>OK</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setEditingRow(null)}
                        style={styles.cancelMiniBtn}
                      >
                        <Text style={styles.cancelMiniText}>Batal</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.infoRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowPrimary}>
                          {row.name} ({row.identifier || 'Kosong'})
                        </Text>
                        <Text style={styles.rowMessage}>{row.message}</Text>
                      </View>
                      <Pressable
                        onPress={() => startEdit(row)}
                        accessibilityLabel={`Edit baris ${row.rowNumber}`}
                        style={styles.editBtn}
                      >
                        <Ionicons name="create-outline" size={16} color={authColors.navy} />
                      </Pressable>
                      {onToggleSkip && (row.status === 'valid' || row.status === 'diedit' || (row.status === 'skip' && row.skipped)) ? (
                        <Pressable
                          onPress={() => onToggleSkip(row.rowNumber)}
                          accessibilityLabel={row.skipped ? `Ikutkan baris ${row.rowNumber}` : `Lewati baris ${row.rowNumber}`}
                          style={styles.editBtn}
                        >
                          <Ionicons
                            name={row.skipped ? 'add-circle-outline' : 'remove-circle-outline'}
                            size={16}
                            color={row.skipped ? authColors.navy : '#92400E'}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <AuthError message={error} />

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Batal</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <AuthButton
                title={`Simpan ${savableCount} Baris Valid`}
                loading={submitting}
                disabled={savableCount === 0}
                onPress={onConfirmSave}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  subtitle: { fontSize: 12, color: authColors.muted, marginTop: 2 },
  summaryBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: authColors.border,
    backgroundColor: authColors.field,
  },
  chipActive: { backgroundColor: authColors.navy, borderColor: authColors.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: authColors.ink },
  chipTextActive: { color: authColors.white },
  listScroll: { maxHeight: 380 },
  listContent: { gap: 8, paddingVertical: 2 },
  rowCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: authColors.border,
    backgroundColor: '#F8FAFC',
    gap: 6,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowNum: { fontSize: 11, fontWeight: '700', color: authColors.muted },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowPrimary: { fontSize: 13, fontWeight: '700', color: authColors.ink },
  rowMessage: { fontSize: 12, color: authColors.muted, marginTop: 2 },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.white,
    borderWidth: 1,
    borderColor: authColors.border,
  },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  editInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: authColors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: authColors.white,
    fontSize: 13,
  },
  saveMiniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: authColors.navy,
  },
  saveMiniText: { color: authColors.white, fontSize: 12, fontWeight: '700' },
  cancelMiniBtn: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: authColors.field,
  },
  cancelMiniText: { color: authColors.ink, fontSize: 12, fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: authColors.border,
  },
  secondaryText: { fontSize: 14, fontWeight: '700', color: authColors.ink },
});