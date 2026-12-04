import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { activePetsQuery } from '@/db/repositories/petsRepo';
import type { PetRow } from '@/db/schema';

export function useActivePets(): {
  pets: PetRow[];
  isLoaded: boolean;
  error: Error | undefined;
} {
  const { data, error, updatedAt } = useLiveQuery(activePetsQuery());

  return {
    pets: data,
    isLoaded: updatedAt !== undefined,
    error,
  };
}
