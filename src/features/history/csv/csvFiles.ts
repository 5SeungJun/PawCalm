import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ContextTag, SrrRecordRow } from '@/db/schema';
import {
  buildExportFilename,
  buildSrrCsv,
  type CsvHeaderLabels,
} from './csvCodec';
import { importSrrCsvForPet, type CsvImportSummary } from './csvImport';

export async function exportPetRecordsToCsv(
  petName: string,
  records: SrrRecordRow[],
  headerLabels: CsvHeaderLabels,
  tagLabelOf: (tag: ContextTag) => string,
): Promise<{ exported: boolean; rowCount: number }> {
  const activeRecords = records.filter((r) => r.deletedAt === null);
  if (activeRecords.length === 0) {
    return { exported: false, rowCount: 0 };
  }

  const csv = buildSrrCsv(petName, activeRecords, headerLabels, tagLabelOf);
  const filename = buildExportFilename(petName);
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(csv);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });

  return { exported: true, rowCount: activeRecords.length };
}

export async function pickAndImportCsvForPet(
  petId: string,
): Promise<{ canceled: true } | { canceled: false; summary: CsvImportSummary }> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || result.assets.length === 0) {
    return { canceled: true };
  }

  const asset = result.assets[0];
  if (!asset) {
    return { canceled: true };
  }

  const file = new File(asset.uri);
  const content = await file.text();
  const summary = importSrrCsvForPet(petId, content);

  return { canceled: false, summary };
}
