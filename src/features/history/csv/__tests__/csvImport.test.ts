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
});
