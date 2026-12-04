import type { MedicationRow, MedLogRow } from '@/db/schema';
import { toLocalCalendarDateKey } from '@/features/history/chart/aggregateBuckets';
import { buildTodayMedSlots, isValidTimeHHMM } from '../medSlots';

describe('medSlots', () => {
  const nowMs = new Date(2026, 3, 20, 10, 0, 0).getTime();
  const todayKey = toLocalCalendarDateKey(nowMs);

  const medA: MedicationRow = {
    id: 'med-a',
    petId: 'pet-1',
    name: 'Pimobendan',
    dosage: '1.25mg',
    scheduleTimes: ['20:00', '08:00'],
    changeHistory: [],
    isActive: true,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
    deletedAt: null,
    isSynced: false,
  };

  const medStopped: MedicationRow = {
    ...medA,
    id: 'med-b',
    name: 'Furosemide',
    scheduleTimes: ['09:00'],
    isActive: false,
  };

  it('validates HH:mm time strings strictly', () => {
    expect(isValidTimeHHMM('00:00')).toBe(true);
    expect(isValidTimeHHMM('08:30')).toBe(true);
    expect(isValidTimeHHMM('23:59')).toBe(true);
    expect(isValidTimeHHMM('24:00')).toBe(false);
    expect(isValidTimeHHMM('8:00')).toBe(false);
    expect(isValidTimeHHMM('12:60')).toBe(false);
  });

  it('builds sorted slots for active medications only and links matching today med_logs', () => {
    const checkedLog: MedLogRow = {
      id: 'log-1',
      medicationId: 'med-a',
      petId: 'pet-1',
      scheduledSlot: `${todayKey}T08:00`,
      takenAt: '2026-04-20T08:05:00.000Z',
      checkedByName: '엄마',
      createdAt: '2026-04-20T08:05:00.000Z',
      updatedAt: '2026-04-20T08:05:00.000Z',
      deletedAt: null,
      isSynced: false,
    };

    const yesterdayLog: MedLogRow = {
      ...checkedLog,
      id: 'log-old',
      scheduledSlot: '2026-04-19T20:00',
    };

    const slots = buildTodayMedSlots(
      [medA, medStopped],
      [checkedLog, yesterdayLog],
      nowMs,
    );

    expect(slots).toHaveLength(2);
    expect(slots[0]?.time).toBe('08:00');
    expect(slots[0]?.checkedLog?.id).toBe('log-1');
    expect(slots[1]?.time).toBe('20:00');
    expect(slots[1]?.checkedLog).toBeNull();
  });
});
