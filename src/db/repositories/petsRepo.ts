import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, type AppDb } from '@/db/client';
import { medications, pets, type PetRow, type Species } from '@/db/schema';
import { nowIso } from '@/lib/time';
import {
  createAuditFields,
  softDeleteAuditFields,
  updateAuditFields,
} from './audit';

export interface CreatePetInput {
  name: string;
  species: Species;
  alertThresholdBpm?: number;
  groupId?: string | null;
}

export interface UpdatePetInput {
  name?: string;
  species?: Species;
  alertThresholdBpm?: number;
  groupId?: string | null;
  isMemorial?: boolean;
  memorialAt?: string | null;
}

export function activePetsQuery(dbInstance: AppDb = db) {
  return dbInstance
    .select()
    .from(pets)
    .where(isNull(pets.deletedAt))
    .orderBy(asc(pets.createdAt));
}

export function listActivePets(dbInstance: AppDb = db): PetRow[] {
  return activePetsQuery(dbInstance).all();
}

export function countLivingPets(dbInstance: AppDb = db): number {
  return dbInstance
    .select()
    .from(pets)
    .where(and(isNull(pets.deletedAt), eq(pets.isMemorial, false)))
    .all().length;
}

export function getPetById(
  id: string,
  dbInstance: AppDb = db,
): PetRow | undefined {
  return dbInstance
    .select()
    .from(pets)
    .where(and(eq(pets.id, id), isNull(pets.deletedAt)))
    .get();
}

export function createPet(
  input: CreatePetInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): PetRow {
  const trimmedName = input.name.trim();
  const audit = createAuditFields(nowMs);
  const row: typeof pets.$inferInsert = {
    ...audit,
    groupId: input.groupId ?? null,
    name: trimmedName,
    species: input.species,
    alertThresholdBpm: input.alertThresholdBpm ?? 30,
    isMemorial: false,
    memorialAt: null,
  };
  dbInstance.insert(pets).values(row).run();
  const created = getPetById(audit.id, dbInstance);
  if (!created) {
    throw new Error('Failed to load created pet');
  }
  return created;
}

export function updatePet(
  id: string,
  input: UpdatePetInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): PetRow | undefined {
  const existing = getPetById(id, dbInstance);
  if (!existing) {
    return undefined;
  }
  const updates: Partial<typeof pets.$inferInsert> = {
    ...updateAuditFields(nowMs),
  };
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.species !== undefined) updates.species = input.species;
  if (input.alertThresholdBpm !== undefined) {
    updates.alertThresholdBpm = input.alertThresholdBpm;
  }
  if (input.groupId !== undefined) updates.groupId = input.groupId;
  if (input.isMemorial !== undefined) updates.isMemorial = input.isMemorial;
  if (input.memorialAt !== undefined) updates.memorialAt = input.memorialAt;

  dbInstance
    .update(pets)
    .set(updates)
    .where(and(eq(pets.id, id), isNull(pets.deletedAt)))
    .run();

  return getPetById(id, dbInstance);
}

export function softDeletePet(
  id: string,
  dbInstance: AppDb = db,
  nowMs?: number,
): void {
  dbInstance
    .update(pets)
    .set(softDeleteAuditFields(nowMs))
    .where(and(eq(pets.id, id), isNull(pets.deletedAt)))
    .run();
}

export function transitionPetToMemorialTransaction(
  petId: string,
  dbInstance: AppDb = db,
  nowMs?: number,
): { pet: PetRow; stoppedMedicationCount: number } {
  const ts = nowIso(nowMs);
  const audit = updateAuditFields(nowMs);

  return dbInstance.transaction((tx) => {
    const existingPet = tx
      .select()
      .from(pets)
      .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
      .get();

    if (!existingPet) {
      throw new Error('Pet not found');
    }

    tx.update(pets)
      .set({
        ...audit,
        isMemorial: true,
        memorialAt: existingPet.memorialAt ?? ts,
      })
      .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
      .run();

    const activeMeds = tx
      .select()
      .from(medications)
      .where(
        and(
          eq(medications.petId, petId),
          eq(medications.isActive, true),
          isNull(medications.deletedAt),
        ),
      )
      .all();

    for (const med of activeMeds) {
      const label = med.dosage?.trim()
        ? `${med.name.trim()} ${med.dosage.trim()}`
        : med.name.trim();
      tx.update(medications)
        .set({
          ...audit,
          isActive: false,
          changeHistory: [
            ...med.changeHistory,
            {
              at: ts,
              type: 'stop' as const,
              label,
            },
          ],
        })
        .where(and(eq(medications.id, med.id), isNull(medications.deletedAt)))
        .run();
    }

    const updatedPet = tx
      .select()
      .from(pets)
      .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
      .get();

    if (!updatedPet) {
      throw new Error('Failed to reload pet after memorial transition');
    }

    return {
      pet: updatedPet,
      stoppedMedicationCount: activeMeds.length,
    };
  });
}
