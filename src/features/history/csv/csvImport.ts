import { db, type AppDb } from '@/db/client';
import { getPetById } from '@/db/repositories/petsRepo';
import {
  createSrrRecord,
  getSrrRecordAnyStateById,
  listSrrRecordsByPet,
  restoreSrrRecord,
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

  let added = 0;
  let skippedDuplicate = 0;

  dbInstance.transaction((tx) => {
    const txDb = tx as unknown as AppDb;
    const existingRows = listSrrRecordsByPet(petId, txDb);
    const existingKeys = new Set<string>(
      existingRows.map((r) => minuteDedupeKey(r.measuredAt, r.bpm)),
    );
    const seenIds = new Set<string>();

    for (const row of parsed.rows) {
      const rawUuid =
        row.id && UUID_V4_RE.test(row.id) ? row.id.toLowerCase() : undefined;
      const dedupeKey = minuteDedupeKey(row.measuredAtUtc, row.bpm);

      if (rawUuid) {
        if (seenIds.has(rawUuid)) {
          skippedDuplicate += 1;
          continue;
        }
        const existingById = getSrrRecordAnyStateById(rawUuid, txDb);
        if (existingById) {
          if (existingById.petId === petId) {
            if (existingById.deletedAt === null) {
              seenIds.add(rawUuid);
              skippedDuplicate += 1;
              continue;
            }
            // Soft-deleted row on this same pet -> restore unless an active duplicate already exists
            if (existingKeys.has(dedupeKey)) {
              seenIds.add(rawUuid);
              skippedDuplicate += 1;
              continue;
            }
            restoreSrrRecord(
              existingById.id,
              {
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
              txDb,
              nowMs,
            );
            seenIds.add(rawUuid);
            existingKeys.add(dedupeKey);
            added += 1;
            continue;
          }
          // Existing UUID belongs to a DIFFERENT pet -> mint a fresh UUID if not duplicate on target pet
          if (existingKeys.has(dedupeKey)) {
            skippedDuplicate += 1;
            continue;
          }
          createSrrRecord(
            {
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
            txDb,
            nowMs,
          );
          seenIds.add(rawUuid);
          existingKeys.add(dedupeKey);
          added += 1;
          continue;
        }
      }

      if (existingKeys.has(dedupeKey)) {
        skippedDuplicate += 1;
        continue;
      }

      createSrrRecord(
        {
          id: rawUuid,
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
        txDb,
        nowMs,
      );

      if (rawUuid) {
        seenIds.add(rawUuid);
      }
      existingKeys.add(dedupeKey);
      added += 1;
    }
  });

  return {
    ok: true,
    missingRequiredColumns: [],
    added,
    skippedDuplicate,
    errors: parsed.errors,
  };
}
