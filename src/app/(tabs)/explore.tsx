import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { BackButton } from '@/components/back-button';
import { HistoryDataState } from '@/components/permission-history';
import { StateView } from '@/components/state-view';
import { BottomTabInset } from '@/constants/theme';
import { useAttendance } from '@/context/attendance-context';
import { useAuth } from '@/context/auth-context';
import { formatAttendanceTime } from '@/utils/attendance-format';
import { sessionMs } from '@/utils/schedule';
import { getSessionStatus } from '@/utils/session-status';

type SessionInfo = {
  id: string;
  courseName: string;
  className: string;
  room: string;
  dateLabel: string;
  timeRange: string;
  ms: number | null;
};

type CourseRow = {
  key: string;
  courseName: string;
  className: string;
  room: string;
  total: number;
  attended: number;
  sessions: SessionInfo[];
};

type Semester = { key: string; label: string; order: number };

function semesterOf(ms: number): Semester {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = d.getMonth();
  if (m >= 7) return { key: `${y}-ganjil`, label: `Semester Ganjil ${y}/${y + 1}`, order: y * 2 + 1 };
  if (m === 0) return { key: `${y - 1}-ganjil`, label: `Semester Ganjil ${y - 1}/${y}`, order: (y - 1) * 2 + 1 };
  return { key: `${y - 1}-genap`, label: `Semester Genap ${y - 1}/${y}`, order: (y - 1) * 2 };
}

function initials(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

function level(percent: number) {
  if (percent >= 80) return { bar: '#16A34A', bg: '#E6F6EC', fg: '#15803D' };
  if (percent >= 60) return { bar: '#D99A12', bg: '#FDF1D2', fg: '#B45309' };
  return { bar: '#DC2626', bg: '#FEE2E2', fg: '#B91C1C' };
}

const pct = (attended: number, total: number) =>
  total > 0 ? Math.min(100, Math.round((attended / total) * 100)) : 0;

export default function AttendanceHistoryScreen() {
  const insets = useSafeAreaInsets();
  const { profile, loading: authLoading } = useAuth();
  const { records, sessions, permissions, attendanceState, sessionState, retry } = useAttendance();

  const [semesterKey, setSemesterKey] = useState<string | null>(null);
  const [semesterOpen, setSemesterOpen] = useState(false);
  const [openCourse, setOpenCourse] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const currentSemester = useMemo(() => semesterOf(now), [now]);

  const attendedIds = useMemo(() => new Set(records.map((r) => r.sessionId)), [records]);
  // Gabungkan daftar sesi dan catatan hadir dengan ID sesi agar tidak dihitung ganda.
  const allSessions = useMemo(() => {
    const map = new Map<string, SessionInfo & { held: boolean }>();
    for (const s of sessions as any[]) {
      map.set(s.id, {
        id: s.id,
        courseName: s.courseName || 'Sesi praktikum',
        className: s.className || '',
        room: s.room || '',
        dateLabel: s.dateLabel || '',
        timeRange: s.timeRange || '',
        ms: sessionMs(s),
        held: (getSessionStatus(s) as string) !== 'upcoming',
      });
    }
    for (const r of records) {
      if (map.has(r.sessionId)) {
        map.get(r.sessionId)!.held = true;
        continue;
      }
      const src: any = r.session ?? {};
      map.set(r.sessionId, {
        id: r.sessionId,
        courseName: src.courseName || 'Sesi praktikum',
        className: src.className || '',
        room: src.room || '',
        dateLabel: src.dateLabel || '',
        timeRange: src.timeRange || '',
        ms: r.checkedInAt ?? null,
        held: true,
      });
    }
    return Array.from(map.values()).filter((s) => s.held);
  }, [sessions, records]);

  const semesters = useMemo(() => {
    const map = new Map<string, Semester>();
    map.set(currentSemester.key, currentSemester);
    for (const s of allSessions) {
      if (s.ms !== null) {
        const sem = semesterOf(s.ms);
        map.set(sem.key, sem);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.order - a.order);
  }, [allSessions, currentSemester]);

  const activeSemester = semesters.find((s) => s.key === semesterKey) ?? currentSemester;
  // Kelompokkan rekap menurut mata kuliah dan kelas pada semester terpilih.
  const courses = useMemo<CourseRow[]>(() => {
    const groups = new Map<string, CourseRow>();
    for (const s of allSessions) {
      const sem = s.ms !== null ? semesterOf(s.ms) : currentSemester;
      if (sem.key !== activeSemester.key) continue;
      const key = `${s.courseName}||${s.className}`;
      let row = groups.get(key);
      if (!row) {
        row = { key, courseName: s.courseName, className: s.className, room: s.room, total: 0, attended: 0, sessions: [] };
        groups.set(key, row);
      }
      if (!row.room && s.room) row.room = s.room;
      row.total += 1;
      if (attendedIds.has(s.id)) row.attended += 1;
      row.sessions.push(s);
    }
    return Array.from(groups.values()).sort((a, b) => a.courseName.localeCompare(b.courseName));
  }, [allSessions, activeSemester, attendedIds, currentSemester]);

  const totalAll = courses.reduce((n, c) => n + c.total, 0);
  const attendedAll = courses.reduce((n, c) => n + c.attended, 0);
  const percentAll = pct(attendedAll, totalAll);

  const selected = openCourse ? courses.find((c) => c.key === openCourse) ?? null : null;

  if (authLoading) return <StateView kind="loading" />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'praktikan') return <Redirect href="/home" />;

  const goHome = () => router.replace('/home');
  const loadingData = attendanceState.loading || sessionState.loading;

  const header = (title: string, onBack: () => void, subtitle?: string) => (
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
      <View style={[styles.inner, styles.headerRow]}>
        <BackButton onPress={onBack} />
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <View style={{ width: 44 }} />
      </View>
    </View>
  );

  // ---------- Detail satu praktikum ----------
  if (selected) {
    const p = pct(selected.attended, selected.total);
    const lv = level(p);
    const sorted = [...selected.sessions].sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0));
    return (
      <View style={styles.screen}>
        {header(selected.courseName, () => setOpenCourse(null), `${selected.className}${selected.room ? ` · ${selected.room}` : ''}`)}
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + BottomTabInset + 40 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.inner, styles.body]}>
            <View style={styles.detailSummary}>
              <View style={[styles.chip, { backgroundColor: lv.bg }]}>
                <Text style={[styles.chipText, { color: lv.fg }]}>{p}%</Text>
              </View>
              <Text style={styles.detailSummaryText}>
                {selected.attended} dari {selected.total} sesi hadir
              </Text>
            </View>

            {sorted.map((s) => {
              const record = records.find((r) => r.sessionId === s.id);
              const excused = permissions.some(
                (x: any) => x.sessionId === s.id && x.status === 'approved',
              );
              const state = record?.timeliness === 'late' // Label mengikuti perubahan timeliness dari backend.
                ? { label: 'Terlambat', bg: '#FEF3C7', fg: '#B45309' }
                : record
                  ? {
                      label: record.timeliness === 'on_time' ? 'Tepat Waktu' : 'Hadir',
                      bg: '#E6F6EC',
                      fg: '#15803D',
                    }
                  : excused
                    ? { label: 'Izin', bg: '#DBEAFE', fg: '#1D4ED8' }
                    : { label: 'Tidak hadir', bg: '#FEE2E2', fg: '#B91C1C' };
              return (
                <View key={s.id} style={styles.sessionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessionDate}>{s.dateLabel || 'Tanggal belum tersedia'}</Text>
                    <Text style={styles.sessionMeta}>
                      {s.timeRange}
                      {record?.checkedInAt ? ` · presensi ${formatAttendanceTime(record.checkedInAt)}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.chip, { backgroundColor: state.bg }]}>
                    <Text style={[styles.chipText, { color: state.fg }]}>{state.label}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------- Ringkasan ----------
  return (
    <View style={styles.screen}>
      {header('Riwayat Presensi', goHome)}

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + BottomTabInset + 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.inner, styles.body]}>
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryBig}>{loadingData ? '–' : `${percentAll}%`}</Text>
                <Text style={styles.summaryLabel}>Rata-rata Kehadiran</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCol}>
                <Text style={styles.summaryBig}>
                  {loadingData ? '–' : `${attendedAll} / ${totalAll}`}
                </Text>
                <Text style={styles.summaryLabel}>Total Sesi Hadir</Text>
              </View>
            </View>
            <View style={styles.summaryTrack}>
              <View style={[styles.summaryFill, { width: `${percentAll}%` }]} />
            </View>
          </View>

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Presensi per Praktikum</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pilih semester"
              accessibilityState={{ expanded: semesterOpen }}
              onPress={() => setSemesterOpen((v) => !v)}
              style={styles.semesterBtn}
            >
              <Text style={styles.semesterText} numberOfLines={1}>{activeSemester?.label}</Text>
              <Ionicons name={semesterOpen ? 'chevron-up' : 'chevron-down'} size={14} color={authColors.navy} />
            </Pressable>
          </View>

          {semesterOpen ? (
            <View style={styles.semesterList}>
              {semesters.map((s) => {
                const active = s.key === activeSemester?.key;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => {
                      setSemesterKey(s.key);
                      setSemesterOpen(false);
                    }}
                    style={[styles.semesterItem, active && styles.semesterItemOn]}
                  >
                    <Text style={[styles.semesterItemText, active && { fontWeight: '800' }]}>{s.label}</Text>
                    {active ? <Ionicons name="checkmark" size={18} color={authColors.navy} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <HistoryDataState {...attendanceState} retry={retry} />
          {sessionState.error ? (
            <Text style={styles.notice}>
              Persentase belum lengkap karena data sesi belum dapat dimuat.
            </Text>
          ) : null}

          {!loadingData && !attendanceState.error && courses.length === 0 ? (
            <View style={{ marginTop: 16 }}>
              <StateView
                kind="empty"
                title="Belum ada presensi"
                message="Saat sesi praktikum berlangsung, rekap kehadiranmu per praktikum akan muncul di sini."
                actionLabel="Lihat Sesi"
                onAction={() => router.push('/home')}
              />
            </View>
          ) : (
            courses.map((c) => {
              const p = pct(c.attended, c.total);
              const lv = level(p);
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.courseName}, ${p} persen, ${c.attended} dari ${c.total} sesi hadir`}
                  onPress={() => setOpenCourse(c.key)}
                  style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
                >
                  <View style={styles.cardAvatar}>
                    <Text style={styles.cardAvatarText}>{initials(c.courseName)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{c.courseName}</Text>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {[c.className, c.room].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View style={[styles.chip, { backgroundColor: lv.bg }]}>
                        <Text style={[styles.chipText, { color: lv.fg }]}>{p}%</Text>
                      </View>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${p}%`, backgroundColor: lv.bar }]} />
                    </View>
                    <View style={styles.cardFoot}>
                      <View style={styles.footLeft}>
                        <Ionicons name="calendar-outline" size={14} color={authColors.muted} />
                        <Text style={styles.footText}>{c.attended} dari {c.total} sesi hadir</Text>
                      </View>
                      <View style={styles.footLeft}>
                        <Text style={styles.footLink}>Lihat Detail</Text>
                        <Ionicons name="chevron-forward" size={14} color={authColors.ink} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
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
    paddingHorizontal: 20,
    paddingBottom: 22,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1, alignItems: 'center' },
  title: { color: authColors.white, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#CBD5E1', fontSize: 12, marginTop: 2, textAlign: 'center' },

  body: { paddingHorizontal: 20, paddingTop: 18 },

  summary: {
    backgroundColor: authColors.navy,
    borderRadius: 24,
    padding: 20,
    shadowColor: '#1B2A4E',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  summaryTitle: { color: '#E2E8F4', fontSize: 16, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  summaryCol: { flex: 1 },
  summaryBig: { color: authColors.white, fontSize: 32, fontWeight: '800' },
  summaryLabel: { color: '#CBD5E1', fontSize: 13, marginTop: 2 },
  summaryDivider: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.3)', marginHorizontal: 16 },
  summaryTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.28)', marginTop: 16, overflow: 'hidden' },
  summaryFill: { height: '100%', borderRadius: 5, backgroundColor: authColors.white },
  summaryNote: { color: '#B6C2DB', fontSize: 12, textAlign: 'center', marginTop: 12 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 24, marginBottom: 12 },
  sectionTitle: { flex: 1, color: authColors.ink, fontSize: 18, fontWeight: '800' },
  semesterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 190,
    backgroundColor: '#E3E9F5',
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 36,
  },
  semesterText: { color: authColors.navy, fontSize: 11, fontWeight: '700', flexShrink: 1 },
  semesterList: {
    backgroundColor: authColors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: authColors.border,
    marginBottom: 12,
    overflow: 'hidden',
  },
  semesterItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 46 },
  semesterItemOn: { backgroundColor: '#E8EEF9' },
  semesterItemText: { color: authColors.ink, fontSize: 14 },

  notice: { color: '#52627A', fontSize: 13, lineHeight: 20, marginBottom: 8 },

  card: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: authColors.white,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#1B2A4E',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  cardAvatar: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: authColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAvatarText: { color: authColors.white, fontSize: 18, fontWeight: '800' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { color: authColors.ink, fontSize: 17, fontWeight: '800' },
  cardSub: { color: authColors.muted, fontSize: 13, marginTop: 2 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  chipText: { fontSize: 14, fontWeight: '800' },
  track: { height: 8, borderRadius: 4, backgroundColor: '#E8EDF5', marginTop: 12, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 8 },
  footLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footText: { color: '#52627A', fontSize: 13 },
  footLink: { color: authColors.ink, fontSize: 13, fontWeight: '700' },

  detailSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: authColors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  detailSummaryText: { color: authColors.ink, fontSize: 15, fontWeight: '700' },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: authColors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  sessionDate: { color: authColors.ink, fontSize: 14, fontWeight: '700' },
  sessionMeta: { color: '#52627A', fontSize: 12, marginTop: 2 },
});