import { db, type AppDb } from '@/db/client';
import { getPetById } from '@/db/repositories/petsRepo';
import {
  createSrrRecord,
  listSrrRecordsByPet,
  srrRecordIdExists,
} from '@/db/repositories/srrRepo';
import { parseSrrCsv, type CsvRowError } from './csvCodec';

export interface CsvImportSummary {
  ok: boolean;
  missingRequiredColumns: ('bpm' | 'date')[];
  added: number;
  skippedDuplicate: number;
  errors: CsvRowError[];
}

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function minuteDedupeKey(isoUtc: string, bpm: number): string {
  // Minute-level UTC key: YYYY-MM-DDTHH:mm|bpm
  return `${isoUtc.slice(0, 16)}|${bpm}`;
}

export function importSrrCsvForPet(
  petId: string,
  csvText: string,
  dbInstance: AppDb = db,
  nowMs?: number,
): CsvImportSummary {
  const pet = getPetById(petId, dbInstance);
  if (!pet) {
    throw new Error('Cannot import CSV records: pet not found');
  }
  if (pet.isMemorial) {
    throw new Error('Cannot import CSV records for a pet in Memorial Mode');
  }

  const parsed = parseSrrCsv(csvText);
  if (!parsed.ok) {
    return {
      ok: false,
      missingRequiredColumns: parsed.missingRequiredColumns,
      added: 0,
      skippedDuplicate: 0,
      errors: parsed.errors,
    };
  }

  const existingRows = listSrrRecordsByPet(petId, dbInstance);
  const existingKeys = new Set<string>(
    existingRows.map((r) => minuteDedupeKey(r.measuredAt, r.bpm)),
  );
  const seenIds = new Set<string>();

  let added = 0;
  let skippedDuplicate = 0;

  for (const row of parsed.rows) {
    const validUuid = row.id && UUID_V4_RE.test(row.id) ? row.id : undefined;

    if (validUuid) {
      if (seenIds.has(validUuid) || srrRecordIdExists(validUuid, dbInstance)) {
        skippedDuplicate += 1;
        continue;
      }
    }

    const dedupeKey = minuteDedupeKey(row.measuredAtUtc, row.bpm);
    if (!validUuid && existingKeys.has(dedupeKey)) {
      skippedDuplicate += 1;
      continue;
    }

    createSrrRecord(
      {
        id: validUuid,
        petId,
        bpm: row.bpm,
        durationSec: row.durationSec,
        tapCount: row.tapCount,
        source: 'csv',
        contextTags: row.contextTags,
        memo: row.memo,
        measuredByName: row.measuredByName,
        measuredAt: row.measuredAtUtc,
      },
      dbInstance,
      nowMs,
    );

    if (validUuid) {
      seenIds.add(validUuid);
    }
    existingKeys.add(dedupeKey);
    added += 1;
  }

  return {
    ok: true,
    missingRequiredColumns: [],
    added,
    skippedDuplicate,
    errors: parsed.errors,
  };
}
