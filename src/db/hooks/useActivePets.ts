import { asc, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { db } from '@/db/client';
import { pets, type PetRow } from '@/db/schema';

export function useActivePets(): {
  pets: PetRow[];
  error: Error | undefined;
} {
  const { data, error } = useLiveQuery(
    db
      .select()
      .from(pets)
      .where(isNull(pets.deletedAt))
      .orderBy(asc(pets.createdAt)),
  );

  return {
    pets: data,
    error,
  };
}
