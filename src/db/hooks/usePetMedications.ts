import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import {
  allMedicationsByPetQuery,
  medLogsByPetQuery,
} from '@/db/repositories/medsRepo';
import type { MedicationRow, MedLogRow } from '@/db/schema';

export function usePetMedications(petId: string | null): {
  medications: MedicationRow[];
  medLogs: MedLogRow[];
} {
  const { data: medications } = useLiveQuery(
    allMedicationsByPetQuery(petId ?? ''),
    [petId],
  );
  const { data: medLogs } = useLiveQuery(
    medLogsByPetQuery(petId ?? ''),
    [petId],
  );

  return {
    medications: petId ? medications : [],
    medLogs: petId ? medLogs : [],
  };
}
