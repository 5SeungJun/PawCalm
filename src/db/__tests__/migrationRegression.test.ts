import fs from 'node:fs';
import path from 'node:path';
import { createTestDb } from '../testing/inMemorySqlite';
import { createPet, listActivePets } from '@/db/repositories/petsRepo';
import { createSrrRecord, listSrrRecordsByPet } from '@/db/repositories/srrRepo';
import {
  createMedication,
  listActiveMedications,
  listMedLogsByPet,
  logMedicationDose,
} from '@/db/repositories/medsRepo';

function getOrderedMigrationFiles(): string[] {
  const dir = path.resolve(__dirname, '../migrations');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(dir, f));
}

function applySqlFile(execSync: (sql: string) => void, filePath: string): void {
  const content = fs.readFileSync(filePath, 'utf8');
  const statements = content
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const stmt of statements) {
    execSync(stmt);
  }
}

describe('SQLite migration regression & additive-only policy (TASK 2.6)', () => {
  it('enforces additive-only SQL across all bundled migrations (no DROP/RENAME)', () => {
    const files = getOrderedMigrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(1);

    const destructivePattern =
      /\b(DROP\s+TABLE|DROP\s+COLUMN|RENAME\s+COLUMN|ALTER\s+TABLE\s+\S+\s+RENAME\s+TO)\b/i;

    for (const file of files) {
      const sql = fs.readFileSync(file, 'utf8');
      expect({
        file: path.basename(file),
        hasDestructive: destructivePattern.test(sql),
      }).toEqual({
        file: path.basename(file),
        hasDestructive: false,
      });
    }
  });

  it('preserves 100% of seeded v0 rows across sequential migration upgrades with full integrity', () => {
    const files = getOrderedMigrationFiles();
    const firstMigration = files[0];
    expect(firstMigration).toBeDefined();

    const handle = createTestDb({ applyMigrations: false });
    try {
      // 1) Boot v0 schema (initial shipped migration)
      applySqlFile(handle.raw.execSync, firstMigration!);

      // 2) Seed realistic v0 user data across all 4 tables
      const pet = createPet(
        { name: '보리', species: 'dog', alertThresholdBpm: 30 },
        handle.db,
      );
      const rec1 = createSrrRecord(
        {
          petId: pet.id,
          bpm: 24,
          durationSec: 30,
          tapCount: 12,
          contextTags: ['deep_sleep'],
          memo: 'v0 baseline',
        },
        handle.db,
      );
      const rec2 = createSrrRecord(
        {
          petId: pet.id,
          bpm: 32,
          durationSec: 15,
          tapCount: 8,
          source: 'manual',
          contextTags: ['med_change', 'hot_room'],
          memo: 'v0 manual entry',
        },
        handle.db,
      );
      const med = createMedication(
        {
          petId: pet.id,
          name: 'Pimobendan',
          dosage: '2.5mg',
          scheduleTimes: ['08:00', '20:00'],
        },
        handle.db,
      );
      const log = logMedicationDose(
        {
          medicationId: med.id,
          petId: pet.id,
          scheduledSlot: '2026-12-01T08:00',
          checkedByName: '엄마',
        },
        handle.db,
      );

      // 3) Apply every subsequent migration sequentially (future v1, v2, ...)
      for (const nextFile of files.slice(1)) {
        applySqlFile(handle.raw.execSync, nextFile);
      }

      // 4) Assert zero row loss and intact payloads
      expect(listActivePets(handle.db).map((p) => p.id)).toEqual([pet.id]);
      const recordsAfter = listSrrRecordsByPet(pet.id, handle.db);
      expect(recordsAfter).toHaveLength(2);
      expect(recordsAfter.map((r) => r.id).sort()).toEqual(
        [rec1.id, rec2.id].sort(),
      );
      expect(listActiveMedications(pet.id, handle.db).map((m) => m.id)).toEqual([
        med.id,
      ]);
      expect(listMedLogsByPet(pet.id, handle.db).map((l) => l.id)).toEqual([
        log.id,
      ]);

      // 5) SQLite engine integrity & foreign-key checks
      const integrity = handle.raw.getAllSync<{ integrity_check: string }>(
        'PRAGMA integrity_check;',
      );
      expect(integrity[0]?.integrity_check).toBe('ok');

      const fkViolations = handle.raw.getAllSync('PRAGMA foreign_key_check;');
      expect(fkViolations).toEqual([]);
    } finally {
      handle.close();
    }
  });
});
