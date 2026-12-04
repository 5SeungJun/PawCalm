import { useMemo } from 'react';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { db } from '@/db/client';
import { srrRecords } from '@/db/schema';
import { compute7DaySummary, type Srr7DaySummary } from '@/db/repositories/srrRepo';

export function usePet7DaySummary(
  petId: string | null,
  thresholdBpm: number,
): Srr7DaySummary {
  const { data } = useLiveQuery(
    db
      .select()
      .from(srrRecords)
      .where(and(eq(srrRecords.petId, petId ?? ''), isNull(srrRecords.deletedAt)))
      .orderBy(desc(srrRecords.measuredAt)),
    [petId],
  );

  return useMemo(() => {
    if (!petId) {
      return compute7DaySummary([], thresholdBpm);
    }
    return compute7DaySummary(data, thresholdBpm);
  }, [data, petId, thresholdBpm]);
}
