import { auth, db } from '@/lib/firebase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { arrayRemove, arrayUnion, doc, updateDoc } from 'firebase/firestore';

// Cache lokal token yang pernah didaftarkan perangkat ini (dipakai saat logout).
// Kunci baru, terpisah dari cache lama milik alur Expo Push.
const KEY = 'hadirin.fcm-registration';
// Field di dokumen users/{uid}: daftar token FCM perangkat milik akun ini.
const FIELD = 'fcmTokens';

let generation = 0;
let pendingWrite: Promise<void> | null = null;
let pendingCleanup: Promise<void> | null = null;

// Token FCM berupa string panjang (~160 karakter) berisi huruf, angka, "_", "-", ":" dan ".".
function validFcmToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_:.-]{50,4096}$/.test(value);
}

export function pushRegistrationGeneration() { return generation; }

export async function savePushToken(uid: string, token: string, expectedGeneration: number) {
  if (pendingCleanup) throw new Error('Notifikasi sedang dinonaktifkan. Tunggu proses selesai sebelum mendaftarkan perangkat kembali.');
  if (!validFcmToken(token)) throw new Error('Token FCM dari perangkat tidak valid. Coba daftar ulang notifikasi.');
  if (auth.currentUser?.uid !== uid || expectedGeneration !== generation) throw new Error('Akun berubah saat menyiapkan notifikasi. Coba lagi setelah login.');

  const previousRaw = await AsyncStorage.getItem(KEY);
  let previous: { uid?: string; token?: string; tokens?: string[] } | null = null;
  try { previous = previousRaw ? JSON.parse(previousRaw) : null; } catch { previous = null; }
  if (previous?.uid && previous.uid !== uid) {
    throw new Error('Token perangkat masih terhubung ke akun lain. Masuk ke akun sebelumnya, aktifkan notifikasi lalu logout dengan koneksi internet sebelum memakai akun baru.');
  }
  if (pendingCleanup || auth.currentUser?.uid !== uid || expectedGeneration !== generation) throw new Error('Pendaftaran notifikasi dibatalkan karena akun berubah.');

  const oldTokens = [...new Set([...(Array.isArray(previous?.tokens) ? previous.tokens : []), previous?.token].filter(validFcmToken))];

  const operation = (async () => {
    // Simpan semua token yang mungkin terdaftar sebelum menulis. Logout tetap bisa
    // membersihkan walau konfirmasi Firestore atau penulisan cache berikutnya gagal.
    await AsyncStorage.setItem(KEY, JSON.stringify({ uid, tokens: [...new Set([...oldTokens, token])] }));
    const replaced = oldTokens.filter(value => value !== token);
    if (replaced.length) {
      await updateDoc(doc(db, 'users', uid), { [FIELD]: arrayRemove(...replaced) });
    }
    await updateDoc(doc(db, 'users', uid), { [FIELD]: arrayUnion(token) });
    await AsyncStorage.setItem(KEY, JSON.stringify({ uid, tokens: [token] }));
  })();
  pendingWrite = operation;
  try { await operation; } finally { if (pendingWrite === operation) pendingWrite = null; }
}

async function removeStoredTokens() {
  await pendingWrite?.catch(() => {});
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return;
  let saved: { uid?: string; token?: string; tokens?: string[] };
  try { saved = JSON.parse(raw); } catch { await AsyncStorage.removeItem(KEY); return; }
  if (!saved || typeof saved !== 'object') { await AsyncStorage.removeItem(KEY); return; }
  const tokens = [...new Set([...(Array.isArray(saved.tokens) ? saved.tokens : []), saved.token].filter(validFcmToken))];
  if (!saved.uid || !tokens.length) {
    await AsyncStorage.removeItem(KEY); return;
  }
  if (saved.uid !== auth.currentUser?.uid) return;
  try { await updateDoc(doc(db, 'users', saved.uid), { [FIELD]: arrayRemove(...tokens) }); }
  catch (error) { if ((error as { code?: string }).code !== 'not-found') throw error; }
  await AsyncStorage.removeItem(KEY);
}

export async function unregisterPushTokenForCurrentUser() {
  if (!pendingCleanup) {
    generation += 1;
    const operation = removeStoredTokens();
    pendingCleanup = operation;
    const finish = () => { generation += 1; if (pendingCleanup === operation) pendingCleanup = null; };
    void operation.then(finish, finish);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      pendingCleanup,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Pelepasan token notifikasi belum selesai. Sambungkan internet lalu coba keluar kembali.')), 10_000); }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}