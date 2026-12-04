import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db, type AppDb } from '@/db/client';
import {
  medications,
  medLogs,
  type MedicationChangeEntry,
  type MedicationRow,
  type MedLogRow,
} from '@/db/schema';
import { nowIso } from '@/lib/time';
import {
  createAuditFields,
  softDeleteAuditFields,
  updateAuditFields,
} from './audit';

export interface CreateMedicationInput {
  petId: string;
  name: string;
  dosage?: string | null;
  scheduleTimes?: string[];
}

export interface UpdateMedicationInput {
  name?: string;
  dosage?: string | null;
  scheduleTimes?: string[];
  isActive?: boolean;
}

export interface LogMedicationDoseInput {
  medicationId: string;
  petId: string;
  scheduledSlot?: string | null;
  takenAt?: string;
  checkedByName?: string | null;
}

function buildMedicationLabel(name: string, dosage?: string | null): string {
  const trimmedDosage = dosage?.trim();
  return trimmedDosage && trimmedDosage.length > 0
    ? `${name.trim()} ${trimmedDosage}`
    : name.trim();
}

function normalizeScheduleTimes(times?: string[]): string[] {
  if (!times) return [];
  return [...new Set(times.map((t) => t.trim()).filter((t) => t.length > 0))].sort();
}

export function allMedicationsByPetQuery(
  petId: string,
  dbInstance: AppDb = db,
) {
  return dbInstance
    .select()
    .from(medications)
    .where(and(eq(medications.petId, petId), isNull(medications.deletedAt)))
    .orderBy(asc(medications.createdAt));
}

export function listActiveMedications(
  petId: string,
  dbInstance: AppDb = db,
): MedicationRow[] {
  return dbInstance
    .select()
    .from(medications)
    .where(
      and(
        eq(medications.petId, petId),
        eq(medications.isActive, true),
        isNull(medications.deletedAt),
      ),
    )
    .orderBy(asc(medications.createdAt))
    .all();
}

export function getMedicationById(
  id: string,
  dbInstance: AppDb = db,
): MedicationRow | undefined {
  return dbInstance
    .select()
    .from(medications)
    .where(and(eq(medications.id, id), isNull(medications.deletedAt)))
    .get();
}

export function createMedication(
  input: CreateMedicationInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): MedicationRow {
  const audit = createAuditFields(nowMs);
  const name = input.name.trim();
  const dosage = input.dosage?.trim() || null;
  const normalizedTimes = normalizeScheduleTimes(input.scheduleTimes);
  const startEntry: MedicationChangeEntry = {
    at: audit.createdAt,
    type: 'start',
    label: buildMedicationLabel(name, dosage),
  };

  dbInstance
    .insert(medications)
    .values({
      ...audit,
      petId: input.petId,
      name,
      dosage,
      scheduleTimes: normalizedTimes,
      changeHistory: [startEntry],
      isActive: true,
    })
    .run();

  const created = getMedicationById(audit.id, dbInstance);
  if (!created) {
    throw new Error('Failed to load created medication');
  }
  return created;
}

export function updateMedication(
  id: string,
  input: UpdateMedicationInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): MedicationRow | undefined {
  const existing = getMedicationById(id, dbInstance);
  if (!existing) {
    return undefined;
  }

  const ts = nowIso(nowMs);
  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  const nextDosage =
    input.dosage !== undefined ? input.dosage?.trim() || null : existing.dosage;
  const nextTimes =
    input.scheduleTimes !== undefined
      ? normalizeScheduleTimes(input.scheduleTimes)
      : normalizeScheduleTimes(existing.scheduleTimes);
  const prevTimes = normalizeScheduleTimes(existing.scheduleTimes);
  const nextHistory = [...existing.changeHistory];

  const dosageChanged =
    input.dosage !== undefined && nextDosage !== existing.dosage;
  const timesChanged =
    input.scheduleTimes !== undefined &&
    JSON.stringify(nextTimes) !== JSON.stringify(prevTimes);

  if (dosageChanged || timesChanged) {
    const prevLabel = buildMedicationLabel(existing.name, existing.dosage);
    const currLabel = buildMedicationLabel(nextName, nextDosage);
    nextHistory.push({
      at: ts,
      type: 'dose_change',
      label: prevLabel !== currLabel ? `${prevLabel} → ${currLabel}` : currLabel,
    });
  }

  if (input.isActive === false && existing.isActive) {
    nextHistory.push({
      at: ts,
      type: 'stop',
      label: buildMedicationLabel(nextName, nextDosage),
    });
  }

  dbInstance
    .update(medications)
    .set({
      ...updateAuditFields(nowMs),
      name: nextName,
      dosage: nextDosage,
      scheduleTimes: nextTimes,
      isActive: input.isActive ?? existing.isActive,
      changeHistory: nextHistory,
    })
    .where(and(eq(medications.id, id), isNull(medications.deletedAt)))
    .run();

  return getMedicationById(id, dbInstance);
}

export function softDeleteMedication(
  id: string,
  dbInstance: AppDb = db,
  nowMs?: number,
): void {
  const existing = getMedicationById(id, dbInstance);
  if (!existing) {
    return;
  }
  const delAudit = softDeleteAuditFields(nowMs);
  const nextHistory = existing.isActive
    ? [
        ...existing.changeHistory,
        {
          at: delAudit.deletedAt,
          type: 'stop' as const,
          label: buildMedicationLabel(existing.name, existing.dosage),
        },
      ]
    : existing.changeHistory;

  dbInstance
    .update(medications)
    .set({
      ...delAudit,
      isActive: false,
      changeHistory: nextHistory,
    })
    .where(and(eq(medications.id, id), isNull(medications.deletedAt)))
    .run();
}

export function logMedicationDose(
  input: LogMedicationDoseInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): MedLogRow {
  const audit = createAuditFields(nowMs);
  const trimmedBy = input.checkedByName?.trim() || null;

  dbInstance
    .insert(medLogs)
    .values({
      ...audit,
      medicationId: input.medicationId,
      petId: input.petId,
      scheduledSlot: input.scheduledSlot ?? null,
      takenAt: input.takenAt ?? audit.createdAt,
      checkedByName: trimmedBy,
    })
    .run();

  const created = dbInstance
    .select()
    .from(medLogs)
    .where(and(eq(medLogs.id, audit.id), isNull(medLogs.deletedAt)))
    .get();
  if (!created) {
    throw new Error('Failed to load created medication log');
  }
  return created;
}

export function listMedLogsByPet(
  petId: string,
  dbInstance: AppDb = db,
): MedLogRow[] {
  return dbInstance
    .select()
    .from(medLogs)
    .where(and(eq(medLogs.petId, petId), isNull(medLogs.deletedAt)))
    .orderBy(desc(medLogs.takenAt))
    .all();
}
