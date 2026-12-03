import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { doc, onSnapshot } from 'firebase/firestore';

import { authColors } from '@/components/auth-ui';
import { StateView } from '@/components/state-view';
import { useAuth } from '@/context/auth-context';
import { db } from '@/lib/firebase';
import { callBackendJson, isBackendUnavailableError } from '@/services/backend-client';
import { formatDateTimeId } from '@/services/payment-service';
import { readProfiles, type RelatedProfile } from '@/services/profile-directory';
import type { PaymentAttempt } from '@/types/payment';

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);
}

function formatDateTime(ts: any) {
  if (!ts?.toMillis) return '-';
  return new Date(ts.toMillis()).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function KeuanganDetailScreen() {
  const insets = useSafeAreaInsets();
  const { profile, loading: authLoading } = useAuth();
  const params = useLocalSearchParams<{ billId?: string }>();
  const billId = typeof params.billId === 'string' ? decodeURIComponent(params.billId) : '';

  const [bill, setBill] = useState<any>(null);
  const [user, setUser] = useState<RelatedProfile | null>(null);
  const [attempts, setAttempts] = useState<(Pick<PaymentAttempt, 'id' | 'orderId' | 'amountIdr' | 'status' | 'paymentType'> & { createdAtMs: number | null })[]>([]);
  const [attemptsError, setAttemptsError] = useState<string | null>(null);
  const [attemptsLoading, setAttemptsLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!billId || profile?.role !== 'aslab') return;
    const unsub = onSnapshot(
      doc(db, 'fineBills', billId),
      (snap) => {
        if (!snap.exists()) {
          setError('Tagihan tidak ditemukan');
          setLoading(false);
          return;
        }
        setBill({ id: snap.id, ...snap.data() });
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [billId, profile?.role]);

  useEffect(() => {
    if (!billId || profile?.role !== 'aslab') return;
    let active = true;
    void readProfiles({ billIds: [billId] }).then(([profileItem]) => {
      if (active) setUser(profileItem ?? null);
    }, () => { if (active) setUser(null); });
    return () => { active = false; };
  }, [billId, profile?.role]);

  // Attempts
  useEffect(() => {
    if (!billId || profile?.role !== 'aslab') return;
    let active = true;
    void callBackendJson<{ attempts: typeof attempts }>('/api/payments/aslab-attempts', {
      method: 'POST', body: { billId },
    }).then((result) => {
      if (active) {
        setAttempts(result.attempts);
        setAttemptsError(null);
      }
    }, (err) => {
      if (!active) return;
      setAttemptsError(
        isBackendUnavailableError(err)
          ? 'Riwayat percobaan transaksi membutuhkan backend Hadirin yang aktif.'
          : (err instanceof Error ? err.message : 'Gagal memuat riwayat percobaan.')
      );
    }).finally(() => { if (active) setAttemptsLoading(false); });
    return () => { active = false; };
  }, [billId, profile?.role, revision, bill?.activeOrderId, bill?.latestPaymentStatus]);

  if (authLoading) return null;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'aslab') return <Redirect href="/home" />;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
          <View style={styles.inner}>
            <View style={styles.headerRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kembali"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/keuangan'))}
                style={styles.backBtn}
              >
                <Ionicons name="chevron-back" size={22} color="#FFF" />
              </Pressable>
              <Text style={styles.title}>Detail Tagihan</Text>
              <View style={{ width: 40 }} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.inner}>
            {loading ? (
              <StateView kind="loading" message="Memuat..." />
            ) : error || !bill ? (
              <StateView kind="error" title="Gagal memuat" message={error ?? 'Tidak ditemukan'} />
            ) : (
              <>
                {/* Kartu Praktikan */}
                <View style={styles.card}>
                  <View style={styles.userRow}>
                    <View style={styles.avatar}>
                      <Ionicons name="person" size={20} color={authColors.navy} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.userName}>{user?.name ?? 'Praktikan'}</Text>
                      <Text style={styles.userMeta}>{user?.nim ?? '-'} · {user?.email ?? '-'}</Text>
                    </View>
                    <View style={[styles.badge, bill.status === 'paid' ? { backgroundColor: '#DCFCE7' } : { backgroundColor: '#FEE2E2' }]}>
                      <Text style={[styles.badgeText, { color: bill.status === 'paid' ? '#15803D' : '#B91C1C' }]}>
                        {bill.status === 'paid' ? 'Lunas' : 'Belum Lunas'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Kartu Nominal & Sesi */}
                <View style={styles.card}>
                  <Text style={styles.courseName}>{bill.session?.courseName ?? '-'}</Text>
                  <Text style={styles.subText}>{bill.session?.className} · {bill.session?.dateLabel}</Text>
                  <Text style={styles.nominal}>{formatRupiah(bill.amountIdr)}</Text>
                  <View style={styles.metaGrid}>
                    <View style={styles.metaRow}>
                      <Ionicons name="time-outline" size={16} color={authColors.muted} />
                      <Text style={styles.metaValue}>Dibuat: {formatDateTime(bill.createdAt)}</Text>
                    </View>
                    {bill.status === 'paid' && bill.paidAt && (
                      <View style={styles.metaRow}>
                        <Ionicons name="checkmark-circle-outline" size={16} color="#15803D" />
                        <Text style={[styles.metaValue, { color: '#15803D', fontWeight: '600' }]}>
                          Dibayar: {formatDateTime(bill.paidAt)}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Riwayat Attempts */}
                <View style={styles.historyBox}>
                  <Text style={styles.sectionTitle}>Riwayat Percobaan Pembayaran</Text>
                  {attemptsLoading ? (
                    <StateView kind="loading" title="Memuat transaksi" />
                  ) : attemptsError ? (
                    <StateView kind="error" title="Transaksi belum bisa dimuat" message={attemptsError} actionLabel="Coba lagi" onAction={() => {
                      setAttemptsLoading(true); setAttemptsError(null); setRevision((value) => value + 1);
                    }} />
                  ) : attempts.length === 0 ? (
                    <Text style={styles.emptyText}>Belum ada percobaan pembayaran.</Text>
                  ) : (
                    attempts.map((a) => (
                      <View key={a.id} style={styles.attemptCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.attemptOrder}>{a.orderId}</Text>
                          <Text style={[
                            styles.attemptStatus,
                            a.status === 'success' ? { color: '#15803D' } :
                            a.status === 'failed' ? { color: '#B91C1C' } : { color: '#B45309' }
                          ]}>
                            {a.status?.toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.attemptMeta}>
                          {formatRupiah(a.amountIdr)} · {formatDateTimeId(a.createdAtMs)}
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
  header: { backgroundColor: authColors.navy, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingHorizontal: 24, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: '#FFF', fontSize: 21, fontWeight: '800', textAlign: 'center' },
  body: { paddingHorizontal: 20, marginTop: 20, gap: 12 },
  card: { backgroundColor: authColors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: authColors.border },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E8EDF5', alignItems: 'center', justifyContent: 'center' },
  userName: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  userMeta: { fontSize: 12, color: authColors.muted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  courseName: { fontSize: 17, fontWeight: '800', color: authColors.ink },
  subText: { fontSize: 13, color: authColors.muted, marginTop: 4 },
  nominal: { fontSize: 28, fontWeight: '800', color: authColors.navy, marginTop: 14 },
  metaGrid: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaValue: { fontSize: 13, color: authColors.ink },
  historyBox: { marginTop: 12, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  emptyText: { fontSize: 13, color: authColors.muted },
  attemptCard: { backgroundColor: '#FFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: authColors.border, gap: 4 },
  attemptOrder: { fontSize: 13, fontWeight: '700', color: authColors.ink, flex: 1 },
  attemptStatus: { fontSize: 12, fontWeight: '700' },
  attemptMeta: { fontSize: 12, color: authColors.muted },
});
