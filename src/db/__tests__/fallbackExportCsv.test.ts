import { DatabaseSync } from 'node:sqlite';
import {
  buildFallbackCsvFromSqlite,
  RECOVERY_CSV_PREFIX,
} from '@/db/fallbackExportCsv';
import { findForbiddenWords } from '@/i18n/forbiddenWords';
import { createTestDb } from '../testing/inMemorySqlite';
import { createPet } from '@/db/repositories/petsRepo';
import { createSrrRecord } from '@/db/repositories/srrRepo';

describe('buildFallbackCsvFromSqlite (raw SQLite fallback)', () => {
  it('uses a compliant recovery filename prefix with zero forbidden words', () => {
    expect(findForbiddenWords(`${RECOVERY_CSV_PREFIX}20261203.csv`)).toEqual([]);
  });

  it('outputs UTF-8 BOM, CRLF, and RFC 4180 escaping on commas, quotes, and newlines', () => {
    const handle = createTestDb();
    try {
      const pet = createPet({ name: '보리', species: 'dog' }, handle.db);
      createSrrRecord(
        {
          petId: pet.id,
          bpm: 28,
          durationSec: 30,
          tapCount: 14,
          memo: '잠든 상태, "깊은 숨"\n안정적',
        },
        handle.db,
      );

      const res = buildFallbackCsvFromSqlite(handle.raw);
      expect(res.rowCount).toBe(1);
      expect(res.csv.startsWith('\uFEFF')).toBe(true);
      expect(res.csv.includes('\r\n')).toBe(true);
      expect(res.csv).toContain('"잠든 상태, ""깊은 숨""\n안정적"');
    } finally {
      handle.close();
    }
  });

  it('works dynamically on an older partial srr_records schema without Drizzle', () => {
    const legacy = new DatabaseSync(':memory:');
    try {
      legacy.exec(
        'CREATE TABLE srr_records (id TEXT PRIMARY KEY, bpm INTEGER NOT NULL, memo TEXT);',
      );
      legacy
        .prepare('INSERT INTO srr_records (id, bpm, memo) VALUES (?, ?, ?)')
        .run('legacy-1', 25, 'old row');

      const res = buildFallbackCsvFromSqlite({
        getAllSync: <T = Record<string, unknown>>(sql: string) =>
          legacy.prepare(sql).all() as T[],
      });

      expect(res.rowCount).toBe(1);
      expect(res.csv).toBe('\uFEFFid,bpm,memo\r\nlegacy-1,25,old row\r\n');
    } finally {
      legacy.close();
    }
  });

  it('returns empty safely when table is missing or empty', () => {
    const emptyDb = new DatabaseSync(':memory:');
    try {
      const missingRes = buildFallbackCsvFromSqlite({
        getAllSync: <T = Record<string, unknown>>(sql: string) =>
          emptyDb.prepare(sql).all() as T[],
      });
      expect(missingRes).toEqual({ csv: '', rowCount: 0 });

      emptyDb.exec('CREATE TABLE srr_records (id TEXT PRIMARY KEY, bpm INTEGER);');
      const zeroRes = buildFallbackCsvFromSqlite({
        getAllSync: <T = Record<string, unknown>>(sql: string) =>
          emptyDb.prepare(sql).all() as T[],
      });
      expect(zeroRes).toEqual({ csv: '', rowCount: 0 });
    } finally {
      emptyDb.close();
    }
  });
});
