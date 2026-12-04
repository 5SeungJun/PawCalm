import type { MedicationRow, MedLogRow } from '@/db/schema';
import { toLocalCalendarDateKey } from '@/features/history/chart/aggregateBuckets';

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface TodayMedSlot {
  key: string;
  medicationId: string;
  petId: string;
  medicationName: string;
  dosage: string | null;
  time: string;
  scheduledSlot: string;
  checkedLog: MedLogRow | null;
}

export function isValidTimeHHMM(value: string): boolean {
  return TIME_HHMM_RE.test(value.trim());
}

export function buildScheduledSlotKey(dateKey: string, hhmm: string): string {
  return `${dateKey}T${hhmm}`;
}

export function buildTodayMedSlots(
  medications: MedicationRow[],
  logs: MedLogRow[],
  nowMs: number = Date.now(),
): TodayMedSlot[] {
  const todayKey = toLocalCalendarDateKey(nowMs);
  const logByKey = new Map<string, MedLogRow>();

  for (const log of logs) {
    if (log.deletedAt || !log.scheduledSlot) continue;
    if (!log.scheduledSlot.startsWith(`${todayKey}T`)) continue;
    const composite = `${log.medicationId}::${log.scheduledSlot}`;
    if (!logByKey.has(composite)) {
      logByKey.set(composite, log);
    }
  }

  const slots: TodayMedSlot[] = [];
  for (const med of medications) {
    if (!med.isActive || med.deletedAt) continue;
    for (const rawTime of med.scheduleTimes) {
      const time = rawTime.trim();
      if (!isValidTimeHHMM(time)) continue;
      const scheduledSlot = buildScheduledSlotKey(todayKey, time);
      const composite = `${med.id}::${scheduledSlot}`;
      slots.push({
        key: composite,
        medicationId: med.id,
        petId: med.petId,
        medicationName: med.name,
        dosage: med.dosage,
        time,
        scheduledSlot,
        checkedLog: logByKey.get(composite) ?? null,
      });
    }
  }

  slots.sort((a, b) => {
    const timeCmp = a.time.localeCompare(b.time);
    if (timeCmp !== 0) return timeCmp;
    return a.medicationName.localeCompare(b.medicationName);
  });

  return slots;
}
