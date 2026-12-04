import { and, desc, eq, gte, isNull } from 'drizzle-orm';
import { db, type AppDb } from '@/db/client';
import {
  srrRecords,
  type ContextTag,
  type DurationSec,
  type SrrRecordRow,
  type SrrSource,
} from '@/db/schema';
import { daysAgoIso, nowIso } from '@/lib/time';
import {
  createAuditFields,
  softDeleteAuditFields,
  updateAuditFields,
} from './audit';
import { getPetById } from './petsRepo';

export interface CreateSrrRecordInput {
  id?: string;
  petId: string;
  bpm: number;
  durationSec?: DurationSec | null;
  tapCount?: number | null;
  source?: SrrSource;
  contextTags?: ContextTag[];
  memo?: string | null;
  measuredByName?: string | null;
  measuredAt?: string;
}

export interface UpdateSrrRecordInput {
  bpm?: number;
  durationSec?: DurationSec | null;
  tapCount?: number | null;
  source?: SrrSource;
  contextTags?: ContextTag[];
  memo?: string | null;
  measuredAt?: string;
}

export interface SrrSparklinePoint {
  id: string;
  bpm: number;
  measuredAt: string;
  isAboveThreshold: boolean;
}

export interface Srr7DaySummary {
  count: number;
  avgBpm: number | null;
  minBpm: number | null;
  maxBpm: number | null;
  aboveThresholdCount: number;
  latestBpm: number | null;
  latestMeasuredAt: string | null;
  recentPoints: SrrSparklinePoint[];
}

export function compute7DaySummary(
  rows: SrrRecordRow[],
  thresholdBpm: number,
  nowMs: number = Date.now(),
): Srr7DaySummary {
  const cutoffIso = daysAgoIso(7, nowMs);
  const windowRows = rows
    .filter((r) => r.deletedAt === null && r.measuredAt >= cutoffIso)
    .sort((a, b) => (a.measuredAt < b.measuredAt ? -1 : a.measuredAt > b.measuredAt ? 1 : 0));

  if (windowRows.length === 0) {
    return {
      count: 0,
      avgBpm: null,
      minBpm: null,
      maxBpm: null,
      aboveThresholdCount: 0,
      latestBpm: null,
      latestMeasuredAt: null,
      recentPoints: [],
    };
  }

  let sum = 0;
  let minBpm = Infinity;
  let maxBpm = -Infinity;
  let aboveThresholdCount = 0;

  for (const row of windowRows) {
    sum += row.bpm;
    if (row.bpm < minBpm) minBpm = row.bpm;
    if (row.bpm > maxBpm) maxBpm = row.bpm;
    if (row.bpm > thresholdBpm) aboveThresholdCount += 1;
  }

  const latest = windowRows[windowRows.length - 1];
  const recentPoints: SrrSparklinePoint[] = windowRows.slice(-14).map((r) => ({
    id: r.id,
    bpm: r.bpm,
    measuredAt: r.measuredAt,
    isAboveThreshold: r.bpm > thresholdBpm,
  }));

  return {
    count: windowRows.length,
    avgBpm: Math.round(sum / windowRows.length),
    minBpm,
    maxBpm,
    aboveThresholdCount,
    latestBpm: latest?.bpm ?? null,
    latestMeasuredAt: latest?.measuredAt ?? null,
    recentPoints,
  };
}

export function allSrrRecordsByPetQuery(
  petId: string,
  dbInstance: AppDb = db,
) {
  return dbInstance
    .select()
    .from(srrRecords)
    .where(and(eq(srrRecords.petId, petId), isNull(srrRecords.deletedAt)))
    .orderBy(desc(srrRecords.measuredAt));
}

export function listSrrRecordsByPet(
  petId: string,
  dbInstance: AppDb = db,
): SrrRecordRow[] {
  return allSrrRecordsByPetQuery(petId, dbInstance).all();
}

export function getSrrRecordAnyStateById(
  id: string,
  dbInstance: AppDb = db,
): SrrRecordRow | undefined {
  return dbInstance
    .select()
    .from(srrRecords)
    .where(eq(srrRecords.id, id))
    .get();
}

export function srrRecordIdExists(
  id: string,
  dbInstance: AppDb = db,
): boolean {
  return getSrrRecordAnyStateById(id, dbInstance) !== undefined;
}

export function getSrrRecordById(
  id: string,
  dbInstance: AppDb = db,
): SrrRecordRow | undefined {
  return dbInstance
    .select()
    .from(srrRecords)
    .where(and(eq(srrRecords.id, id), isNull(srrRecords.deletedAt)))
    .get();
}

export function createSrrRecord(
  input: CreateSrrRecordInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): SrrRecordRow {
  const pet = getPetById(input.petId, dbInstance);
  if (!pet) {
    throw new Error('Cannot create SRR record: pet not found');
  }
  if (pet.isMemorial) {
    throw new Error('Cannot create SRR record for a pet in Memorial Mode');
  }

  const audit = createAuditFields(nowMs);
  const recordId = input.id?.trim() ? input.id.trim() : audit.id;
  const trimmedMemo = input.memo?.trim();
  const trimmedBy = input.measuredByName?.trim();

  const row: typeof srrRecords.$inferInsert = {
    ...audit,
    id: recordId,
    petId: input.petId,
    bpm: input.bpm,
    durationSec: input.durationSec ?? null,
    tapCount: input.tapCount ?? null,
    source: input.source ?? 'tap',
    contextTags: input.contextTags ?? [],
    memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo.slice(0, 100) : null,
    measuredByName: trimmedBy && trimmedBy.length > 0 ? trimmedBy : null,
    measuredAt: input.measuredAt ?? nowIso(nowMs),
  };

  dbInstance.insert(srrRecords).values(row).run();
  const created = getSrrRecordById(recordId, dbInstance);
  if (!created) {
    throw new Error('Failed to load created SRR record');
  }
  return created;
}

export function restoreSrrRecord(
  id: string,
  input: CreateSrrRecordInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): SrrRecordRow {
  const pet = getPetById(input.petId, dbInstance);
  if (!pet) {
    throw new Error('Cannot restore SRR record: pet not found');
  }
  if (pet.isMemorial) {
    throw new Error('Cannot restore SRR record for a pet in Memorial Mode');
  }

  const trimmedMemo = input.memo?.trim();
  const trimmedBy = input.measuredByName?.trim();

  dbInstance
    .update(srrRecords)
    .set({
      ...updateAuditFields(nowMs),
      deletedAt: null,
      bpm: input.bpm,
      durationSec: input.durationSec ?? null,
      tapCount: input.tapCount ?? null,
      source: input.source ?? 'csv',
      contextTags: input.contextTags ?? [],
      memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo.slice(0, 100) : null,
      measuredByName: trimmedBy && trimmedBy.length > 0 ? trimmedBy : null,
      measuredAt: input.measuredAt ?? nowIso(nowMs),
    })
    .where(eq(srrRecords.id, id))
    .run();

  const restored = getSrrRecordById(id, dbInstance);
  if (!restored) {
    throw new Error('Failed to load restored SRR record');
  }
  return restored;
}

export function updateSrrRecord(
  id: string,
  input: UpdateSrrRecordInput,
  dbInstance: AppDb = db,
  nowMs?: number,
): SrrRecordRow | undefined {
  const existing = getSrrRecordById(id, dbInstance);
  if (!existing) {
    return undefined;
  }
  const pet = getPetById(existing.petId, dbInstance);
  if (pet?.isMemorial) {
    throw new Error('Cannot update SRR record for a pet in Memorial Mode');
  }

  const updates: Partial<typeof srrRecords.$inferInsert> = {
    ...updateAuditFields(nowMs),
  };
  if (input.bpm !== undefined) updates.bpm = input.bpm;
  if (input.durationSec !== undefined) updates.durationSec = input.durationSec;
  if (input.tapCount !== undefined) updates.tapCount = input.tapCount;
  if (input.source !== undefined) updates.source = input.source;
  if (input.contextTags !== undefined) updates.contextTags = input.contextTags;
  if (input.memo !== undefined) {
    const trimmed = input.memo?.trim();
    updates.memo = trimmed && trimmed.length > 0 ? trimmed.slice(0, 100) : null;
  }
  if (input.measuredAt !== undefined) updates.measuredAt = input.measuredAt;

  dbInstance
    .update(srrRecords)
    .set(updates)
    .where(and(eq(srrRecords.id, id), isNull(srrRecords.deletedAt)))
    .run();

  return getSrrRecordById(id, dbInstance);
}

export function softDeleteSrrRecord(
  id: string,
  dbInstance: AppDb = db,
  nowMs?: number,
): void {
  const existing = getSrrRecordById(id, dbInstance);
  if (!existing) {
    return;
  }
  const pet = getPetById(existing.petId, dbInstance);
  if (pet?.isMemorial) {
    throw new Error('Cannot delete SRR record for a pet in Memorial Mode');
  }

  dbInstance
    .update(srrRecords)
    .set(softDeleteAuditFields(nowMs))
    .where(and(eq(srrRecords.id, id), isNull(srrRecords.deletedAt)))
    .run();
}

export function recentSrrRecordsQuery(
  petId: string,
  cutoffIso: string,
  dbInstance: AppDb = db,
) {
  return dbInstance
    .select()
    .from(srrRecords)
    .where(
      and(
        eq(srrRecords.petId, petId),
        isNull(srrRecords.deletedAt),
        gte(srrRecords.measuredAt, cutoffIso),
      ),
    )
    .orderBy(desc(srrRecords.measuredAt));
}

export function get7DaySummary(
  petId: string,
  thresholdBpm: number,
  dbInstance: AppDb = db,
  nowMs: number = Date.now(),
): Srr7DaySummary {
  const cutoffIso = daysAgoIso(7, nowMs);
  const rows = recentSrrRecordsQuery(petId, cutoffIso, dbInstance).all();

  return compute7DaySummary(rows, thresholdBpm, nowMs);
}
