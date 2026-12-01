import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';

import { authColors } from '@/components/auth-ui';
import { StateView } from '@/components/state-view';
import { db } from '@/lib/firebase';

type FineBill = {
  id: string;
  practitionerId: string;
  amountIdr: number;
  status: 'unpaid' | 'paid';
  latestPaymentStatus?: 'pending' | 'success' | 'failed' | null;
  createdAt?: any;
  paidAt?: any;
  session?: {
    courseName?: string;
    className?: string;
    dateLabel?: string;
  };
  labId?: string;
};

type UserMeta = { name: string; nim?: string; email: string };

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(n);
}

function formatDate(ts: any) {
  if (!ts?.toMillis) return '-';
  return new Date(ts.toMillis()).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function badgeFor(bill: FineBill) {
  if (bill.status === 'paid') return { label: 'Lunas', bg: '#DCFCE7', fg: '#15803D' };
  if (bill.latestPaymentStatus === 'pending') return { label: 'Menunggu Bayar', bg: '#FEF3C7', fg: '#B45309' };
  if (bill.latestPaymentStatus === 'failed') return { label: 'Gagal · Coba Ulang', bg: '#FEE2E2', fg: '#B91C1C' };
  return { label: 'Belum Lunas', bg: '#FEE2E2', fg: '#B91C1C' };
}

export default function KeuanganAslabScreen() {
  const insets = useSafeAreaInsets();
  const [bills, setBills] = useState<FineBill[]>([]);
  const [users, setUsers] = useState<Map<string, UserMeta>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'unpaid' | 'paid'>('unpaid');

  // Ambil semua tagihan
  useEffect(() => {
    const q = query(collection(db, 'fineBills'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as FineBill));
        setBills(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Ambil semua user untuk enrich nama & NIM
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'users'), (snap) => {
      const map = new Map<string, UserMeta>();
      snap.forEach((d) => {
        const data = d.data();
        map.set(d.id, {
          name: String(data.name ?? 'Praktikan'),
          nim: typeof data.nim === 'string' ? data.nim : undefined,
          email: String(data.email ?? '-'),
        });
      });
      setUsers(map);
    });
    return () => unsub();
  }, []);

  const enriched = useMemo(() => {
    return bills.map((b) => ({
      ...b,
      practitionerName: users.get(b.practitionerId)?.name ?? 'Praktikan',
      practitionerNim: users.get(b.practitionerId)?.nim ?? '-',
    }));
  }, [bills, users]);

  const unpaid = enriched.filter((b) => b.status === 'unpaid');
  const paid = enriched.filter((b) => b.status === 'paid');
  const totalUnpaid = unpaid.reduce((acc, b) => acc + b.amountIdr, 0);
  const totalIncome = paid.reduce((acc, b) => acc + b.amountIdr, 0);
  const currentList = activeTab === 'unpaid' ? unpaid : paid;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
          <View style={styles.inner}>
            <View style={styles.headerRow}>
              <Pressable onPress={() => router.back()} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>Keuangan Lab</Text>
              <View style={styles.backPlaceholder} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.inner}>
            {/* Ringkasan */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryLabel}>Total Belum Lunas</Text>
                  <Text style={styles.summaryValue}>{formatRupiah(totalUnpaid)}</Text>
                  <View style={styles.summaryPill}>
                    <Text style={styles.summaryPillText}>{unpaid.length} tagihan</Text>
                  </View>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryLabel}>Total Pemasukan</Text>
                  <Text style={[styles.summaryValue, { color: '#86EFAC' }]}>{formatRupiah(totalIncome)}</Text>
                  <View style={[styles.summaryPill, { backgroundColor: 'rgba(134,239,172,0.2)' }]}>
                    <Text style={[styles.summaryPillText, { color: '#86EFAC' }]}>{paid.length} lunas</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Tab */}
            <View style={styles.segmentWrap}>
              <Pressable
                onPress={() => setActiveTab('unpaid')}
                style={[styles.segmentBtn, activeTab === 'unpaid' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, activeTab === 'unpaid' && styles.segmentTextActive]}>
                  Belum Lunas ({unpaid.length})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setActiveTab('paid')}
                style={[styles.segmentBtn, activeTab === 'paid' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, activeTab === 'paid' && styles.segmentTextActive]}>
                  Riwayat Lunas ({paid.length})
                </Text>
              </Pressable>
            </View>

            {/* List */}
            {loading ? (
              <View style={styles.stateBox}>
                <StateView kind="loading" message="Memuat data tagihan..." />
              </View>
            ) : error ? (
              <View style={styles.stateBox}>
                <StateView kind="error" title="Gagal memuat" message={error} />
              </View>
            ) : currentList.length === 0 ? (
              <View style={styles.stateBox}>
                <StateView
                  kind="empty"
                  title={activeTab === 'unpaid' ? 'Tidak ada tagihan' : 'Belum ada riwayat'}
                  message={
                    activeTab === 'unpaid'
                      ? 'Tidak ada praktikan yang memiliki denda keterlambatan saat ini.'
                      : 'Belum ada pembayaran denda yang lunas.'
                  }
                />
              </View>
            ) : (
              <View style={styles.list}>
                {currentList.map((bill) => {
                  const badge = badgeFor(bill);
                  return (
                    <Pressable
                      key={bill.id}
                      onPress={() => router.push(`/keuangan/${encodeURIComponent(bill.id)}` as any)}
                      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                    >
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardName}>{bill.practitionerName}</Text>
                          <Text style={styles.cardNim}>{bill.practitionerNim}</Text>
                        </View>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
                        </View>
                      </View>

                      <View style={styles.cardMid}>
                        <Text style={styles.cardCourse}>
                          {bill.session?.courseName ?? '-'} · {bill.session?.className ?? '-'}
                        </Text>
                        <Text style={styles.cardDate}>
                          {bill.session?.dateLabel ?? formatDate(bill.createdAt)}
                        </Text>
                      </View>

                      <View style={styles.cardFooter}>
                        <Text style={styles.amountText}>{formatRupiah(bill.amountIdr)}</Text>
                        <View style={styles.ctaWrap}>
                          <Text style={styles.ctaText}>Trace</Text>
                          <Ionicons name="chevron-forward" size={16} color={authColors.navy} />
                        </View>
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
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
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
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  summaryCol: { flex: 1 },
  summaryDivider: { width: 1, height: 48, backgroundColor: 'rgba(255,255,255,0.15)' },
  summaryLabel: { color: '#B6C2DB', fontSize: 12, fontWeight: '600' },
  summaryValue: { color: authColors.white, fontSize: 20, fontWeight: '800', marginTop: 4 },
  summaryPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 6,
  },
  summaryPillText: { color: authColors.white, fontSize: 11, fontWeight: '700' },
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
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardName: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  cardNim: { fontSize: 12, color: authColors.muted, marginTop: 2 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  cardMid: { paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 2 },
  cardCourse: { fontSize: 13, fontWeight: '600', color: authColors.ink },
  cardDate: { fontSize: 12, color: authColors.muted },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  amountText: { fontSize: 16, fontWeight: '800', color: authColors.navy },
  ctaWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ctaText: { fontSize: 13, fontWeight: '700', color: authColors.navy },
});