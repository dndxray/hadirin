import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { Lab } from '@/types/lab';

export type CsvTemplateKind = 'lab' | 'praktikan' | 'asprak';

const TEMPLATES: Record<CsvTemplateKind, { filename: string; content: string }> = {
  lab: {
    filename: 'template_laboratorium.csv',
    content: [
      'nama_lab,lokasi,latitude,longitude,radius_meter,grace_menit',
      'Lab Web 3,Gedung A,-6.200200,110.441120,100,15',
      'Lab Mobile 2,Gedung B,-6.201100,110.441250,50,10',
    ].join('\n'),
  },
  praktikan: {
    filename: 'template_penempatan_praktikan.csv',
    content: [
      'nim,nama,email',
      '24060124120043,Syifa Aeni Mudrikah,syifaam@gmail.com',
      '24060124140155,Revalina Salwa Aliya W. P.,revalinasawp@gmail.com',
    ].join('\n'),
  },
  asprak: {
    filename: 'template_penempatan_asprak.csv',
    content: [
      'email,nama',
      'elzakc@gmail.com,Elza Khoirisma Carrynda',
      'fadhilyw@gmail.com,Fadhil Yaafi Widodo',
    ].join('\n'),
  },
};

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function saveAndDownloadCsv(filename: string, content: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error('Direktori penyimpanan perangkat tidak tersedia.');
  }

  const fileUri = `${baseDir}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, `\uFEFF${content}`, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error(`Fitur bagikan file tidak tersedia. File tersimpan di: ${fileUri}`);
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'text/csv',
    dialogTitle: `Unduh ${filename}`,
    UTI: 'public.comma-separated-values-text',
  });
}

export async function downloadCsvTemplate(kind: CsvTemplateKind): Promise<void> {
  const template = TEMPLATES[kind];
  await saveAndDownloadCsv(template.filename, template.content);
}

export async function exportLabsToCsv(labs: Lab[]): Promise<void> {
  if (labs.length === 0) {
    await downloadCsvTemplate('lab');
    return;
  }

  const header = 'nama_lab,lokasi,latitude,longitude,radius_meter,grace_menit';
  const rows = labs.map((lab) =>
    [
      escapeCsvCell(lab.name),
      escapeCsvCell(lab.locationLabel ?? ''),
      escapeCsvCell(lab.latitude),
      escapeCsvCell(lab.longitude),
      escapeCsvCell(lab.radiusMeters),
      escapeCsvCell(lab.graceMinutes),
    ].join(','),
  );

  await saveAndDownloadCsv('data_laboratorium.csv', [header, ...rows].join('\n'));
}