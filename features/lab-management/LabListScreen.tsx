import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { useAuth } from '@/context/auth-context';
import { useAslabScopes } from '@/hooks/use-aslab-scopes';
import { exportLabsToCsv } from '@/services/csv-template-service';
import type { Lab } from '@/types/lab';
import { firebaseErrorMessage } from '@/utils/firebase-error';
import { AslabHeroHeader } from '../aslab/components/AslabHeroHeader';
import { ConfirmModal } from '../asisten/components/ConfirmModal';

import { createLab, deleteLab, updateLab } from './lab-service';
import type { LabInput } from './lab-validation';
import { LabCsvImportModal } from './LabCsvImportModal';
import { LabFormModal } from './LabFormModal';
import { useLabs } from './use-labs';

type IconName = ComponentProps<typeof Ionicons>['name'];

type LabManagerProps = {
  showHeader?: boolean;
  /** Header khusus; kartu aksi akan melayang di bawahnya. */
  header?: ReactNode;
};

export function LabManager({ showHeader = false, header }: LabManagerProps) {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const canManage = profile?.role === 'aslab';

  const scoped = useAslabScopes(canManage ? profile?.uid : undefined);
  const { labs: allLabs, status: labsStatus, errorMessage: labsError, retry } = useLabs();
  const labs = canManage ? allLabs.filter((lab) => scoped.courseIds.includes(lab.courseId)) : allLabs;
  const status = scoped.error ? 'error' : scoped.loading ? 'loading' : labsStatus;
  const errorMessage = scoped.error ?? labsError;
  const [formOpen, setFormOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lab | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ title: string; text: string } | null>(null);

  const failed = status === 'offline' || status === 'error';
  const showEmpty = status === 'ready' && labs.length === 0;

  function openCreate() {
    if (!canManage) return;
    setEditingLab(null);
    setFormOpen(true);
  }

  function openEdit(lab: Lab) {
    if (!canManage) return;
    setEditingLab(lab);
    setFormOpen(true);
  }

  async function handleExportCsv() {
    if (!canManage) return;
    setActionError(null);
    try {
      await exportLabsToCsv(labs);
    } catch (error) {
      setActionError({
        title: 'Gagal mengekspor data',
        text: error instanceof Error ? error.message : 'Terjadi kesalahan saat membuat file CSV.',
      });
    }
  }

  async function confirmDelete() {
    const lab = deleteTarget;
    setDeleteTarget(null);
    if (!lab || !canManage) return;
    setActionError(null);

    if (status === 'offline') {
      setActionError({ title: 'Koneksi bermasalah', text: 'Laboratorium baru bisa dihapus setelah tersambung.' });
      return;
    }

    setDeletingId(lab.id);
    try {
      await deleteLab(lab.id);
    } catch (error) {
      setActionError({ title: 'Gagal menghapus laboratorium', text: firebaseErrorMessage(error) });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSubmit(input: LabInput) {
    if (!canManage) throw new Error('Hanya Asisten Laboratorium yang dapat mengubah data lab.');
    if (status === 'offline') throw new Error('Koneksi bermasalah. Data baru bisa disimpan setelah tersambung.');
    if (editingLab) await updateLab(editingLab.id, input);
    else await createLab(input);
  }

  const floatingActionCard = (
    <View style={styles.actionCard}>
      <View style={styles.actionCardTop}>
        <View style={styles.actionIconBg}>
          <Ionicons name="business" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            {canManage ? 'Kelola Laboratorium' : 'Daftar Laboratorium'}
          </Text>
          <Text style={styles.sectionSub}>
            {status === 'ready' || labs.length > 0
              ? `${labs.length} laboratorium terdaftar`
              : 'Daftar laboratorium presensi'}
          </Text>
        </View>
      </View>

      {canManage ? (
        <View style={styles.headerActions}>
          <Pressable onPress={handleExportCsv} style={[styles.btn, styles.secondaryBtn]}>
            <Ionicons name="download-outline" size={16} color={authColors.navy} />
            <Text style={styles.secondaryBtnText}>Ekspor</Text>
          </Pressable>
          <Pressable onPress={() => setCsvOpen(true)} style={[styles.btn, styles.secondaryBtn]}>
            <Ionicons name="cloud-upload-outline" size={16} color={authColors.navy} />
            <Text style={styles.secondaryBtnText}>Impor</Text>
          </Pressable>
          <Pressable
            onPress={openCreate}
            style={({ pressed }) => [styles.btn, styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="add" size={18} color={authColors.white} />
            <Text style={styles.primaryBtnText}>Tambah</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
      >
        {header ? (
          <>
            {header}
            <View style={styles.floatingCard}>{floatingActionCard}</View>
          </>
        ) : showHeader ? (
          <AslabHeroHeader floatingCard={floatingActionCard} />
        ) : null}

        <View style={styles.content}>
          {!showHeader && !header ? floatingActionCard : null}

          {status === 'loading' ? (
            <View style={styles.loading}>
              <ActivityIndicator color={authColors.navy} />
              <Text style={styles.loadingText}>Memuat laboratorium...</Text>
            </View>
          ) : null}

          {failed ? (
            <Notice
              icon={status === 'offline' ? 'cloud-offline-outline' : 'alert-circle-outline'}
              tone="danger"
              title={status === 'offline' ? 'Koneksi bermasalah' : 'Gagal memuat laboratorium'}
              text={
                status === 'offline'
                  ? 'Data laboratorium belum bisa dimuat dari server.'
                  : (errorMessage ?? 'Terjadi masalah.')
              }
              actionLabel="Coba lagi"
              onAction={retry}
            />
          ) : null}

          {actionError ? (
            <Notice
              icon="alert-circle-outline"
              tone="danger"
              title={actionError.title}
              text={actionError.text}
              actionLabel="Tutup"
              onAction={() => setActionError(null)}
            />
          ) : null}

          {showEmpty ? (
            <Notice
              icon="information-circle-outline"
              tone="info"
              title="Belum ada laboratorium"
              text={
                canManage
                  ? 'Tekan Tambah atau Impor CSV untuk menambahkan laboratorium.'
                  : 'Belum ada data laboratorium yang terdaftar.'
              }
            />
          ) : null}

          {labs.map((lab) => (
            <LabCard
              key={lab.id}
              lab={lab}
              canManage={canManage}
              deleting={deletingId === lab.id}
              onEdit={() => openEdit(lab)}
              onDelete={() => setDeleteTarget(lab)}
            />
          ))}
        </View>
      </ScrollView>

      {canManage ? (
        <>
          <ConfirmModal
            visible={!!deleteTarget}
            title="Hapus laboratorium?"
            message={`${deleteTarget?.name ?? 'Laboratorium ini'} akan dihapus dari daftar. Tindakan ini tidak bisa dibatalkan.`}
            confirmLabel="Ya, Hapus"
            cancelLabel="Batal"
            confirmColor="red"
            onConfirm={confirmDelete}
            onCancel={() => setDeleteTarget(null)}
          />

          <LabFormModal
            visible={formOpen}
            lab={editingLab}
            onClose={() => setFormOpen(false)}
            onSubmit={handleSubmit}
          />
          <LabCsvImportModal visible={csvOpen} onClose={() => setCsvOpen(false)} />
        </>
      ) : null}
    </View>
  );
}

function LabCard({
  lab,
  canManage,
  deleting,
  onEdit,
  onDelete,
}: {
  lab: Lab;
  canManage: boolean;
  deleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardIcon}>
          <Ionicons name="business-outline" size={20} color={authColors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardName}>{lab.name}</Text>
          {lab.locationLabel ? <Text style={styles.cardLoc}>{lab.locationLabel}</Text> : null}
        </View>
        {canManage ? (
          <View style={styles.cardActions}>
            <Pressable onPress={onEdit} disabled={deleting} hitSlop={10} style={styles.cardAction}>
              <Ionicons name="create-outline" size={19} color={authColors.navy} />
            </Pressable>
            <Pressable
              onPress={onDelete}
              disabled={deleting}
              hitSlop={10}
              style={[styles.cardAction, styles.deleteAction]}
            >
              {deleting ? (
                <ActivityIndicator size="small" color={authColors.danger} />
              ) : (
                <Ionicons name="trash-outline" size={19} color={authColors.danger} />
              )}
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.cardRow}>
        <Text style={styles.cardLabel}>Koordinat</Text>
        <Text style={styles.cardValue}>
          {lab.latitude.toFixed(5)}, {lab.longitude.toFixed(5)}
        </Text>
      </View>
      <View style={styles.cardRow}>
        <Text style={styles.cardLabel}>Radius presensi</Text>
        <Text style={styles.cardValue}>{lab.radiusMeters} m</Text>
      </View>
      <View style={styles.cardRow}>
        <Text style={styles.cardLabel}>Toleransi (Grace)</Text>
        <Text style={styles.cardValue}>{lab.graceMinutes} menit</Text>
      </View>
    </View>
  );
}

type NoticeProps = {
  icon: IconName;
  title: string;
  text: string;
  tone: 'danger' | 'info';
  actionLabel?: string;
  onAction?: () => void;
};

function Notice({ icon, title, text, tone, actionLabel, onAction }: NoticeProps) {
  const danger = tone === 'danger';
  return (
    <View style={[styles.notice, danger ? styles.noticeDanger : styles.noticeInfo]}>
      <Ionicons name={icon} size={22} color={danger ? authColors.danger : authColors.navy} />
      <View style={styles.noticeBody}>
        <Text style={styles.noticeTitle}>{title}</Text>
        <Text style={styles.noticeText}>{text}</Text>
        {actionLabel && onAction ? (
          <Pressable style={styles.noticeButton} onPress={onAction}>
            <Text style={styles.noticeButtonText}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  floatingCard: { paddingHorizontal: 20, marginTop: -28 },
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
  sectionTitle: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  sectionSub: { fontSize: 12, color: '#3B4F8C', marginTop: 2, fontWeight: '600' },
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
  loading: { alignItems: 'center', gap: 10, paddingVertical: 40 },
  loadingText: { fontSize: 14, color: authColors.muted },
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EDF5',
  },
  cardName: { fontSize: 16, fontWeight: '800', color: authColors.ink },
  cardLoc: { fontSize: 12, color: '#3B4F8C', fontWeight: '600', marginTop: 1 },
  cardActions: { flexDirection: 'row', gap: 8 },
  cardAction: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EDF5',
  },
  deleteAction: { backgroundColor: authColors.dangerSoft },
  divider: { height: 1, backgroundColor: '#EEF2F6', marginVertical: 2 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  cardLabel: { fontSize: 13, color: '#64748B' },
  cardValue: { fontSize: 13, fontWeight: '700', color: authColors.ink },
  notice: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1 },
  noticeDanger: { backgroundColor: authColors.dangerSoft, borderColor: authColors.danger },
  noticeInfo: { backgroundColor: '#FFFFFF', borderColor: authColors.border },
  noticeBody: { flex: 1, gap: 4 },
  noticeTitle: { fontSize: 14, fontWeight: '700', color: authColors.ink },
  noticeText: { fontSize: 13, lineHeight: 18, color: authColors.ink },
  noticeButton: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#1B2A4E',
  },
  noticeButtonText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
