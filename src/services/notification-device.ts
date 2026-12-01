import { auth } from '@/lib/firebase';
import { pushRegistrationGeneration, savePushToken, unregisterPushTokenForCurrentUser } from '@/services/push-registration';
import { firebaseErrorMessage } from '@/utils/firebase-error';
import { notificationTarget } from '@/utils/notification-routing';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type PushStatus = { phase: 'not-requested' | 'denied' | 'ready' | 'error' | 'unsupported'; message: string; canAskAgain?: boolean };
export type ReceivedPush = { id: string; title: string; body: string; data: Record<string, unknown> };

async function sdk() {
  try { return await import('expo-notifications'); }
  catch { throw new Error('Modul notifikasi belum tersedia. Pasang development build Hadirin terbaru.'); }
}

export async function registerDeviceNotifications(uid: string, requestPermission: boolean): Promise<PushStatus> {
  const version = pushRegistrationGeneration();
  if (Platform.OS === 'web') {
    return { phase: 'unsupported', message: 'Push FCM tidak didukung di browser. Gunakan development build Android untuk menerima push.' };
  }
  if (Platform.OS !== 'android') {
    return { phase: 'unsupported', message: 'Push FCM langsung saat ini hanya dikonfigurasi untuk Android.' };
  }
  if (Constants.appOwnership === 'expo') {
    return { phase: 'unsupported', message: 'Gunakan development build Hadirin, bukan Expo Go, untuk menguji push notification.' };
  }

  try {
    const notifications = await sdk();
    await notifications.setNotificationChannelAsync('praktikum', {
      name: 'Kegiatan praktikum', importance: notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250], sound: 'default',
    });

    let permission = await notifications.getPermissionsAsync();
    const allowed = () => permission.granted;
    if (!allowed() && permission.canAskAgain && requestPermission) permission = await notifications.requestPermissionsAsync();
    if (!allowed()) {
      if (permission.status === 'denied') await unregisterPushTokenForCurrentUser();
      return {
        phase: permission.status === 'denied' ? 'denied' : 'not-requested',
        canAskAgain: permission.canAskAgain,
        message: permission.status === 'denied'
          ? 'Izin notifikasi ditolak. Izinkan notifikasi Hadirin di pengaturan perangkat, lalu periksa kembali.'
          : 'Aktifkan notifikasi untuk menerima pemberitahuan sesi dan keputusan izin.',
      };
    }

    // Token FCM asli milik perangkat ini (bukan ExpoPushToken).
    let timer: ReturnType<typeof setTimeout> | undefined;
    let token: Awaited<ReturnType<typeof notifications.getDevicePushTokenAsync>>;
    try {
      token = await Promise.race([
        notifications.getDevicePushTokenAsync(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Layanan FCM belum merespons dalam 15 detik. Periksa internet dan google-services.json, lalu coba lagi.')), 15_000);
        }),
      ]);
    } finally { if (timer) clearTimeout(timer); }

    if (typeof token.data !== 'string' || !token.data) {
      throw new Error('Token FCM dari perangkat tidak valid. Coba daftar ulang notifikasi.');
    }
    await savePushToken(uid, token.data, version);
    return { phase: 'ready', message: 'Izin diberikan dan token FCM perangkat tersimpan. Siap menerima push jika backend sudah berjalan dengan kredensial Firebase Admin.' };
  } catch (error) {
    const message = error && typeof error === 'object' && 'code' in error
      ? firebaseErrorMessage(error) : (error as Error)?.message;
    return { phase: 'error', message: `Notifikasi belum siap. ${message || 'Periksa koneksi, development build, dan konfigurasi FCM (google-services.json).'}` };
  }
}

export async function listenDeviceNotifications(
  onReceive: (push: ReceivedPush) => void,
  onResponse: (push: ReceivedPush) => void,
  onTokenChanged: () => void,
): Promise<() => void> {
  if (Platform.OS === 'web' || Constants.appOwnership === 'expo') return () => {};
  const notifications = await sdk();
  let disposed = false;

  const read = (notification: import('expo-notifications').Notification): ReceivedPush => {
    // Pada push FCM langsung, payload `data` bisa berada di content.data
    // atau di trigger.remoteMessage.data; gabungkan keduanya.
    const trigger = notification.request.trigger as unknown as { remoteMessage?: { data?: Record<string, unknown> } } | null;
    return {
      id: notification.request.identifier,
      title: notification.request.content.title || 'Pemberitahuan praktikum',
      body: notification.request.content.body || '',
      data: { ...(trigger?.remoteMessage?.data ?? {}), ...(notification.request.content.data ?? {}) },
    };
  };

  notifications.setNotificationHandler({
    handleNotification: async notification => {
      const uid = auth.currentUser?.uid;
      const accepted = !!uid && !!notificationTarget(read(notification).data, uid);
      return { shouldShowBanner: accepted, shouldShowList: accepted, shouldPlaySound: accepted, shouldSetBadge: false };
    },
  });

  const received = notifications.addNotificationReceivedListener(notification => { if (!disposed) onReceive(read(notification)); });
  const response = notifications.addNotificationResponseReceivedListener(event => {
    if (disposed) return;
    onResponse(read(event.notification));
    void notifications.clearLastNotificationResponseAsync().catch(() => {});
  });
  const token = notifications.addPushTokenListener(() => { if (!disposed) onTokenChanged(); });

  void notifications.getLastNotificationResponseAsync().then(async initial => {
    if (!disposed && initial) {
      onResponse(read(initial.notification));
      await notifications.clearLastNotificationResponseAsync();
    }
  }).catch(() => {});

  return () => { disposed = true; received.remove(); response.remove(); token.remove(); };
}