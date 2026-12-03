import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { BackButton } from '@/components/back-button';
import { StateView } from '@/components/state-view';
import { useAuth } from '@/context/auth-context';
import {
  formatDateTimeId,
  formatRupiah,
  refreshBillPaymentStatus,
  requestFineCheckout,
  subscribeBillAttempts,
  subscribeFineBill,
} from '@/services/payment-service';
import type { FineBill, PaymentAttempt } from '@/types/payment';

export default function DetailTagihanScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ billId?: string }>();
  const billId = typeof params.billId === 'string' ? decodeURIComponent(params.billId) : '';
  const { profile, firebaseUser, loading: authLoading } = useAuth();
  const uid = profile?.role === 'praktikan' && profile.uid === firebaseUser?.uid ? profile.uid : undefined;

  const [bill, setBill] = useState<FineBill | null>(null);
  const [attempts, setAttempts] = useState<PaymentAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attemptsLoading, setAttemptsLoading] = useState(true);
  const [attemptsError, setAttemptsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingReturn, setCheckingReturn] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!uid || !billId) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      setAttemptsLoading(true);
      setAttemptsError(null);
    }, 0);

    const unsubBill = subscribeFineBill(
      billId,
      (data) => {
        setBill(data);
        setLoading(false);
      },
      (msg) => {
        setError(msg);
        setLoading(false);
      }
    );

    const unsubAttempts = subscribeBillAttempts(
      billId,
      uid,
      (list) => {
        setAttempts(list);
        setAttemptsLoading(false);
      },
      (message) => {
        setAttempts([]);
        setAttemptsError(message);
        setAttemptsLoading(false);
      }
    );

    return () => {
      clearTimeout(timer);
      unsubBill();
      unsubAttempts();
    };
  }, [uid, billId, revision]);

  if (authLoading) return <StateView kind="loading" />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'praktikan') return <Redirect href="/home" />;
  if (!billId) {
    return (
      <StateView
        kind="error"
        title="Tagihan tidak valid"
        message="ID tagihan tidak ditemukan."
      />
    );
  }

  const activePending = attempts.find((a) => a.orderId === bill?.activeOrderId && a.status === 'pending');

  async function handleStartCheckout() {
    if (!bill || submitting || bill.status === 'paid') return;
    setSubmitting(true);
    setActionError(null);
    setActionMessage(null);

    try {
      const checkout = await requestFineCheckout(bill.id);
      setActionMessage(
        checkout.resumed
          ? 'Melanjutkan halaman checkout Midtrans Sandbox yang masih aktif...'
          : 'Membuka halaman checkout Midtrans Sandbox...'
      );
      if (Platform.OS === 'web') {
        await WebBrowser.openBrowserAsync(checkout.redirectUrl);
      } else {
        await WebBrowser.openAuthSessionAsync(
          checkout.redirectUrl,
          `hadirin://tagihan/${encodeURIComponent(bill.id)}`
        );
      }

      // SRS-65 & SRS-67: Kembali dari browser tidak otomatis menandai sukses; muat ulang status resmi.
      setCheckingReturn(true);
      const updated = await refreshBillPaymentStatus(bill.id);
      if (updated?.status === 'paid') {
        setActionMessage('Pembayaran telah terverifikasi lunas oleh server.');
      } else if (updated?.latestPaymentStatus === 'pending') {
        setActionMessage(
          'Status masih menunggu verifikasi atau penyelesaian pembayaran. Tekan Muat Ulang Status setelah membayar.'
        );
      } else if (updated?.latestPaymentStatus === 'failed') {
        setActionMessage('Pembayaran belum berhasil. Kamu dapat mencoba bayar ulang.');
      } else {
        setActionMessage('Kamu kembali dari checkout. Status akan diperbarui otomatis setelah webhook terverifikasi.');
      }
    } catch (err: any) {
      setActionError(err?.message || 'Gagal memulai checkout pembayaran.');
    } finally {
      setSubmitting(false);
      setCheckingReturn(false);
    }
  }

  async function handleRefreshStatus() {
    if (!bill || checkingReturn) return;
    setCheckingReturn(true);
    setActionError(null);
    try {
      const updated = await refreshBillPaymentStatus(bill.id);
      if (updated?.status === 'paid') {
        setActionMessage('Tagihan sudah terverifikasi lunas.');
      } else if (updated?.latestPaymentStatus === 'pending') {
        setActionMessage('Pembayaran masih menunggu konfirmasi atau tindakan lanjutan di Midtrans.');
      } else if (updated?.latestPaymentStatus === 'failed') {
        setActionMessage('Percobaan pembayaran terakhir gagal. Silakan coba bayar ulang.');
      } else {
        setActionMessage('Status tagihan berhasil dimuat ulang dari server.');
      }
    } catch (err: any) {
      setActionError(err?.message || 'Gagal memuat ulang status tagihan.');
    } finally {
      setCheckingReturn(false);
    }
  }

  const actionLabel = activePending
    ? 'Lanjutkan Checkout'
    : bill?.latestPaymentStatus === 'failed'
    ? 'Coba Bayar Ulang'
    : 'Bayar Sekarang';

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 36 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
          <View style={styles.inner}>
            <View style={styles.headerRow}>
              <BackButton />
              <Text accessibilityRole="header" style={styles.title}>Detail Tagihan</Text>
              <View style={styles.backPlaceholder} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.inner}>
            {loading ? (
              <StateView kind="loading" message="Memuat detail tagihan..." />
            ) : error ? (
              <StateView
                kind="error"
                title="Gagal memuat detail"
                message={error}
                actionLabel="Coba Lagi"
                onAction={() => setRevision((v) => v + 1)}
              />
            ) : !bill ? (
              <StateView
                kind="empty"
                title="Tagihan tidak ditemukan"
                message="Data tagihan tidak tersedia atau kamu tidak memiliki akses."
              />
            ) : (
              <>
                {/* Kartu Nominal & Status */}
                <View style={styles.card}>
                  <View style={styles.topRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courseName}>{bill.session.courseName}</Text>
                      <Text style={styles.subText}>
                        {bill.session.className}
                        {bill.session.room ? ` · ${bill.session.room}` : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        bill.status === 'paid' ? styles.pillPaid : styles.pillUnpaid,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          bill.status === 'paid' ? styles.textPaid : styles.textUnpaid,
                        ]}
                      >
                        {bill.status === 'paid' ? 'Lunas' : 'Belum Lunas'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.nominal}>{formatRupiah(bill.amountIdr)}</Text>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaRow}>
                      <Ionicons name="calendar-outline" size={16} color={authColors.muted} />
                      <Text style={styles.metaValue}>
                        {bill.session.dateLabel || '-'} {bill.session.timeRange ? `(${bill.session.timeRange})` : ''}
                      </Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Ionicons name="time-outline" size={16} color={authColors.muted} />
                      <Text style={styles.metaValue}>
                        Tagihan dibuat: {formatDateTimeId(bill.createdAt)}
                      </Text>
                    </View>
                    {bill.status === 'paid' ? (
                      <View style={styles.metaRow}>
                        <Ionicons name="checkmark-circle-outline" size={16} color="#15803D" />
                        <Text style={[styles.metaValue, { color: '#15803D', fontWeight: '600' }]}>
                          Dibayar pada: {formatDateTimeId(bill.paidAt)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Instruksi Lanjutan jika Pending */}
                {bill.status === 'unpaid' && bill.latestPaymentStatus === 'pending' ? (
                  <View style={styles.infoBanner}>
                    <Ionicons name="hourglass-outline" size={20} color="#B45309" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoTitle}>Menunggu Penyelesaian Pembayaran</Text>
                      <Text style={styles.infoDesc}>
                        Transaksi Midtrans Sandbox sedang menunggu tindakan atau verifikasi. Lanjutkan checkout yang sama atau muat ulang status setelah membayar.
                      </Text>
                    </View>
                  </View>
                ) : null}

                {actionMessage ? (
                  <View style={styles.noticeBox}>
                    <Ionicons name="information-circle-outline" size={18} color={authColors.navy} />
                    <Text style={styles.noticeText}>{actionMessage}</Text>
                  </View>
                ) : null}

                {actionError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={authColors.danger} />
                    <Text style={styles.errorText}>{actionError}</Text>
                  </View>
                ) : null}

                {/* Aksi Pembayaran */}
                {bill.status === 'unpaid' ? (
                  <View style={styles.actionsWrap}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting || checkingReturn}
                      onPress={() => void handleStartCheckout()}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        (submitting || checkingReturn) && styles.btnDisabled,
                        pressed && { opacity: 0.9 },
                      ]}
                    >
                      {submitting ? (
                        <ActivityIndicator color={authColors.white} />
                      ) : (
                        <>
                          <Ionicons name="card-outline" size={18} color={authColors.white} />
                          <Text style={styles.primaryBtnText}>{actionLabel}</Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      disabled={checkingReturn || submitting}
                      onPress={() => void handleRefreshStatus()}
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        (checkingReturn || submitting) && styles.btnDisabled,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      {checkingReturn ? (
                        <ActivityIndicator color={authColors.navy} />
                      ) : (
                        <>
                          <Ionicons name="refresh-outline" size={18} color={authColors.navy} />
                          <Text style={styles.secondaryBtnText}>Muat Ulang Status</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                ) : null}

                {/* Riwayat Percobaan pada Tagihan Ini */}
                <View style={styles.historySection}>
                  <Text style={styles.sectionTitle}>Riwayat Percobaan Pembayaran</Text>
                  {attemptsLoading ? (
                    <StateView kind="loading" title="Memuat riwayat pembayaran" />
                  ) : attemptsError ? (
                    <StateView kind="error" title="Riwayat belum dapat dimuat" message={attemptsError} actionLabel="Coba lagi" onAction={() => setRevision((value) => value + 1)} />
                  ) : attempts.length === 0 ? (
                    <Text style={styles.emptyAttempts}>Belum ada percobaan pembayaran untuk tagihan ini.</Text>
                  ) : (
                    attempts.map((a) => (
                      <View key={a.id} style={styles.attemptCard}>
                        <View style={styles.attemptTop}>
                          <Text style={styles.attemptOrder}>{a.orderId}</Text>
                          <Text
                            style={[
                              styles.attemptStatus,
                              a.status === 'success'
                                ? { color: '#15803D' }
                                : a.status === 'failed'
                                ? { color: '#B91C1C' }
                                : { color: '#B45309' },
                            ]}
                          >
                            {a.status === 'success'
                              ? 'Berhasil'
                              : a.status === 'failed'
                              ? 'Gagal'
                              : 'Menunggu'}
                          </Text>
                        </View>
                        <Text style={styles.attemptMeta}>
                          {formatRupiah(a.amountIdr)} · {formatDateTimeId(a.verifiedAt ?? a.createdAt)}
                          {a.paymentType ? ` · ${a.paymentType.toUpperCase()}` : ''}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.background },
  inner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: {
    backgroundColor: authColors.navy,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: authColors.white, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  backPlaceholder: { width: 40, height: 40 },
  body: { paddingHorizontal: 20, marginTop: 20 },
  card: {
    backgroundColor: authColors.white,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: authColors.border,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  courseName: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  subText: { fontSize: 13, color: authColors.muted, marginTop: 4 },
  statusPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  pillPaid: { backgroundColor: '#DCFCE7' },
  pillUnpaid: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  textPaid: { color: '#15803D' },
  textUnpaid: { color: '#B91C1C' },
  nominal: { fontSize: 28, fontWeight: '800', color: authColors.navy, marginTop: 14 },
  metaGrid: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaValue: { fontSize: 13, color: authColors.ink, flex: 1 },
  infoBanner: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 14,
  },
  infoTitle: { fontSize: 13, fontWeight: '700', color: '#92400E' },
  infoDesc: { fontSize: 12, color: '#92400E', marginTop: 3, lineHeight: 17 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  noticeText: { flex: 1, fontSize: 13, color: authColors.navy },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  errorText: { flex: 1, fontSize: 13, color: authColors.danger },
  actionsWrap: { marginTop: 16, gap: 10 },
  primaryBtn: {
    backgroundColor: authColors.navy,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: authColors.white, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: authColors.white,
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: authColors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { color: authColors.navy, fontSize: 14, fontWeight: '700' },
  btnDisabled: { opacity: 0.6 },
  historySection: { marginTop: 22, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: authColors.ink },
  emptyAttempts: { fontSize: 13, color: authColors.muted },
  attemptCard: {
    backgroundColor: authColors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: authColors.border,
    gap: 4,
  },
  attemptTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  attemptOrder: { fontSize: 13, fontWeight: '700', color: authColors.ink, flex: 1 },
  attemptStatus: { fontSize: 12, fontWeight: '700' },
  attemptMeta: { fontSize: 12, color: authColors.muted },
});
