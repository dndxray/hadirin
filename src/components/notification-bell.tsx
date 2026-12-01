import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-ui';
import { NotificationSettings } from '@/components/notification-settings';
import { useAuth } from '@/context/auth-context';
import { useNotifications } from '@/context/notification-context';
import { markNotificationRead, subscribeMyNotifications, type AppNotification } from '@/services/notification-service';
import { notificationTarget } from '@/utils/notification-routing';

/**
 * Ikon lonceng kecil untuk header Home. Diketuk -> membuka pengaturan notifikasi.
 * Titik merah muncul kalau notifikasi butuh tindakan (izin belum diberikan / ditolak / error).
 */
export function NotificationBell({ style }: { style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { status } = useNotifications();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [itemsOwner, setItemsOwner] = useState<string | null>(null);
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const [loadErrorState, setLoadErrorState] = useState<{ uid: string; attempt: number; error: string } | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [cacheState, setCacheState] = useState<{ uid: string; fromCache: boolean } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const uid = profile?.uid ?? '';
  const loading = !!uid && loadedUid !== `${uid}:${loadAttempt}`;
  const error = loadErrorState?.uid === uid && loadErrorState.attempt === loadAttempt
    ? loadErrorState.error
    : null;
  const currentItems = itemsOwner === uid ? items : [];
  const fromCache = cacheState?.uid === uid && cacheState.fromCache;

  useEffect(() => {
    if (!uid) return;
    const unsubscribe = subscribeMyNotifications(
      uid,
      (notifications, cached) => {
        setItems(notifications);
        setItemsOwner(uid);
        setLoadedUid(`${uid}:${loadAttempt}`);
        setCacheState({ uid, fromCache: cached });
        setLoadErrorState(null);
      },
      (subscribeError) => {
        setLoadedUid(`${uid}:${loadAttempt}`);
        setLoadErrorState({ uid, attempt: loadAttempt, error: subscribeError.message });
      },
    );
    return unsubscribe;
  }, [uid, loadAttempt]);

  const unreadCount = currentItems.filter((item) => !item.read).length;

  const needsAttention =
    unreadCount > 0 || status.phase === 'denied' || status.phase === 'error' || status.phase === 'not-requested';

  const openNotification = async (item: AppNotification) => {
    const uid = profile?.uid;
    if (!uid) return;
    setActionError(null);
    try {
      if (!item.read) await markNotificationRead(item.id);
      setOpen(false);
      const target = notificationTarget({ ...item, recipientId: item.toUserId }, uid);
      if (target) router.push(target);
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : 'Notifikasi gagal dibuka.');
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={needsAttention ? 'Notifikasi, perlu tindakan' : 'Notifikasi'}
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={({ pressed }) => [styles.bell, style, pressed && { opacity: 0.75 }]}
      >
        <Ionicons name="notifications" size={22} color="#2F5AA8" />
        {needsAttention ? <View style={styles.dot} /> : null}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHead}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>Notifikasi</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                onPress={() => setOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={24} color={authColors.ink} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionTitle}>Aktivitas terbaru</Text>
              {fromCache ? (
                <Text accessibilityLiveRegion="polite" style={styles.offlineNotice}>
                  Offline · menampilkan data tersimpan
                </Text>
              ) : null}
              {loading ? (
                <ActivityIndicator color={authColors.navy} style={styles.inboxState} />
              ) : error ? (
                <View style={styles.inboxError}>
                  <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setLoadAttempt((attempt) => attempt + 1)}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryButtonText}>Coba lagi</Text>
                  </Pressable>
                </View>
              ) : currentItems.length === 0 ? (
                <Text style={styles.inboxState}>Belum ada notifikasi.</Text>
              ) : (
                currentItems.map((item) => (
                  <Pressable
                    accessibilityRole="button"
                    key={item.id}
                    onPress={() => void openNotification(item)}
                    style={[styles.notification, !item.read && styles.unreadNotification]}
                  >
                    <View style={styles.notificationCopy}>
                      <Text style={styles.notificationTitle}>{item.title}</Text>
                      <Text style={styles.notificationBody}>{item.body}</Text>
                      <Text style={styles.notificationTime}>
                        {item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : ''}
                      </Text>
                    </View>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                  </Pressable>
                ))
              )}
              {actionError ? <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text> : null}
              <Text style={styles.sectionTitle}>Pengaturan</Text>
              <NotificationSettings />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: authColors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: authColors.white,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: authColors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { color: authColors.navy, fontSize: 20, fontWeight: '800' },
  sectionTitle: { color: authColors.navy, fontSize: 15, fontWeight: '800', marginBottom: 10, marginTop: 6 },
  inboxState: { color: '#64748B', fontSize: 13, textAlign: 'center', paddingVertical: 18 },
  errorText: { color: '#B91C1C', fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  inboxError: { alignItems: 'center' },
  retryButton: { backgroundColor: authColors.navy, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  retryButtonText: { color: authColors.white, fontSize: 13, fontWeight: '700' },
  offlineNotice: { color: '#8A5309', fontSize: 12, marginBottom: 8 },
  notification: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  unreadNotification: { backgroundColor: '#EEF3FF' },
  notificationCopy: { flex: 1 },
  notificationTitle: { color: authColors.ink, fontSize: 14, fontWeight: '700' },
  notificationBody: { color: '#475569', fontSize: 13, lineHeight: 18, marginTop: 4 },
  notificationTime: { color: '#94A3B8', fontSize: 11, marginTop: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2F5AA8', marginLeft: 10 },
});