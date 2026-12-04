import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { allMedicationsByPetQuery } from '@/db/repositories/medsRepo';
import { allSrrRecordsByPetQuery } from '@/db/repositories/srrRepo';
import type { MedicationRow, SrrRecordRow } from '@/db/schema';

export function usePetHistory(petId: string | null): {
  records: SrrRecordRow[];
  medications: MedicationRow[];
} {
  const { data: records } = useLiveQuery(
    allSrrRecordsByPetQuery(petId ?? ''),
    [petId],
  );
  const { data: medications } = useLiveQuery(
    allMedicationsByPetQuery(petId ?? ''),
    [petId],
  );

  return {
    records: petId ? records : [],
    medications: petId ? medications : [],
  };
}
