import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { BackButton } from '@/components/back-button';
import { StateView } from '@/components/state-view';
import { useAuth } from '@/context/auth-context';
import {
  formatDateTimeId,
  formatRupiah,
  subscribeFineBills,
  subscribePaymentAttempts,
} from '@/services/payment-service';
import type { FineBill, PaymentAttempt } from '@/types/payment';

type ActiveTab = 'bills' | 'history';

function billStatusBadge(bill: FineBill) {
  if (bill.status === 'paid') {
    return { label: 'Lunas', bg: '#DCFCE7', fg: '#15803D' };
  }
  if (bill.latestPaymentStatus === 'pending') {
    return { label: 'Menunggu Bayar', bg: '#FEF3C7', fg: '#B45309' };
  }
  if (bill.latestPaymentStatus === 'failed') {
    return { label: 'Gagal · Coba Ulang', bg: '#FEE2E2', fg: '#B91C1C' };
  }
  return { label: 'Belum Lunas', bg: '#FEE2E2', fg: '#B91C1C' };
}

function attemptStatusBadge(status: PaymentAttempt['status']) {
  if (status === 'success') return { label: 'Berhasil', bg: '#DCFCE7', fg: '#15803D' };
  if (status === 'failed') return { label: 'Gagal', bg: '#FEE2E2', fg: '#B91C1C' };
  return { label: 'Menunggu', bg: '#FEF3C7', fg: '#B45309' };
}

export default function TagihanScreen() {
  const insets = useSafeAreaInsets();
  const { profile, firebaseUser, loading: authLoading } = useAuth();
  const uid = profile?.role === 'praktikan' && profile.uid === firebaseUser?.uid ? profile.uid : undefined;

  const [activeTab, setActiveTab] = useState<ActiveTab>('bills');
  const [bills, setBills] = useState<FineBill[]>([]);
  const [attempts, setAttempts] = useState<PaymentAttempt[]>([]);
  const [loadingBills, setLoadingBills] = useState(true);
  const [loadingAttempts, setLoadingAttempts] = useState(true);
  const [billsError, setBillsError] = useState<string | null>(null);
  const [attemptsError, setAttemptsError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!uid) return;
    const loadingId = setTimeout(() => {
      setLoadingBills(true);
      setLoadingAttempts(true);
      setBillsError(null);
      setAttemptsError(null);
    }, 0);

    const unsubBills = subscribeFineBills(
      uid,
      (data) => {
        setBills(data);
        setLoadingBills(false);
        setBillsError(null);
      },
      (msg) => {
        setBillsError(msg);
        setLoadingBills(false);
      }
    );

    const unsubAttempts = subscribePaymentAttempts(
      uid,
      (data) => {
        setAttempts(data);
        setLoadingAttempts(false);
        setAttemptsError(null);
      },
      (msg) => {
        setAttemptsError(msg);
        setLoadingAttempts(false);
      }
    );

    return () => {
      clearTimeout(loadingId);
      unsubBills();
      unsubAttempts();
    };
  }, [uid, revision]);

  if (authLoading) return <StateView kind="loading" />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'praktikan') return <Redirect href="/home" />;

  const unpaidBills = bills.filter((b) => b.status === 'unpaid');
  const totalUnpaid = unpaidBills.reduce((acc, b) => acc + b.amountIdr, 0);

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
              <Text accessibilityRole="header" style={styles.title}>Tagihan Denda</Text>
              <View style={styles.backPlaceholder} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.inner}>
            {/* Ringkasan Denda */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryLabel}>Total Belum Lunas</Text>
                  <Text style={styles.summaryValue}>{formatRupiah(totalUnpaid)}</Text>
                </View>
                <View style={styles.summaryPill}>
                  <Text style={styles.summaryPillText}>{unpaidBills.length} tagihan</Text>
                </View>
              </View>
            </View>

            {/* Tab Tagihan vs Riwayat Transaksi */}
            <View style={styles.segmentWrap}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'bills' }}
                onPress={() => setActiveTab('bills')}
                style={[styles.segmentBtn, activeTab === 'bills' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, activeTab === 'bills' && styles.segmentTextActive]}>
                  Tagihan ({bills.length})
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'history' }}
                onPress={() => setActiveTab('history')}
                style={[styles.segmentBtn, activeTab === 'history' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, activeTab === 'history' && styles.segmentTextActive]}>
                  Riwayat Bayar ({attempts.length})
                </Text>
              </Pressable>
            </View>

            {activeTab === 'bills' ? (
              loadingBills ? (
                <View style={styles.stateBox}>
                  <StateView kind="loading" message="Memuat daftar tagihan denda..." />
                </View>
              ) : billsError ? (
                <View style={styles.stateBox}>
                  <StateView
                    kind="error"
                    title="Gagal memuat tagihan"
                    message={billsError}
                    actionLabel="Coba Lagi"
                    onAction={() => setRevision((v) => v + 1)}
                  />
                </View>
              ) : bills.length === 0 ? (
                <View style={styles.stateBox}>
                  <StateView
                    kind="empty"
                    title="Tidak ada tagihan denda"
                    message="Kamu belum memiliki catatan tagihan keterlambatan praktikum."
                  />
                </View>
              ) : (
                <View style={styles.list}>
                  {bills.map((bill) => {
                    const badge = billStatusBadge(bill);
                    return (
                      <Pressable
                        key={bill.id}
                        accessibilityRole="button"
                        onPress={() => router.push(`/tagihan/${encodeURIComponent(bill.id)}` as any)}
                        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                      >
                        <View style={styles.cardTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle} numberOfLines={2}>
                              {bill.session.courseName}
                            </Text>
                            <Text style={styles.cardMeta}>
                              {bill.session.className}
                              {bill.session.dateLabel ? ` · ${bill.session.dateLabel}` : ''}
                            </Text>
                          </View>
                          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                            <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
                          </View>
                        </View>

                        <View style={styles.cardFooter}>
                          <View>
                            <Text style={styles.amountText}>{formatRupiah(bill.amountIdr)}</Text>
                            <Text style={styles.dateText}>
                              Dibuat {formatDateTimeId(bill.createdAt)}
                            </Text>
                          </View>
                          <View style={styles.ctaWrap}>
                            <Text style={styles.ctaText}>
                              {bill.status === 'paid'
                                ? 'Detail'
                                : bill.latestPaymentStatus === 'pending'
                                ? 'Lanjutkan'
                                : bill.latestPaymentStatus === 'failed'
                                ? 'Coba Lagi'
                                : 'Bayar'}
                            </Text>
                            <Ionicons name="chevron-forward" size={16} color={authColors.navy} />
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )
            ) : loadingAttempts ? (
              <View style={styles.stateBox}>
                <StateView kind="loading" message="Memuat riwayat transaksi pembayaran..." />
              </View>
            ) : attemptsError ? (
              <View style={styles.stateBox}>
                <StateView
                  kind="error"
                  title="Gagal memuat riwayat"
                  message={attemptsError}
                  actionLabel="Coba Lagi"
                  onAction={() => setRevision((v) => v + 1)}
                />
              </View>
            ) : attempts.length === 0 ? (
              <View style={styles.stateBox}>
                <StateView
                  kind="empty"
                  title="Belum ada transaksi"
                  message="Riwayat percobaan dan hasil pembayaran denda akan muncul di sini."
                />
              </View>
            ) : (
              <View style={styles.list}>
                {attempts.map((attempt) => {
                  const badge = attemptStatusBadge(attempt.status);
                  return (
                    <Pressable
                      key={attempt.id}
                      accessibilityRole="button"
                      onPress={() => router.push(`/tagihan/${encodeURIComponent(attempt.billId)}` as any)}
                      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                    >
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle} numberOfLines={2}>
                            {attempt.session?.courseName || 'Pembayaran Denda'}
                          </Text>
                          <Text style={styles.cardMeta}>Order: {attempt.orderId}</Text>
                        </View>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
                        </View>
                      </View>
                      <View style={styles.cardFooter}>
                        <View>
                          <Text style={styles.amountText}>{formatRupiah(attempt.amountIdr)}</Text>
                          <Text style={styles.dateText}>
                            {formatDateTimeId(attempt.verifiedAt ?? attempt.createdAt)}
                            {attempt.paymentType ? ` · ${attempt.paymentType.toUpperCase()}` : ''}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={authColors.muted} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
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
  summaryCard: {
    backgroundColor: authColors.navy,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 4,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  summaryCol: { flex: 1 },
  summaryLabel: { color: '#B6C2DB', fontSize: 12, fontWeight: '600' },
  summaryValue: { color: authColors.white, fontSize: 26, fontWeight: '800', marginTop: 4 },
  summaryPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  summaryPillText: { color: authColors.white, fontSize: 12, fontWeight: '700' },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 14,
    padding: 4,
    marginTop: 18,
  },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: authColors.white },
  segmentText: { fontSize: 13, fontWeight: '700', color: authColors.muted },
  segmentTextActive: { color: authColors.navy },
  stateBox: { marginTop: 20 },
  list: { marginTop: 16, gap: 12 },
  card: {
    backgroundColor: authColors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: authColors.border,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: authColors.ink },
  cardMeta: { fontSize: 12, color: authColors.muted, marginTop: 3 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  amountText: { fontSize: 16, fontWeight: '800', color: authColors.navy },
  dateText: { fontSize: 11, color: authColors.muted, marginTop: 2 },
  ctaWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ctaText: { fontSize: 13, fontWeight: '700', color: authColors.navy },
});
