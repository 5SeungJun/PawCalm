import { eq } from 'drizzle-orm';
import { createTestDb, type TestDbHandle } from '../testing/inMemorySqlite';
import {
  countLivingPets,
  createPet,
  getPetById,
  listActivePets,
  softDeletePet,
  updatePet,
} from '@/db/repositories/petsRepo';
import {
  createSrrRecord,
  get7DaySummary,
  getSrrRecordById,
  listSrrRecordsByPet,
  softDeleteSrrRecord,
  updateSrrRecord,
} from '@/db/repositories/srrRepo';
import {
  countActiveReminderSlots,
  createMedication,
  listActiveMedications,
  listMedLogsByPet,
  logMedicationDose,
  softDeleteMedication,
  undoMedicationDose,
  updateMedication,
} from '@/db/repositories/medsRepo';
import { pets } from '@/db/schema';

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_UTC_MS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('SQLite repositories (Drizzle + real generated SQL migrations)', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  describe('petsRepo', () => {
    it('assigns UUIDv4, UTC ISO timestamps, and isSynced=false on create and update', () => {
      const t0 = Date.UTC(2026, 11, 3, 10, 0, 0);
      const created = createPet(
        { name: '  보리  ', species: 'dog', alertThresholdBpm: 30 },
        handle.db,
        t0,
      );

      expect(created.id).toMatch(UUID_V4_RE);
      expect(created.name).toBe('보리');
      expect(created.createdAt).toMatch(ISO_UTC_MS_RE);
      expect(created.updatedAt).toBe(created.createdAt);
      expect(created.deletedAt).toBeNull();
      expect(created.isSynced).toBe(false);

      // Simulate synced row, then verify update resets isSynced=false and bumps updatedAt
      handle.db
        .update(pets)
        .set({ isSynced: true })
        .where(eq(pets.id, created.id))
        .run();

      const t1 = t0 + 60_000;
      const updated = updatePet(
        created.id,
        { alertThresholdBpm: 28 },
        handle.db,
        t1,
      );

      expect(updated?.alertThresholdBpm).toBe(28);
      expect(updated?.isSynced).toBe(false);
      expect(updated?.updatedAt).toBe(new Date(t1).toISOString());
      expect(updated?.createdAt).toBe(created.createdAt);
    });

    it('excludes soft-deleted pets from active queries', () => {
      const pet = createPet({ name: 'Mochi', species: 'cat' }, handle.db);
      expect(listActivePets(handle.db)).toHaveLength(1);
      expect(countLivingPets(handle.db)).toBe(1);

      softDeletePet(pet.id, handle.db);
      expect(listActivePets(handle.db)).toEqual([]);
      expect(getPetById(pet.id, handle.db)).toBeUndefined();
      expect(countLivingPets(handle.db)).toBe(0);
    });

    it('enforces alert_threshold_bpm CHECK constraints (10..80)', () => {
      expect(() =>
        createPet({ name: 'Low', species: 'dog', alertThresholdBpm: 9 }, handle.db),
      ).toThrow();
      expect(() =>
        createPet({ name: 'High', species: 'dog', alertThresholdBpm: 81 }, handle.db),
      ).toThrow();
    });
  });

  describe('srrRepo', () => {
    it('persists fixed-key tags, truncates memo to 100 chars, and filters soft deletes', () => {
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db);
      const longMemo = 'a'.repeat(130);
      const record = createSrrRecord(
        {
          petId: pet.id,
          bpm: 24,
          durationSec: 30,
          tapCount: 12,
          contextTags: ['deep_sleep', 'hot_room'],
          memo: longMemo,
          measuredByName: 'Mom',
        },
        handle.db,
      );

      expect(record.id).toMatch(UUID_V4_RE);
      expect(record.contextTags).toEqual(['deep_sleep', 'hot_room']);
      expect(record.memo).toHaveLength(100);
      expect(record.isSynced).toBe(false);

      const edited = updateSrrRecord(
        record.id,
        { bpm: 26, memo: 'updated' },
        handle.db,
      );
      expect(edited?.bpm).toBe(26);
      expect(edited?.isSynced).toBe(false);

      softDeleteSrrRecord(record.id, handle.db);
      expect(listSrrRecordsByPet(pet.id, handle.db)).toEqual([]);
      expect(getSrrRecordById(record.id, handle.db)).toBeUndefined();
    });

    it('enforces bpm (1..200) and duration_sec (15|30|60|null) CHECK constraints', () => {
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db);

      expect(() =>
        createSrrRecord({ petId: pet.id, bpm: 0, durationSec: 30, tapCount: 0 }, handle.db),
      ).toThrow();
      expect(() =>
        createSrrRecord({ petId: pet.id, bpm: 201, durationSec: 30, tapCount: 100 }, handle.db),
      ).toThrow();
      expect(() =>
        createSrrRecord(
          {
            petId: pet.id,
            bpm: 24,
            durationSec: 45 as unknown as 30,
            tapCount: 10,
          },
          handle.db,
        ),
      ).toThrow();
    });

    it('calculates 7-day summary accurately while excluding stale and deleted rows', () => {
      const now = Date.UTC(2026, 11, 3, 12, 0, 0);
      const pet = createPet(
        { name: 'Bori', species: 'dog', alertThresholdBpm: 30 },
        handle.db,
        now,
      );

      // 8 days ago -> excluded
      createSrrRecord(
        {
          petId: pet.id,
          bpm: 50,
          durationSec: 30,
          tapCount: 25,
          measuredAt: new Date(now - 8 * 86_400_000).toISOString(),
        },
        handle.db,
        now,
      );

      // Within 7 days: 20, 26, 34 (1 above threshold 30)
      createSrrRecord(
        {
          petId: pet.id,
          bpm: 20,
          durationSec: 30,
          tapCount: 10,
          measuredAt: new Date(now - 2 * 86_400_000).toISOString(),
        },
        handle.db,
        now,
      );
      createSrrRecord(
        {
          petId: pet.id,
          bpm: 26,
          durationSec: 30,
          tapCount: 13,
          measuredAt: new Date(now - 1 * 86_400_000).toISOString(),
        },
        handle.db,
        now,
      );
      createSrrRecord(
        {
          petId: pet.id,
          bpm: 34,
          durationSec: 15,
          tapCount: 9,
          measuredAt: new Date(now - 3_600_000).toISOString(),
        },
        handle.db,
        now,
      );

      const deletedRow = createSrrRecord(
        {
          petId: pet.id,
          bpm: 60,
          durationSec: 15,
          tapCount: 15,
          measuredAt: new Date(now - 1_800_000).toISOString(),
        },
        handle.db,
        now,
      );
      softDeleteSrrRecord(deletedRow.id, handle.db, now);

      const summary = get7DaySummary(pet.id, 30, handle.db, now);
      expect(summary.count).toBe(3);
      expect(summary.avgBpm).toBe(27);
      expect(summary.minBpm).toBe(20);
      expect(summary.maxBpm).toBe(34);
      expect(summary.aboveThresholdCount).toBe(1);
      expect(summary.latestBpm).toBe(34);
      expect(summary.recentPoints.map((p) => p.bpm)).toEqual([20, 26, 34]);
    });

    it('blocks creating, updating, or deleting SRR records for a pet in Memorial Mode (R3 / AC-C2)', () => {
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db);
      const existing = createSrrRecord(
        { petId: pet.id, bpm: 22, durationSec: 30, tapCount: 11 },
        handle.db,
      );

      updatePet(
        pet.id,
        { isMemorial: true, memorialAt: new Date().toISOString() },
        handle.db,
      );

      expect(() =>
        createSrrRecord({ petId: pet.id, bpm: 24, durationSec: 30, tapCount: 12 }, handle.db),
      ).toThrow(/Memorial Mode/);
      expect(() =>
        updateSrrRecord(existing.id, { bpm: 25 }, handle.db),
      ).toThrow(/Memorial Mode/);
      expect(() => softDeleteSrrRecord(existing.id, handle.db)).toThrow(
        /Memorial Mode/,
      );
      expect(listSrrRecordsByPet(pet.id, handle.db)).toHaveLength(1);
    });
  });

  describe('medsRepo', () => {
    it('records change_history snapshots on start, dose_change, and stop, ignoring schedule order permutations', () => {
      const t0 = Date.UTC(2026, 11, 1, 8, 0, 0);
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db, t0);

      const med = createMedication(
        {
          petId: pet.id,
          name: 'Pimobendan',
          dosage: '1.25mg',
          scheduleTimes: ['20:00', '08:00'],
        },
        handle.db,
        t0,
      );
      expect(med.scheduleTimes).toEqual(['08:00', '20:00']);
      expect(med.changeHistory).toEqual([
        { at: new Date(t0).toISOString(), type: 'start', label: 'Pimobendan 1.25mg' },
      ]);

      // Passing identical times in reverse order must NOT record a spurious dose_change
      const sameTimes = updateMedication(
        med.id,
        { scheduleTimes: ['08:00', '20:00'] },
        handle.db,
        t0 + 1000,
      );
      expect(sameTimes?.changeHistory).toHaveLength(1);

      const t1 = t0 + 86_400_000;
      const updated = updateMedication(
        med.id,
        { dosage: '2.5mg' },
        handle.db,
        t1,
      );
      expect(updated?.changeHistory).toHaveLength(2);
      expect(updated?.changeHistory[1]).toEqual({
        at: new Date(t1).toISOString(),
        type: 'dose_change',
        label: 'Pimobendan 1.25mg → Pimobendan 2.5mg',
      });

      const log = logMedicationDose(
        {
          medicationId: med.id,
          petId: pet.id,
          scheduledSlot: '2026-12-02T08:00',
          checkedByName: 'Dad',
        },
        handle.db,
        t1,
      );
      expect(log.scheduledSlot).toBe('2026-12-02T08:00');
      expect(listMedLogsByPet(pet.id, handle.db)).toHaveLength(1);

      softDeleteMedication(med.id, handle.db, t1 + 1000);
      expect(listActiveMedications(pet.id, handle.db)).toEqual([]);
    });

    it('prevents duplicate logs for the same scheduledSlot and supports undoMedicationDose', () => {
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db);
      const med = createMedication(
        { petId: pet.id, name: 'Vetmedin', scheduleTimes: ['08:00', '20:00'] },
        handle.db,
      );

      expect(countActiveReminderSlots(handle.db)).toBe(2);

      const first = logMedicationDose(
        { medicationId: med.id, petId: pet.id, scheduledSlot: '2026-12-03T08:00' },
        handle.db,
      );
      const dup = logMedicationDose(
        { medicationId: med.id, petId: pet.id, scheduledSlot: '2026-12-03T08:00' },
        handle.db,
      );

      expect(dup.id).toBe(first.id);
      expect(listMedLogsByPet(pet.id, handle.db)).toHaveLength(1);

      undoMedicationDose(first.id, handle.db);
      expect(listMedLogsByPet(pet.id, handle.db)).toHaveLength(0);
    });

    it('blocks medication and dose log writes for a pet in Memorial Mode', () => {
      const pet = createPet({ name: 'Bori', species: 'dog' }, handle.db);
      const med = createMedication(
        { petId: pet.id, name: 'Vetmedin', scheduleTimes: ['08:00'] },
        handle.db,
      );
      const log = logMedicationDose(
        { medicationId: med.id, petId: pet.id, scheduledSlot: '2026-12-03T08:00' },
        handle.db,
      );

      updatePet(pet.id, { isMemorial: true, memorialAt: '2026-12-04T00:00:00.000Z' }, handle.db);

      expect(countActiveReminderSlots(handle.db)).toBe(0);
      expect(() =>
        createMedication({ petId: pet.id, name: 'NewMed' }, handle.db),
      ).toThrow(/Memorial Mode/);
      expect(() =>
        updateMedication(med.id, { dosage: '2mg' }, handle.db),
      ).toThrow(/Memorial Mode/);
      expect(() => softDeleteMedication(med.id, handle.db)).toThrow(/Memorial Mode/);
      expect(() =>
        logMedicationDose({ medicationId: med.id, petId: pet.id }, handle.db),
      ).toThrow(/Memorial Mode/);
      expect(() => undoMedicationDose(log.id, handle.db)).toThrow(/Memorial Mode/);
    });
  });
});
