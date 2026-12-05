/* global Buffer */
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { processAttendanceRecord, startAttendanceWorker } from './src/attendance-processor.mjs';
import { deleteEmptyLab, expireScheduledSessions, movePlacement, openScheduledSession, savePlacements, saveScheduledSessions } from './src/lab-operations.mjs';
import { startNotificationWorker } from './src/notification-worker.mjs';
import {
  createOrResumeCheckout,
  handleMidtransWebhook,
  syncBillPaymentStatus,
} from './src/payment-processor.mjs';
import { lookupPlacementAccounts, readAslabBillAttempts, readRelatedProfiles } from './src/user-directory.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Interval pengecekan sesi kedaluwarsa. Dinaikkan dari 30 detik ke 5 menit
// supaya kuota baca Firestore tidak cepat habis saat development.
const EXPIRY_INTERVAL_MS = 300_000;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));
loadEnvFile(path.join(rootDir, '.env'));

function initFirebaseAdmin() {
  if (getApps().length > 0) return;

  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
    ? path.resolve(rootDir, process.env.GOOGLE_APPLICATION_CREDENTIALS)
    : path.join(rootDir, 'service-account.json');

  if (fs.existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    if (projectId && serviceAccount.project_id !== projectId) {
      throw new Error('Kredensial Firebase Admin tidak cocok dengan proyek backend.');
    }
    initializeApp({
      credential: cert(serviceAccount),
      ...(projectId ? { projectId } : {}),
    });
    return;
  }

  initializeApp({
    credential: applicationDefault(),
    ...(projectId ? { projectId } : {}),
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 1024 * 256) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error('Payload terlalu besar.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Format JSON tidak valid.');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function authenticateBearer(req, adminAuth) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    const err = new Error('Token autentikasi diperlukan.');
    err.statusCode = 401;
    throw err;
  }
  try {
    return await adminAuth.verifyIdToken(match[1].trim());
  } catch (cause) {
    // Log alasan sebenarnya supaya mudah dilacak (project salah, token kedaluwarsa, jam tidak akurat).
    console.warn('[Hadirin Backend] verifyIdToken gagal:', cause?.code, cause?.message);
    const err = new Error('Sesi autentikasi tidak valid atau sudah kedaluwarsa.');
    err.statusCode = 401;
    throw err;
  }
}

export function createBackendHandler({ db, adminAuth, midtransConfig, fineAmountIdr, clock }) {
  const activeClock = clock || {
    serverTimestamp: () => FieldValue.serverTimestamp(),
    fromMillis: (ms) => Timestamp.fromMillis(ms),
  };
  return async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'hadirin-final-backend',
          midtransMode: midtransConfig.isProduction ? 'production' : 'sandbox',
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/attendance/process') {
        const decoded = await authenticateBearer(req, adminAuth);
        const body = await readJsonBody(req);
        const attendanceId = body?.attendanceId;
        if (typeof attendanceId !== 'string' || !attendanceId.trim()) {
          sendJson(res, 400, { error: 'attendanceId wajib diisi.' });
          return;
        }
        const result = await processAttendanceRecord(db, attendanceId.trim(), {
          requesterUid: decoded.uid,
          fineAmountIdr,
          clock: activeClock,
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/sessions/schedule') {
        const { uid } = await authenticateBearer(req, adminAuth);
        sendJson(res, 200, await saveScheduledSessions(db, uid, await readJsonBody(req)));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/sessions/open') {
        const { uid } = await authenticateBearer(req, adminAuth);
        const { sessionId } = await readJsonBody(req) ?? {};
        sendJson(res, 200, await openScheduledSession(db, uid, sessionId));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/labs/delete') {
        const { uid } = await authenticateBearer(req, adminAuth);
        const { labId } = await readJsonBody(req) ?? {};
        sendJson(res, 200, await deleteEmptyLab(db, uid, labId));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/placements/save') {
        const { uid } = await authenticateBearer(req, adminAuth);
        const { items } = await readJsonBody(req) ?? {};
        sendJson(res, 200, await savePlacements(db, uid, items));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/placements/move') {
        const { uid } = await authenticateBearer(req, adminAuth);
        sendJson(res, 200, await movePlacement(db, uid, await readJsonBody(req)));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/placements/lookup') {
        const { uid } = await authenticateBearer(req, adminAuth);
        sendJson(res, 200, await lookupPlacementAccounts(db, uid, await readJsonBody(req)));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/profiles/related') {
        const { uid } = await authenticateBearer(req, adminAuth);
        sendJson(res, 200, await readRelatedProfiles(db, uid, await readJsonBody(req)));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/payments/aslab-attempts') {
        const { uid } = await authenticateBearer(req, adminAuth);
        const { billId } = await readJsonBody(req) ?? {};
        sendJson(res, 200, await readAslabBillAttempts(db, uid, billId));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/payments/checkout') {
        const decoded = await authenticateBearer(req, adminAuth);
        const body = await readJsonBody(req);
        const billId = body?.billId;
        const result = await createOrResumeCheckout({
          db,
          uid: decoded.uid,
          billId,
          customerEmail: decoded.email,
          customerName: decoded.name,
          midtransConfig,
          clock: activeClock,
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/api/payments/status/')) {
        const decoded = await authenticateBearer(req, adminAuth);
        const billId = decodeURIComponent(pathname.slice('/api/payments/status/'.length)).trim();
        if (!billId) {
          sendJson(res, 400, { error: 'ID tagihan wajib diisi.' });
          return;
        }
        const statusResult = await syncBillPaymentStatus({
          db,
          uid: decoded.uid,
          billId,
          midtransConfig,
          clock: activeClock,
        });
        sendJson(res, 200, statusResult);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/webhooks/midtrans') {
        const body = await readJsonBody(req);
        const result = await handleMidtransWebhook({
          db,
          payload: body,
          serverKey: midtransConfig.serverKey,
          clock: activeClock,
        });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
    } catch (error) {
      const statusCode = Number(error?.statusCode) || 500;
      if (statusCode >= 500) console.error('[Hadirin Backend]', pathname, error?.code ?? error?.name ?? 'error');
      const safeMessage = statusCode >= 500 ? 'Terjadi gangguan pada server. Coba lagi.' : error.message;
      sendJson(res, statusCode, { error: safeMessage });
    }
  };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  initFirebaseAdmin();
  console.log('[Hadirin Backend] Firebase project:', getApps()[0].options.projectId);
  const db = getFirestore();
  const adminAuth = getAuth();
  const port = Number(process.env.PORT) || 8787;
  const midtransConfig = {
    serverKey: process.env.MIDTRANS_SERVER_KEY || '',
    isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
  };
  const fineAmountIdr = Number(process.env.FINE_AMOUNT_IDR) || 10_000;

  const server = http.createServer(
    createBackendHandler({ db, adminAuth, midtransConfig, fineAmountIdr })
  );
  const stopNotifications = startNotificationWorker(db);
  const stopAttendance = startAttendanceWorker(db, {
    fineAmountIdr,
    clock: { serverTimestamp: () => FieldValue.serverTimestamp(), fromMillis: (ms) => Timestamp.fromMillis(ms) },
  });
  let expiring = false;
  async function expireSessions() {
    if (expiring) return;
    expiring = true;
    try { await expireScheduledSessions(db); }
    catch (error) { console.warn('[Hadirin] Sinkronisasi sesi berakhir akan diulang.', error.code ?? error.name, error.message); }
    finally { expiring = false; }
  }
  const expiryTimer = setInterval(expireSessions, EXPIRY_INTERVAL_MS);
  expiryTimer.unref();
  void expireSessions();
  server.on('close', stopNotifications);
  server.on('close', stopAttendance);
  server.on('close', () => clearInterval(expiryTimer));

  server.listen(port, () => {
    console.log(`[Hadirin Backend] Berjalan di http://localhost:${port} (Midtrans: ${midtransConfig.isProduction ? 'production' : 'sandbox'})`);
  });
}