import { createTestDb, type TestDbHandle } from '@/db/testing/inMemorySqlite';
import {
  countLivingPets,
  createPet,
  getPetById,
} from '@/db/repositories/petsRepo';
import {
  createMedication,
  getMedicationById,
  listActiveMedications,
  listAllActiveMedicationsForLivingPets,
  logMedicationDose,
} from '@/db/repositories/medsRepo';
import {
  createSrrRecord,
  listSrrRecordsByPet,
} from '@/db/repositories/srrRepo';
import {
  notificationIdForSlot,
  reconcileNotifications,
  type NotificationsAdapter,
  type ScheduledNotificationLike,
} from '@/features/care/notifications';
import { activateMemorialMode } from '../memorial';

describe('activateMemorialMode (AC-C1, AC-C2)', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('atomically marks pet memorial, stops active meds with change_history stop, frees living pet slot, cancels all pet notifications, and preserves read-only records', async () => {
    const t0 = Date.UTC(2026, 3, 1, 8, 0, 0);
    const tMemorial = Date.UTC(2026, 3, 20, 12, 0, 0);

    const pet1 = createPet({ name: '보리', species: 'dog' }, handle.db, t0);
    const pet2 = createPet({ name: '모찌', species: 'cat' }, handle.db, t0);

    createSrrRecord(
      { petId: pet1.id, bpm: 24, durationSec: 30, tapCount: 12 },
      handle.db,
      t0,
    );
    const med1 = createMedication(
      {
        petId: pet1.id,
        name: 'Pimobendan',
        dosage: '1.25mg',
        scheduleTimes: ['08:00', '20:00'],
      },
      handle.db,
      t0,
    );
    const med2 = createMedication(
      {
        petId: pet2.id,
        name: 'Atenolol',
        dosage: '6.25mg',
        scheduleTimes: ['09:00'],
      },
      handle.db,
      t0,
    );

    const scheduledMap = new Map<string, ScheduledNotificationLike>();
    const adapter: NotificationsAdapter = {
      isAndroidExpoGo: () => false,
      isAndroid: () => true,
      getPermissionsAsync: async () => ({ status: 'granted' }),
      requestPermissionsAsync: async () => ({ status: 'granted' }),
      ensureAndroidChannel: async () => undefined,
      getAllScheduledAsync: async () => [...scheduledMap.values()],
      scheduleDailyAsync: async ({ identifier, data }) => {
        scheduledMap.set(identifier, { identifier, content: { data } });
        return identifier;
      },
      cancelScheduledAsync: async (identifier) => {
        scheduledMap.delete(identifier);
      },
    };

    await reconcileNotifications(
      listAllActiveMedicationsForLivingPets(handle.db),
      {
        channelName: 'Medication',
        formatTitle: (n) => `${n} Reminder`,
        formatBody: (m, d) => `${m} ${d}`,
      },
      adapter,
    );

    expect(scheduledMap.size).toBe(3);
    expect(countLivingPets(handle.db)).toBe(2);

    const res = await activateMemorialMode(pet1.id, {
      dbInstance: handle.db,
      notificationsAdapter: adapter,
      nowMs: tMemorial,
    });

    expect(res.pet.isMemorial).toBe(true);
    expect(res.pet.memorialAt).toBe(new Date(tMemorial).toISOString());
    expect(res.stoppedMedicationCount).toBe(1);
    expect(res.cancelledNotifications).toBe(2);

    // Zero notifications remain for pet1; pet2's reminder is untouched
    const remainingForPet1 = [...scheduledMap.values()].filter(
      (n) => n.content?.data?.petId === pet1.id,
    );
    expect(remainingForPet1).toHaveLength(0);
    expect([...scheduledMap.keys()]).toEqual([
      notificationIdForSlot(med2.id, '09:00'),
    ]);

    // Active meds deactivated and change_history has stop event
    expect(listActiveMedications(pet1.id, handle.db)).toHaveLength(0);
    const stoppedMed1 = getMedicationById(med1.id, handle.db);
    expect(stoppedMed1?.isActive).toBe(false);
    expect(stoppedMed1?.changeHistory.at(-1)).toEqual({
      at: new Date(tMemorial).toISOString(),
      type: 'stop',
      label: 'Pimobendan 1.25mg',
    });
    const livingMeds = listAllActiveMedicationsForLivingPets(handle.db);
    expect(livingMeds.map((i) => i.medication.id)).toEqual([med2.id]);

    // Living pet count decremented so free tier can register a new pet
    expect(countLivingPets(handle.db)).toBe(1);
    expect(getPetById(pet1.id, handle.db)?.isMemorial).toBe(true);

    // Records preserved read-only, writes blocked
    expect(listSrrRecordsByPet(pet1.id, handle.db)).toHaveLength(1);
    expect(() =>
      createSrrRecord(
        { petId: pet1.id, bpm: 22, durationSec: 30, tapCount: 11 },
        handle.db,
      ),
    ).toThrow(/Memorial Mode/);
    expect(() =>
      logMedicationDose({ medicationId: med1.id, petId: pet1.id }, handle.db),
    ).toThrow(/Memorial Mode/);
  });
});
