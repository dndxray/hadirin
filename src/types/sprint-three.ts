import type { Lab } from './lab';

export type { Lab }; // Re-export biar file lama yang import dari sini tetep jalan
// Koordinat dan metadata yang diterima dari layanan lokasi perangkat.
export type DevicePosition = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
  mocked?: boolean;
};

export type AttendanceQr = {
  type: 'hadirin.attendance';
  version: 1;
  sessionId: string;
  token: string;
};
// Kedua metode membawa posisi. Hasil scan ikut dibawa saat memakai QR.
export type CheckInEvidence = {
  position: DevicePosition;
  method: 'location' | 'qr';
  qr?: AttendanceQr;
};