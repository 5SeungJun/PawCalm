import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import {
  compute7DaySummary,
  recentSrrRecordsQuery,
  type Srr7DaySummary,
} from '@/db/repositories/srrRepo';
import { daysAgoIso } from '@/lib/time';

export function usePet7DaySummary(
  petId: string | null,
  thresholdBpm: number,
): Srr7DaySummary {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  const cutoffIso = daysAgoIso(7, nowMs);

  const { data } = useLiveQuery(
    recentSrrRecordsQuery(petId ?? '', cutoffIso),
    [petId, cutoffIso],
  );

  return useMemo(() => {
    if (!petId) {
      return compute7DaySummary([], thresholdBpm, nowMs);
    }
    return compute7DaySummary(data, thresholdBpm, nowMs);
  }, [data, petId, thresholdBpm, nowMs]);
}
