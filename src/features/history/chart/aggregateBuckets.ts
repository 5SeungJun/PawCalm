import type { MedicationRow, SrrRecordRow } from '@/db/schema';

export interface TrendPoint {
  t: number;
  bpm: number;
}

export interface TrendMarker {
  t: number;
  label: string;
}

export type BucketMode = 'raw' | 'daily';

export interface PlottedPoint {
  t: number;
  bpm: number;
  isPeak?: boolean;
}

export interface AggregatedSeries {
  linePoints: TrendPoint[];
  normalPoints: PlottedPoint[];
  abovePoints: PlottedPoint[];
}

export function toLocalCalendarDateKey(epochMs: number): string {
  const d = new Date(epochMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function aggregateBuckets(
  points: TrendPoint[],
  thresholdBpm: number,
  mode: BucketMode,
): AggregatedSeries {
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.bpm))
    .sort((a, b) => a.t - b.t);

  if (sorted.length === 0) {
    return { linePoints: [], normalPoints: [], abovePoints: [] };
  }

  if (mode === 'raw') {
    const normalPoints: PlottedPoint[] = [];
    const abovePoints: PlottedPoint[] = [];
    for (const p of sorted) {
      if (p.bpm > thresholdBpm) {
        abovePoints.push({ t: p.t, bpm: p.bpm });
      } else {
        normalPoints.push({ t: p.t, bpm: p.bpm });
      }
    }
    return { linePoints: sorted, normalPoints, abovePoints };
  }

  const buckets = new Map<
    string,
    {
      sumBpm: number;
      sumT: number;
      count: number;
      maxBpm: number;
      peakT: number;
    }
  >();

  for (const p of sorted) {
    const key = toLocalCalendarDateKey(p.t);
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        sumBpm: p.bpm,
        sumT: p.t,
        count: 1,
        maxBpm: p.bpm,
        peakT: p.t,
      });
    } else {
      existing.sumBpm += p.bpm;
      existing.sumT += p.t;
      existing.count += 1;
      if (p.bpm >= existing.maxBpm) {
        existing.maxBpm = p.bpm;
        existing.peakT = p.t;
      }
    }
  }

  const linePoints: TrendPoint[] = [];
  const normalPoints: PlottedPoint[] = [];
  const abovePoints: PlottedPoint[] = [];

  for (const bucket of buckets.values()) {
    const avgT = Math.round(bucket.sumT / bucket.count);
    const avgBpm = Math.round(bucket.sumBpm / bucket.count);
    linePoints.push({ t: avgT, bpm: avgBpm });

    if (bucket.maxBpm > thresholdBpm) {
      abovePoints.push({ t: bucket.peakT, bpm: bucket.maxBpm, isPeak: true });
    } else {
      normalPoints.push({ t: avgT, bpm: avgBpm });
    }
  }

  return { linePoints, normalPoints, abovePoints };
}

export function mergeMedicationMarkers(
  meds: Pick<MedicationRow, 'changeHistory' | 'deletedAt'>[],
  records: Pick<SrrRecordRow, 'measuredAt' | 'contextTags' | 'memo' | 'deletedAt'>[],
  fallbackMedChangeLabel: string,
): TrendMarker[] {
  const raw: TrendMarker[] = [];

  for (const med of meds) {
    if (med.deletedAt !== null) continue;
    for (const entry of med.changeHistory) {
      const t = Date.parse(entry.at);
      if (Number.isFinite(t)) {
        raw.push({
          t,
          label: entry.label.trim() || fallbackMedChangeLabel,
        });
      }
    }
  }

  for (const rec of records) {
    if (rec.deletedAt !== null) continue;
    if (!rec.contextTags.includes('med_change')) continue;
    const t = Date.parse(rec.measuredAt);
    if (Number.isFinite(t)) {
      raw.push({
        t,
        label: rec.memo?.trim() || fallbackMedChangeLabel,
      });
    }
  }

  raw.sort((a, b) => a.t - b.t);

  const seen = new Set<string>();
  const deduped: TrendMarker[] = [];
  for (const marker of raw) {
    const minuteBucket = Math.floor(marker.t / 60_000);
    const key = `${minuteBucket}:${marker.label}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(marker);
    }
  }

  return deduped;
}
