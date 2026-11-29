import { MAX_LAB_RADIUS_METERS } from '@/utils/attendance-location';

export const LAB_NAME_MAX_LENGTH = 120;
export const GRACE_MINUTES_MAX = 120;

export type LabFormValues = {
  courseId: string;       
  name: string;
  locationLabel: string;  
  latitude: string;
  longitude: string;
  radiusMeters: string;
  graceMinutes: string;   
};

export type LabFormErrors = Partial<Record<keyof LabFormValues, string>>;

export type LabInput = {
  courseId: string;     
  name: string;
  locationLabel?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  graceMinutes: number;   
};

function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function parseInteger(text: string): number | null {
  const normalized = text.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isSafeInteger(value) ? value : null;
}

export function validateLabForm(values: LabFormValues): {
  input: LabInput | null;
  errors: LabFormErrors;
} {
  const errors: LabFormErrors = {};

  if (!values.courseId) {
    errors.courseId = 'Pilih mata kuliah terlebih dahulu.';
  }

  const name = values.name.trim();
  if (!name) errors.name = 'Nama laboratorium wajib diisi.';
  else if (name.length > LAB_NAME_MAX_LENGTH) {
    errors.name = `Nama laboratorium maksimal ${LAB_NAME_MAX_LENGTH} karakter.`;
  }

  const latitude = parseDecimal(values.latitude);
  if (!values.latitude.trim()) errors.latitude = 'Latitude wajib diisi.';
  else if (latitude === null) errors.latitude = 'Latitude harus berupa angka.';
  else if (latitude < -90 || latitude > 90) errors.latitude = 'Latitude harus antara -90 dan 90.';

  const longitude = parseDecimal(values.longitude);
  if (!values.longitude.trim()) errors.longitude = 'Longitude wajib diisi.';
  else if (longitude === null) errors.longitude = 'Longitude harus berupa angka.';
  else if (longitude < -180 || longitude > 180) errors.longitude = 'Longitude harus antara -180 dan 180.';

  const radiusMeters = parseInteger(values.radiusMeters);
  if (!values.radiusMeters.trim()) errors.radiusMeters = 'Radius wajib diisi.';
  else if (radiusMeters === null) errors.radiusMeters = 'Radius harus berupa angka bulat.';
  else if (radiusMeters < 1 || radiusMeters > MAX_LAB_RADIUS_METERS) {
    errors.radiusMeters = `Radius harus antara 1 dan ${MAX_LAB_RADIUS_METERS} meter.`;
  }

  const graceMinutes = parseInteger(values.graceMinutes);
  if (!values.graceMinutes.trim()) errors.graceMinutes = 'Toleransi waktu wajib diisi.';
  else if (graceMinutes === null) errors.graceMinutes = 'Toleransi harus berupa angka bulat.';
  else if (graceMinutes < 0 || graceMinutes > GRACE_MINUTES_MAX) {
    errors.graceMinutes = `Toleransi harus antara 0 dan ${GRACE_MINUTES_MAX} menit.`;
  }

  if (Object.keys(errors).length > 0) return { input: null, errors };
  
  return {
    input: {
      courseId: values.courseId,
      name,
      locationLabel: values.locationLabel.trim(),
      latitude: latitude as number,
      longitude: longitude as number,
      radiusMeters: radiusMeters as number,
      graceMinutes: graceMinutes as number,
    },
    errors,
  };
}