import type { DurationSec } from '@/db/schema';

export type { DurationSec };

export const DURATION_OPTIONS: readonly DurationSec[] = [15, 30, 60] as const;

export function multiplierOf(duration: DurationSec): number {
  return 60 / duration;
}

export function calcBpm(taps: number, duration: DurationSec): number {
  const safeTaps = Math.max(0, taps);
  return Math.round(safeTaps * multiplierOf(duration));
}
