import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthError, authColors } from '@/components/auth-ui';
import { BackButton } from '@/components/back-button';
import { BottomTabInset } from '@/constants/theme';
import { useApp } from '@/context/app-context';
import { subscribeAsprakClasses, type ClassData } from '@/lib/classes';

const AVATARS = [
  { bg: '#FDE7D6', fg: '#C2410C' },
  { bg: '#DCE6FB', fg: '#1D4ED8' },
  { bg: '#DDF3E4', fg: '#15803D' },
  { bg: '#EBDDF7', fg: '#7E22CE' },
];

function initials(text: string) {
  return (
    text
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  );
}

function Sheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={styles.overlay} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.grabber} />
            {children}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function KelasScreen() {
  const insets = useSafeAreaInsets();
  const { currentUser } = useApp();

  const [classes, setClasses] = useState<ClassData[]>([]);
  const [assignedCourses, setAssignedCourses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [participantClassId, setParticipantClassId] = useState<string | null>(null);
  const [participantSearch, setParticipantSearch] = useState('');
  const [onlyMyLab, setOnlyMyLab] = useState(false);

  useEffect(() => {
    if (!currentUser?.id || currentUser.role !== 'asisten') return;

    const unsubscribe = subscribeAsprakClasses(
      currentUser.id,
      ({ classes: data, assignedCourseNames }) => {
        setClasses(data);
        setAssignedCourses(assignedCourseNames);
        setLoadError(null);
        setLoading(false);
      },
      () => {
        setLoadError('Gagal memuat data kelas. Periksa koneksi lalu coba lagi.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [currentUser?.id, currentUser?.role]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === participantClassId) ?? null,
    [classes, participantClassId],
  );

  const filteredParticipants = useMemo(() => {
    if (!activeClass) return [];
    const q = participantSearch.trim().toLowerCase();
    return activeClass.participants.filter((p) => {
      if (
        onlyMyLab &&
        activeClass.assignedLabIds.length > 0 &&
        (!p.labId || !activeClass.assignedLabIds.includes(p.labId))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nim.toLowerCase().includes(q) ||
        String(p.labName ?? '').toLowerCase().includes(q)
      );
    });
  }, [activeClass, participantSearch, onlyMyLab]);

  if (currentUser?.role !== 'asisten') return <Redirect href="/home" />;

  const openParticipants = (item: ClassData) => {
    setParticipantSearch('');
    setOnlyMyLab(false);
    setParticipantClassId(item.id);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + BottomTabInset + 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
          <View style={styles.headerCircleA} />
          <View style={styles.headerCircleB} />

          <View style={styles.headerInner}>
            <View style={styles.headerRow}>
              <BackButton />

              <View style={styles.headerText}>
                <Text style={styles.title}>Kelas Praktikum</Text>
                <Text style={styles.subtitle}>
                  {loading
                    ? 'Memuat kelas…'
                    : assignedCourses.length > 0
                      ? `${assignedCourses.join(' · ')} (${classes.length} kelas)`
                      : 'Belum ada penempatan mata kuliah'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.infoWrap}>
          <View style={styles.infoCard}>
            <View style={styles.infoIcon}>
              <Ionicons name="shield-checkmark-outline" size={20} color={authColors.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>Penempatan Dikelola Aslab</Text>
              <Text style={styles.infoHint}>
                Daftar kelas dan praktikan di bawah otomatis mengikuti data penempatan dari Asisten Laboratorium.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.listWrap}>
          <View style={styles.list}>
            {loading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator color={authColors.navy} />
                <Text style={styles.stateText}>Memuat kelas…</Text>
              </View>
            ) : loadError ? (
              <AuthError message={loadError} />
            ) : classes.length === 0 ? (
              <View style={styles.stateCard}>
                <View style={styles.stateIcon}>
                  <Ionicons name="school-outline" size={24} color={authColors.navy} />
                </View>
                <Text style={styles.stateTitle}>Belum ada kelas yang diampu</Text>
                <Text style={styles.stateText}>
                  Akunmu belum ditempatkan sebagai Asprak di mata kuliah mana pun. Hubungi Aslab untuk penempatan.
                </Text>
              </View>
            ) : (
              classes.map((item) => {
                const myLabCount =
                  item.assignedLabIds.length > 0
                    ? item.participants.filter(
                        (p) => p.labId && item.assignedLabIds.includes(p.labId),
                      ).length
                    : item.participants.length;

                return (
                  <View key={item.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={styles.cardAvatar}>
                        <Text style={styles.cardAvatarText}>{initials(item.courseName)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{item.courseName}</Text>
                        <Text style={styles.cardMeta}>
                          {item.name}
                          {item.assignedLabNames.length > 0
                            ? ` · ${item.assignedLabNames.join(', ')}`
                            : ''}
                        </Text>
                      </View>
                      <View style={styles.chip}>
                        <Ionicons name="people-outline" size={13} color={authColors.green} />
                        <Text style={styles.chipText}>{item.participants.length}</Text>
                      </View>
                    </View>

                    {item.assignedLabNames.length > 0 ? (
                      <View style={styles.labBadgeRow}>
                        <Ionicons name="business-outline" size={14} color="#3B4F8C" />
                        <Text style={styles.labBadgeText}>
                          Lab kamu: {item.assignedLabNames.join(', ')} ({myLabCount} praktikan)
                        </Text>
                      </View>
                    ) : null}

                    <Pressable
                      style={styles.actionPrimary}
                      onPress={() => openParticipants(item)}
                    >
                      <Ionicons name="people-outline" size={16} color={authColors.white} />
                      <Text style={styles.actionPrimaryText}>Lihat Daftar Peserta</Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      <Sheet visible={!!activeClass} onClose={() => setParticipantClassId(null)}>
        <Text style={styles.sheetTitle}>Peserta Praktikum</Text>
        <Text style={styles.sheetSubtitle}>
          {activeClass
            ? `${activeClass.courseName} · ${activeClass.name} (${activeClass.participants.length} praktikan)`
            : ''}
        </Text>

        {activeClass && activeClass.assignedLabNames.length > 0 ? (
          <View style={styles.filterRow}>
            <Pressable
              onPress={() => setOnlyMyLab(false)}
              style={[styles.filterPill, !onlyMyLab && styles.filterPillActive]}
            >
              <Text style={[styles.filterPillText, !onlyMyLab && styles.filterPillTextActive]}>
                Semua Lab ({activeClass.participants.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setOnlyMyLab(true)}
              style={[styles.filterPill, onlyMyLab && styles.filterPillActive]}
            >
              <Text style={[styles.filterPillText, onlyMyLab && styles.filterPillTextActive]}>
                {activeClass.assignedLabNames.join(', ')}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={authColors.muted} />
          <TextInput
            style={styles.searchInput}
            value={participantSearch}
            onChangeText={setParticipantSearch}
            placeholder="Cari nama, NIM, atau lab..."
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {participantSearch ? (
            <Pressable onPress={() => setParticipantSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </Pressable>
          ) : null}
        </View>

        <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
          {filteredParticipants.length === 0 ? (
            <Text style={styles.emptyParticipants}>
              {activeClass?.participants.length === 0
                ? 'Belum ada praktikan yang ditempatkan di kelas ini.'
                : 'Tidak ada praktikan yang cocok dengan pencarian.'}
            </Text>
          ) : (
            filteredParticipants.map((p, i) => {
              const color = AVATARS[i % AVATARS.length];
              return (
                <View key={`${p.uid ?? p.nim}-${i}`} style={styles.participantRow}>
                  <View style={[styles.participantAvatar, { backgroundColor: color.bg }]}>
                    <Text style={[styles.participantAvatarText, { color: color.fg }]}>
                      {initials(p.name)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.participantName}>{p.name}</Text>
                    <Text style={styles.participantNim}>{p.nim}</Text>
                  </View>
                  {p.labName ? (
                    <View style={styles.labTag}>
                      <Text style={styles.labTagText}>{p.labName}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>

        <Pressable style={styles.sheetLink} onPress={() => setParticipantClassId(null)}>
          <Text style={styles.sheetLinkText}>Tutup</Text>
        </Pressable>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F7FB' },

  header: {
    backgroundColor: '#1B2A4E',
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    paddingHorizontal: 24,
    paddingBottom: 56,
    overflow: 'hidden',
    alignItems: 'center',
  },
  headerCircleA: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(96,165,250,0.18)',
  },
  headerCircleB: {
    position: 'absolute',
    bottom: -70,
    left: -50,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  headerInner: { width: '100%', maxWidth: 800 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerText: { flex: 1 },
  title: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#CBD5E1', fontSize: 13, marginTop: 2 },

  infoWrap: { alignItems: 'center', paddingHorizontal: 24, marginTop: -28 },
  infoCard: {
    width: '100%',
    maxWidth: 800,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 5,
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#E8EEF9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: { fontSize: 14, fontWeight: '800', color: authColors.ink },
  infoHint: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 17 },

  listWrap: { alignItems: 'center', paddingHorizontal: 24, marginTop: 20 },
  list: { width: '100%', maxWidth: 800, gap: 14 },
  stateCard: {
    backgroundColor: authColors.white,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#1B2A4E',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  stateIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#E8EEF9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: { color: authColors.ink, fontSize: 16, fontWeight: '800' },
  stateText: { color: authColors.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: {
    backgroundColor: authColors.white,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    shadowColor: '#1B2A4E',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: authColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAvatarText: { color: authColors.white, fontWeight: '800', fontSize: 14 },
  cardTitle: { color: authColors.ink, fontSize: 16, fontWeight: '800' },
  cardMeta: { color: authColors.muted, fontSize: 13, marginTop: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F6EC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: authColors.green, fontSize: 12, fontWeight: '800' },
  labBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E8EDF5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  labBadgeText: { fontSize: 12, fontWeight: '700', color: '#3B4F8C' },
  actionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: authColors.navy,
  },
  actionPrimaryText: { color: authColors.white, fontWeight: '800', fontSize: 13 },

  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: authColors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 12,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '92%',
  },
  grabber: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: authColors.border,
    marginBottom: 6,
  },
  sheetTitle: { color: authColors.ink, fontSize: 20, fontWeight: '800' },
  sheetSubtitle: { color: authColors.muted, fontSize: 13, lineHeight: 19 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#E8EDF5',
  },
  filterPillActive: { backgroundColor: authColors.navy },
  filterPillText: { fontSize: 12, fontWeight: '700', color: authColors.navy },
  filterPillTextActive: { color: authColors.white },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: authColors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 14, color: authColors.ink },
  emptyParticipants: { color: authColors.muted, paddingVertical: 20, textAlign: 'center' },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: authColors.border,
  },
  participantAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  participantAvatarText: { fontWeight: '800', fontSize: 12 },
  participantName: { color: authColors.ink, fontWeight: '700' },
  participantNim: { color: authColors.muted, fontSize: 12, marginTop: 1 },
  labTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#E8EDF5',
  },
  labTagText: { fontSize: 11, fontWeight: '700', color: '#3B4F8C' },
  sheetLink: { alignItems: 'center', paddingVertical: 8 },
  sheetLinkText: { color: authColors.muted, fontWeight: '700' },
});