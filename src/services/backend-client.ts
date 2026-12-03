import Constants from 'expo-constants';

import { auth } from '@/lib/firebase';

function devHostFromExpo(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (typeof hostUri !== 'string' || !hostUri.trim()) return null;
  const host = hostUri.split(':')[0]?.trim();
  return host && !host.includes('/') ? host : null;
}

export function getBackendBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_BACKEND_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const browser = typeof window === 'undefined' ? null : window.location;
  if (__DEV__ && browser && ['localhost', '127.0.0.1'].includes(browser.hostname)) {
    return `http://${browser.hostname}:8787`;
  }
  if (__DEV__) {
    const devHost = devHostFromExpo();
    if (devHost) return `http://${devHost}:8787`;
  }
  return '';
}

export function isBackendUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof TypeError) return true;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('expo_public_backend_url') ||
    msg.includes('backend hadirin belum merespons') ||
    msg.includes('failed to fetch') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch failed') ||
    msg.includes('econnrefused') ||
    msg.includes('err_connection_refused')
  );
}

export function backendRequiredError(actionLabel: string): Error {
  return new Error(
    `Backend Hadirin belum aktif atau belum terjangkau untuk ${actionLabel}. Jalankan backend atau atur EXPO_PUBLIC_BACKEND_URL.`,
  );
}

export async function callBackendJson<T>(
  path: string,
  options: { method: 'GET' | 'POST'; body?: unknown; timeoutMs?: number },
): Promise<T> {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) throw new Error('Alamat backend Hadirin (EXPO_PUBLIC_BACKEND_URL) belum dikonfigurasi.');
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

  const idToken = await user.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result === null) {
      throw new Error(result?.error || `Permintaan backend gagal (HTTP ${response.status}).`);
    }
    return result as T;
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new Error('Backend Hadirin belum merespons. Periksa koneksi lalu coba lagi.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
