import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { StateView } from '@/components/state-view';
import { useAuth } from '@/context/auth-context';
import { useAslabCourseData } from '@/hooks/use-aslab-course-data';
import { db } from '@/lib/firebase';
import { readProfiles } from '@/services/profile-directory';
import { getWibPeriodRange, type CalendarPeriod } from '@/utils/schedule';
import { useLabs } from '../../../features/lab-management/use-labs';

type FineBill = {
  id: string;
  practitionerId: string;
  courseId?: string;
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

type UserMeta = { name: string; nim: string };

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
  const { profile } = useAuth();
  const { rows, courseIds, loading, error } = useAslabCourseData(profile?.uid, 'fineBills');
  const { labs } = useLabs();
  const [courseNames, setCourseNames] = useState<Map<string, string>>(new Map());
  const [users, setUsers] = useState<Map<string, UserMeta>>(new Map());
  const [activeTab, setActiveTab] = useState<'unpaid' | 'paid'>('unpaid');
  const [period, setPeriod] = useState<CalendarPeriod>('month');
  const [offset, setOffset] = useState(0);
  const [labId, setLabId] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'courses'),
      (snap) => {
        const next = new Map<string, string>();
        snap.docs.forEach((d) => {
          const name = typeof d.data()?.name === 'string' ? d.data().name.trim() : '';
          if (name) next.set(d.id, name);
        });
        setCourseNames(next);
      },
      () => {},
    );
    return unsub;
  }, []);

  const billKey = (rows as FineBill[]).map(({ id }) => id).sort().join(',');
  useEffect(() => {
    let active = true;
    const ids = billKey.split(',').filter(Boolean);
    void readProfiles({ billIds: ids }).then((profiles) => {
      if (active) setUsers(new Map(profiles.map((profile) => [profile.uid, profile])));
    }, () => { if (active) setUsers(new Map()); });
    return () => { active = false; };
  }, [billKey]);

  const enriched = useMemo(() => {
    return (rows as FineBill[])
      .slice()
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .map((b) => ({
        ...b,
        practitionerName: users.get(b.practitionerId)?.name ?? 'Praktikan',
        practitionerNim: users.get(b.practitionerId)?.nim ?? '-',
      }));
  }, [rows, users]);

  const range = getWibPeriodRange(period, offset);
  const within = (ms: number | undefined) => typeof ms === 'number' && ms >= range.start && ms < range.end;
  const scopedLabs = labs.filter((lab) => courseIds.includes(lab.courseId));
  const scoped = enriched.filter((bill) => !labId || bill.labId === labId);
  const unpaid = scoped.filter((b) => b.status === 'unpaid' && within(b.createdAt?.toMillis?.()));
  const paid = scoped.filter((b) => b.status === 'paid' && within(b.paidAt?.toMillis?.()))
    .sort((a, b) => b.paidAt.toMillis() - a.paidAt.toMillis());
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
              <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard' as any))} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>Keuangan Lab</Text>
              <View style={styles.backPlaceholder} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.inner}>
            <View style={styles.segmentWrap}>
              {(['day', 'week', 'month'] as const).map((key, index) => (
                <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === period }}
                  style={[styles.segmentBtn, key === period && styles.segmentBtnActive]}
                  onPress={() => { setPeriod(key); setOffset(0); }}>
                  <Text style={styles.segmentText}>{['Hari', 'Minggu', 'Bulan'][index]}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.rangeRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Periode sebelumnya" onPress={() => setOffset((value) => value - 1)}>
                <Ionicons name="chevron-back" size={20} color={authColors.navy} />
              </Pressable>
              <Text style={styles.segmentText}>{range.label} · WIB</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Periode berikutnya" onPress={() => setOffset((value) => value + 1)}>
                <Ionicons name="chevron-forward" size={20} color={authColors.navy} />
              </Pressable>
            </View>
            <View style={styles.labFilters}>
              {[{ id: '', name: 'Semua lab', courseId: '' }, ...scopedLabs].map((lab) => (
                <Pressable key={lab.id} accessibilityRole="button" accessibilityState={{ selected: labId === lab.id }}
                  style={[styles.labFilter, lab.id === labId && styles.segmentBtnActive]} onPress={() => setLabId(lab.id)}>
                  <Text style={styles.segmentText}>
                    {lab.id ? `${lab.name} · ${courseNames.get(lab.courseId) || lab.courseId}` : lab.name}
                  </Text>
                </Pressable>
              ))}
            </View>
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
                  <Text style={styles.summaryLabel}>Pemasukan Periode</Text>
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
                      ? 'Tidak ada tagihan belum lunas yang dibuat pada periode dan lab ini.'
                      : 'Belum ada pembayaran yang terverifikasi lunas pada periode dan lab ini.'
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
                      onPress={() => router.push(`/keuangan-detail/${encodeURIComponent(bill.id)}` as any)}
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
  rangeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  labFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  labFilter: { backgroundColor: '#E2E8F0', borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10 },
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
