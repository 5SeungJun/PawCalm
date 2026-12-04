import { db, type AppDb } from '@/db/client';
import { transitionPetToMemorialTransaction } from '@/db/repositories/petsRepo';
import type { PetRow } from '@/db/schema';
import {
  cancelNotificationsForPet,
  type NotificationsAdapter,
} from '@/features/care/notifications';

export interface ActivateMemorialResult {
  pet: PetRow;
  stoppedMedicationCount: number;
  cancelledNotifications: number;
}

/**
 * Transitions a pet into Memorial Mode (read-only archive):
 * 1. Atomically marks `pets.is_memorial = true` + `memorial_at` and deactivates
 *    all active medications (recording `stop` in each `change_history`) inside
 *    a single SQLite transaction.
 * 2. Immediately cancels all scheduled local notifications for this pet (AC-C1).
 */
export async function activateMemorialMode(
  petId: string,
  options?: {
    dbInstance?: AppDb;
    notificationsAdapter?: Partial<NotificationsAdapter>;
    nowMs?: number;
  },
): Promise<ActivateMemorialResult> {
  const dbInstance = options?.dbInstance ?? db;
  const { pet, stoppedMedicationCount } = transitionPetToMemorialTransaction(
    petId,
    dbInstance,
    options?.nowMs,
  );

  const cancelledNotifications = await cancelNotificationsForPet(
    petId,
    options?.notificationsAdapter,
  );

  return {
    pet,
    stoppedMedicationCount,
    cancelledNotifications,
  };
}
