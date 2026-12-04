import { createTestDb, type TestDbHandle } from '@/db/testing/inMemorySqlite';
import { createPet, updatePet } from '@/db/repositories/petsRepo';
import { listSrrRecordsByPet } from '@/db/repositories/srrRepo';
import { importSrrCsvForPet } from '../csvImport';

describe('importSrrCsvForPet (idempotent dedupe & Memorial Mode guard)', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('is 100% idempotent when importing the same CSV twice (AC-HI3)', () => {
    const pet = createPet({ name: '보리', species: 'dog' }, handle.db);
    const csv = [
      '날짜,호흡수,메모',
      '2026.11.10 22:00,24,첫 기록',
      '2026/11/11 22:30,28,둘째 기록',
    ].join('\r\n');

    const first = importSrrCsvForPet(pet.id, csv, handle.db);
    expect(first).toEqual({
      ok: true,
      missingRequiredColumns: [],
      added: 2,
      skippedDuplicate: 0,
      errors: [],
    });
    expect(listSrrRecordsByPet(pet.id, handle.db)).toHaveLength(2);

    const second = importSrrCsvForPet(pet.id, csv, handle.db);
    expect(second).toEqual({
      ok: true,
      missingRequiredColumns: [],
      added: 0,
      skippedDuplicate: 2,
      errors: [],
    });
    expect(listSrrRecordsByPet(pet.id, handle.db)).toHaveLength(2);
  });

  it('deduplicates by UUID id when present', () => {
    const pet = createPet({ name: 'Mochi', species: 'cat' }, handle.db);
    const csv = [
      'ID,Measured at (UTC),Breaths/min',
      '22222222-2222-4222-8222-222222222222,2026-11-12T10:00:00.000Z,22',
      '22222222-2222-4222-8222-222222222222,2026-11-12T10:00:00.000Z,22',
    ].join('\n');

    const res = importSrrCsvForPet(pet.id, csv, handle.db);
    expect(res.added).toBe(1);
    expect(res.skippedDuplicate).toBe(1);
    expect(listSrrRecordsByPet(pet.id, handle.db)[0]?.id).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
  });

  it('blocks CSV import for pets in Memorial Mode at the repository/import layer', () => {
    const pet = createPet({ name: '별이', species: 'dog' }, handle.db);
    updatePet(
      pet.id,
      { isMemorial: true, memorialAt: '2026-11-01T00:00:00.000Z' },
      handle.db,
    );

    expect(() =>
      importSrrCsvForPet(pet.id, 'Date,BPM\n2026-11-02 10:00,24', handle.db),
    ).toThrow(/Memorial Mode/);
    expect(listSrrRecordsByPet(pet.id, handle.db)).toEqual([]);
  });

  it('restores soft-deleted records when re-importing a backup CSV for the same pet, and mints new UUIDs for another pet', () => {
    const { softDeleteSrrRecord } = require('@/db/repositories/srrRepo');
    const petA = createPet({ name: '보리', species: 'dog' }, handle.db);
    const petB = createPet({ name: '모찌', species: 'cat' }, handle.db);

    const backupCsv = [
      'ID,Measured at (UTC),Breaths/min,Memo',
      '44444444-4444-4444-8444-444444444444,2026-11-15T22:00:00.000Z,24,백업본',
    ].join('\n');

    importSrrCsvForPet(petA.id, backupCsv, handle.db);
    expect(listSrrRecordsByPet(petA.id, handle.db)).toHaveLength(1);

    // User accidentally deletes the record, then re-imports the backup CSV
    softDeleteSrrRecord('44444444-4444-4444-8444-444444444444', handle.db);
    expect(listSrrRecordsByPet(petA.id, handle.db)).toHaveLength(0);

    const restored = importSrrCsvForPet(petA.id, backupCsv, handle.db);
    expect(restored.added).toBe(1);
    expect(listSrrRecordsByPet(petA.id, handle.db)).toHaveLength(1);

    // Importing Pet A's CSV into Pet B mints a new UUID without PK collision
    const crossPet = importSrrCsvForPet(petB.id, backupCsv, handle.db);
    expect(crossPet.added).toBe(1);
    const petBRows = listSrrRecordsByPet(petB.id, handle.db);
    expect(petBRows).toHaveLength(1);
    expect(petBRows[0]?.id).not.toBe('44444444-4444-4444-8444-444444444444');
  });

  it('deduplicates by (minute, bpm) even when third-party CSV rows carry fresh random UUIDs', () => {
    const pet = createPet({ name: '보리', species: 'dog' }, handle.db);
    const csv1 = [
      'ID,Measured at (UTC),Breaths/min',
      '55555555-5555-4555-8555-555555555555,2026-11-16T10:00:10.000Z,26',
    ].join('\n');
    const csv2DifferentUuidSameMinute = [
      'ID,Measured at (UTC),Breaths/min',
      '66666666-6666-4666-8666-666666666666,2026-11-16T10:00:45.000Z,26',
    ].join('\n');

    expect(importSrrCsvForPet(pet.id, csv1, handle.db).added).toBe(1);
    const second = importSrrCsvForPet(
      pet.id,
      csv2DifferentUuidSameMinute,
      handle.db,
    );
    expect(second.added).toBe(0);
    expect(second.skippedDuplicate).toBe(1);
  });
});
