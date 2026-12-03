import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors } from '@/components/auth-ui';
import type { PracticeSession } from '@/types/attendance';

export type AttendanceModalPhase = 'closed' | 'confirm' | 'success' | 'duplicate' | 'unavailable';

type AttendanceConfirmationModalProps = {
  phase: AttendanceModalPhase;
  session?: PracticeSession;
  attendanceTime?: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onViewHistory: () => void;
};

export function AttendanceConfirmationModal({
  phase,
  session,
  attendanceTime,
  busy = false,
  onClose,
  onConfirm,
  onViewHistory,
}: AttendanceConfirmationModalProps) {
  if (phase === 'closed') return null;
  const isConfirm = phase === 'confirm';
  const isSuccess = phase === 'success';
  const positive = isConfirm || isSuccess;

  const heading = isConfirm
    ? 'Konfirmasi Presensi'
    : isSuccess
      ? 'Presensi Berhasil!'
      : phase === 'duplicate'
        ? 'Presensi Sudah Tercatat'
        : 'Sesi Tidak Tersedia';

  const message = isConfirm
    ? session ? `Catat kehadiran untuk ${session.courseName} · ${session.className}? Lokasi akan diperiksa ulang sebelum disimpan.` : 'Apakah Anda yakin ingin melakukan presensi?'
    : isSuccess
      ? attendanceTime ? `Kehadiranmu tercatat pada ${attendanceTime}.` : 'Kehadiran tersimpan. Waktu server akan muncul di riwayat.'
      : phase === 'duplicate'
        ? 'Kamu hanya dapat melakukan presensi satu kali untuk sesi ini.'
        : 'Presensi hanya dapat dilakukan ketika asisten membuka sesi.';
  // Fase menentukan label tombol dan callback dari layar presensi.
  const primaryLabel = isConfirm
    ? 'Ya, Presensi Sekarang'
    : isSuccess
      ? 'Lihat Riwayat'
      : 'Mengerti';
  const primaryAction = isConfirm ? onConfirm : isSuccess ? onViewHistory : onClose;

  return (
    <Modal
      animationType="slide"
      onRequestClose={() => { if (!busy) onClose(); }}
      statusBarTranslucent
      transparent
      visible
    >
      <Pressable style={styles.overlay} onPress={() => { if (!busy) onClose(); }}>
        <Pressable style={styles.sheet} onPress={() => {}} accessibilityViewIsModal>
          <View style={styles.grabber} />

          <View
            style={[
              styles.icon,
              { backgroundColor: positive ? '#E6F6EC' : authColors.dangerSoft },
            ]}
          >
            <Ionicons
              name={positive ? 'checkmark' : 'alert-circle-outline'}
              size={28}
              color={positive ? authColors.green : authColors.danger}
            />
          </View>

          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.message}>{message}</Text>
          {/* Tampilkan progres selama konfirmasi masih memvalidasi dan menyimpan. */}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} style={styles.primary} onPress={primaryAction}>
            {busy ? <ActivityIndicator color={authColors.white} /> : null}
            <Text style={styles.primaryText}>{busy ? 'Memvalidasi dan menyimpan…' : primaryLabel}</Text>
          </Pressable>

          {isConfirm || isSuccess ? (
            <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={onClose}>
              <Text style={styles.secondaryText}>{isConfirm ? 'Nanti Saja' : 'Tutup'}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: authColors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 10,
  },
  grabber: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: authColors.border,
    marginBottom: 8,
  },
  icon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { color: authColors.ink, fontSize: 18, fontWeight: '800', marginTop: 6 },
  message: {
    color: authColors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 10,
  },
  primary: {
    alignSelf: 'stretch',
    backgroundColor: authColors.navy,
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: authColors.white, fontSize: 16, fontWeight: '800' },
  secondary: { paddingVertical: 10 },
  secondaryText: { color: authColors.muted, fontWeight: '700' },
});
