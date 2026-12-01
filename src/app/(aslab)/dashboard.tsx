import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collection, onSnapshot, query, where } from 'firebase/firestore';

import { authColors } from '@/components/auth-ui';
import { HomeIllustration } from '@/components/home-illustration';
import { useAuth } from '@/context/auth-context';
import { db } from '@/lib/firebase';
import { useLabs } from '../../../features/lab-management/use-labs';
import { todayLabel as formatTodayLabel, greeting } from '@/utils/home-format';

function QuickAction({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.7 }]}>
      <View style={styles.quickIconBg}>
        <Ionicons name={icon} size={22} color={authColors.navy} />
      </View>
      <Text style={styles.quickLabel} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

export default function AslabDashboardScreen() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { labs } = useLabs();
  const [totalPraktikan, setTotalPraktikan] = useState(0);
  const [search, setSearch] = useState('');

  // Ngitung total praktikan dari seluruh labAssignments
  useEffect(() => {
    const q = query(collection(db, 'labAssignments'), where('role', '==', 'praktikan'));
    const unsub = onSnapshot(
      q,
      (snap) => setTotalPraktikan(snap.size),
      (err) => console.warn('[Dashboard] gagal hitung praktikan:', err.code),
    );
    return () => unsub();
  }, []);

  const firstName = profile?.name?.split(' ')[0] || 'Aslab';

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER BIRU */}
        <View style={[styles.header, { paddingTop: insets.top + 24 }]}>
          <View style={styles.headerCircleA} />
          <View style={styles.headerCircleB} />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={styles.greeting}>{greeting()}</Text>
              <Text style={styles.name} numberOfLines={1}>Hai, {firstName}</Text>
            </View>
            <View style={styles.illustration}>
              <HomeIllustration />
            </View>
          </View>
        </View>

        {/* SEARCH BAR MELAYANG */}
        <View style={styles.searchWrap}>
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#94A3B8" />
            <TextInput
              placeholder="Cari lab atau mata kuliah"
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>

        {/* MENU CEPAT (GRID 4 KOLOM) */}
        <View style={styles.quickCard}>
          <QuickAction icon="business-outline" label="Kelola Lab" onPress={() => router.push('/labs')} />
          <QuickAction icon="people-outline" label="Penempatan" onPress={() => router.push('/distribusi')} />
          <QuickAction icon="calendar-outline" label="Jadwal" onPress={() => router.push('/jadwal-lab' as any)} />
          <QuickAction icon="cash-outline" label="Keuangan" onPress={() => router.push('/keuangan')} />
        </View>

        {/* RINGKASAN (Gantiin Jadwal hari ini) */}
        <View style={styles.schedule}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ringkasan Lab</Text>
          </View>

          <View style={styles.dateCard}>
            <View style={styles.dateIconBg}>
              <Ionicons name="stats-chart" size={20} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.dateText}>Data Laboratorium</Text>
              <Text style={styles.dateSubText}>Pantauan secara real-time</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{labs.length}</Text>
              <Text style={styles.statLabel}>Total Lab</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{totalPraktikan}</Text>
              <Text style={styles.statLabel}>Praktikan</Text>
            </View>
          </View>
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
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerText: { flex: 1, paddingRight: 8 },
  illustration: { transform: [{ translateX: -18 }, { translateY: 12 }] },
  greeting: { color: '#CBD5E1', fontSize: 15, marginBottom: 4 },
  name: { color: '#FFFFFF', fontSize: 32, fontWeight: '800' },
  searchWrap: { paddingHorizontal: 24, marginTop: -28 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    height: 54,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 5,
  },
  searchInput: { flex: 1, marginLeft: 12, fontSize: 15, color: authColors.navy },
  quickCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginTop: 16,
    paddingVertical: 18,
    paddingHorizontal: 8,
    borderRadius: 22,
    shadowColor: '#1B2A4E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  quickItem: { width: '25%', alignItems: 'center', gap: 8 },
  quickIconBg: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#E8EDF5', alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 12, fontWeight: '600', color: authColors.ink, textAlign: 'center' },
  schedule: { paddingHorizontal: 24, paddingTop: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: authColors.ink },
  dateCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8EDF5', padding: 14, borderRadius: 16, marginBottom: 16 },
  dateIconBg: { width: 42, height: 42, backgroundColor: '#1B2A4E', borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  dateText: { fontSize: 15, fontWeight: '800', color: authColors.ink },
  dateSubText: { fontSize: 12, color: '#3B4F8C', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, backgroundColor: '#FFFFFF', padding: 16, borderRadius: 16, alignItems: 'center', elevation: 2 },
  statNumber: { fontSize: 28, fontWeight: '800', color: authColors.navy },
  statLabel: { fontSize: 13, color: authColors.muted, fontWeight: '600', marginTop: 4 },
});