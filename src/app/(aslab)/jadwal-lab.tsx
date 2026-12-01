import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { BackButton } from '@/components/back-button';
import { useAuth } from '@/context/auth-context';
import { db } from '@/lib/firebase';
import { DAY_FULL, getWeekRange, MONTH_FULL, sessionMs, weekRangeLabel } from '@/utils/schedule';
import { getSessionSchedule, getSessionStatus } from '@/utils/session-status';
import { useLabs } from '../../../features/lab-management/use-labs';

type Period = 'day' | 'week' | 'month';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'day', label: 'Hari' },
  { key: 'week', label: 'Minggu' },
  { key: 'month', label: 'Bulan' },
];

const GROUPS = [
  { status: 'open', title: 'Sedang Berlangsung' },
  { status: 'upcoming', title: 'Akan Datang' },
  { status: 'closed', title: 'Riwayat' },
] as const;

/** Rentang waktu sesuai filter. offset 0 = periode sekarang, -1 = sebelumnya, 1 = berikutnya. */
function getRange(period: Period, offset: number, now: Date) {
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
    return { start, end, label: `${MONTH_FULL[start.getMonth()]} ${start.getFullYear()}` };
  }

  if (period === 'week') {
    const base = new Date(now);
    base.setDate(base.getDate() + offset * 7);
    const { start, end } = getWeekRange(base);
    return { start, end, label: weekRangeLabel(start, end) };
  }

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1);
  return {
    start,
    end,
    label: `${DAY_FULL[start.getDay()]}, ${start.getDate()} ${MONTH_FULL[start.getMonth()]} ${start.getFullYear()}`,
  };
}

/** Waktu mulai sesi dalam milidetik. */
function startMs(session: any): number | null {
  return getSessionSchedule(session)?.start.getTime() ?? sessionMs(session);
}

/** Semua sesi dari mata kuliah yang dipegang aslab, realtime dari Firestore. */
function useAslabSessions(uid: string | undefined) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    let unsubs: (() => void)[] = [];
    const byCourse = new Map<string, any[]>();

    const fail = (err: any) => {
      console.warn('[Jadwal Aslab] gagal memuat:', err.code ?? err.message);
      if (!active) return;
      setError(`Gagal memuat jadwal (${err.code ?? 'unknown'}).`);
      setLoading(false);
    };

    getDocs(query(collection(db, 'aslabScopes'), where('uid', '==', uid)))
      .then((scopes) => {
        if (!active) return;
        const courseIds = scopes.docs.map((d) => String(d.data().courseId ?? '')).filter(Boolean);

        if (courseIds.length === 0) {
          setError('Akun ini belum ditugaskan ke mata kuliah mana pun (aslabScopes kosong).');
          setLoading(false);
          return;
        }

        // Rules hanya mengizinkan baca sesi per mata kuliah, jadi query-nya per courseId.
        unsubs = courseIds.map((courseId) =>
          onSnapshot(
            query(collection(db, 'sessions'), where('courseId', '==', courseId)),
            (snap) => {
              byCourse.set(courseId, snap.docs.map((d) => ({ ...d.data(), id: d.id })));
              setSessions(Array.from(byCourse.values()).flat());
              if (byCourse.size === courseIds.length) setLoading(false);
            },
            fail,
          ),
        );
      })
      .catch(fail);

    return () => {
      active = false;
      unsubs.forEach((unsubscribe) => unsubscribe());
    };
  }, [uid]);

  return { sessions, loading, error };
}

export default function AslabJadwalScreen() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { labs } = useLabs();
  const { sessions, loading, error } = useAslabSessions(profile?.uid);
  const [period, setPeriod] = useState<Period>('week');
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => new Date());

  // Perbarui status sesi tiap 30 detik.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const range = getRange(period, offset, now);
  const visible = sessions
    .filter((s) => {
      const ms = startMs(s);
      return ms !== null && ms >= range.start.getTime() && ms < range.end.getTime();
    })
    .map((s) => ({ ...s, effectiveStatus: getSessionStatus(s, now) }))
    .sort((a, b) => (startMs(a) ?? 0) - (startMs(b) ?? 0));

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
          <View style={styles.headerCircleA} />
          <View style={styles.headerCircleB} />
          <View style={styles.headerRow}>
            <BackButton onPress={() => router.replace('/dashboard' as any)} />
            <View style={styles.headerText}>
              <Text style={styles.title}>Jadwal Praktikum</Text>
              <Text style={styles.subtitle}>
                {loading ? 'Memuat jadwal...' : `${visible.length} sesi pada periode ini`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.rangeWrap}>
          <View style={styles.rangeCard}>
            <Pressable onPress={() => setOffset((v) => v - 1)} style={styles.arrow} accessibilityLabel="Sebelumnya">
              <Ionicons name="chevron-back" size={20} color={authColors.navy} />
            </Pressable>
            <Text style={styles.rangeLabel}>{range.label}</Text>
            <Pressable onPress={() => setOffset((v) => v + 1)} style={styles.arrow} accessibilityLabel="Berikutnya">
              <Ionicons name="chevron-forward" size={20} color={authColors.navy} />
            </Pressable>
          </View>
        </View>

        <View style={styles.body}>
        <View style={styles.segment}>
          {PERIODS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => { setPeriod(item.key); setOffset(0); }}
              style={[styles.segmentButton, period === item.key && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, period === item.key && styles.segmentTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={authColors.navy} style={{ marginTop: 40 }} />
        ) : error ? (
          <Text style={styles.empty}>{error}</Text>
        ) : visible.length === 0 ? (
          <Text style={styles.empty}>Tidak ada jadwal pada periode ini.</Text>
        ) : (
          GROUPS.map((group) => {
            const items = visible.filter((s) => s.effectiveStatus === group.status);
            if (items.length === 0) return null;
            // Riwayat ditampilkan dari yang terbaru.
            if (group.status === 'closed') items.reverse();

            return (
              <View key={group.status}>
                <Text style={styles.groupTitle}>{group.title} ({items.length})</Text>
                {items.map((s) => {
                  const lab = labs.find((l) => l.id === s.labId);
                  const place = [lab?.name ?? s.room, lab?.locationLabel].filter(Boolean).join(' · ');
                  return (
                    <View key={s.id} style={styles.card}>
                      <Text style={styles.course}>{s.courseName} · {s.className}</Text>
                      <Text style={styles.detail}>{s.dateLabel}</Text>
                      <Text style={styles.detail}>{s.timeRange}</Text>
                      <Text style={styles.detail}>{place || 'Lokasi belum diisi'}</Text>
                      <Text style={styles.detail}>Asprak: {s.assistantName || '-'}</Text>
                    </View>
                  );
                })}
              </View>
            );
          })
        )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  header: {
    backgroundColor: '#1B2A4E',
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    paddingHorizontal: 24,
    paddingBottom: 56,
    overflow: 'hidden',
  },
  headerCircleA: { position: 'absolute', top: -60, right: -40, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(96,165,250,0.18)' },
  headerCircleB: { position: 'absolute', bottom: -70, left: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.05)' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerText: { flex: 1 },
  title: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#CBD5E1', fontSize: 13, marginTop: 2 },
  rangeWrap: { paddingHorizontal: 24, marginTop: -28 },
  rangeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 10,
    height: 60,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 5,
  },
  body: { paddingHorizontal: 24, paddingTop: 16 },
  segment: { flexDirection: 'row', backgroundColor: '#E8EDF5', borderRadius: 14, padding: 4, marginBottom: 16 },
  segmentButton: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  segmentActive: { backgroundColor: authColors.navy },
  segmentText: { color: authColors.navy, fontWeight: '700' },
  segmentTextActive: { color: '#FFFFFF' },
  arrow: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E8EEF9', alignItems: 'center', justifyContent: 'center' },
  rangeLabel: { flex: 1, textAlign: 'center', fontWeight: '700', color: authColors.ink },
  groupTitle: { fontSize: 16, fontWeight: '800', color: authColors.ink, marginTop: 8, marginBottom: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 10 },
  course: { fontSize: 15, fontWeight: '800', color: authColors.navy, marginBottom: 6 },
  detail: { fontSize: 13, color: authColors.muted, marginTop: 2 },
  empty: { textAlign: 'center', color: authColors.muted, marginTop: 40 },
});