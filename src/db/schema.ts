import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export type Species = 'dog' | 'cat';
export type DurationSec = 15 | 30 | 60;
export type SrrSource = 'tap' | 'manual' | 'csv';
export const CONTEXT_TAGS = [
  'deep_sleep',
  'light_sleep',
  'hot_room',
  'med_change',
  'cough',
] as const;
export type ContextTag = (typeof CONTEXT_TAGS)[number];

export interface MedicationChangeEntry {
  at: string;
  type: 'start' | 'dose_change' | 'stop';
  label: string;
}

const syncColumns = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  isSynced: integer('is_synced', { mode: 'boolean' }).notNull().default(false),
};

export const pets = sqliteTable(
  'pets',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id'),
    name: text('name').notNull(),
    species: text('species', { enum: ['dog', 'cat'] }).notNull(),
    alertThresholdBpm: integer('alert_threshold_bpm').notNull().default(30),
    isMemorial: integer('is_memorial', { mode: 'boolean' }).notNull().default(false),
    memorialAt: text('memorial_at'),
    ...syncColumns,
  },
  (t) => [
    check('pets_species_chk', sql`${t.species} in ('dog', 'cat')`),
    check('pets_threshold_chk', sql`${t.alertThresholdBpm} between 10 and 80`),
  ],
);

export const srrRecords = sqliteTable(
  'srr_records',
  {
    id: text('id').primaryKey(),
    petId: text('pet_id')
      .notNull()
      .references(() => pets.id),
    bpm: integer('bpm').notNull(),
    durationSec: integer('duration_sec'),
    tapCount: integer('tap_count'),
    source: text('source', { enum: ['tap', 'manual', 'csv'] })
      .notNull()
      .default('tap'),
    contextTags: text('context_tags', { mode: 'json' })
      .$type<ContextTag[]>()
      .notNull()
      .default(sql`'[]'`),
    memo: text('memo'),
    measuredByName: text('measured_by_name'),
    measuredAt: text('measured_at').notNull(),
    ...syncColumns,
  },
  (t) => [
    index('idx_srr_pet_measured').on(t.petId, t.measuredAt),
    check(
      'srr_duration_chk',
      sql`${t.durationSec} is null or ${t.durationSec} in (15, 30, 60)`,
    ),
    check('srr_bpm_chk', sql`${t.bpm} between 1 and 200`),
  ],
);

export const medications = sqliteTable(
  'medications',
  {
    id: text('id').primaryKey(),
    petId: text('pet_id')
      .notNull()
      .references(() => pets.id),
    name: text('name').notNull(),
    dosage: text('dosage'),
    scheduleTimes: text('schedule_times', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    changeHistory: text('change_history', { mode: 'json' })
      .$type<MedicationChangeEntry[]>()
      .notNull()
      .default(sql`'[]'`),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    ...syncColumns,
  },
  (t) => [index('idx_meds_pet').on(t.petId)],
);

export const medLogs = sqliteTable(
  'med_logs',
  {
    id: text('id').primaryKey(),
    medicationId: text('medication_id')
      .notNull()
      .references(() => medications.id),
    petId: text('pet_id')
      .notNull()
      .references(() => pets.id),
    scheduledSlot: text('scheduled_slot'),
    takenAt: text('taken_at').notNull(),
    checkedByName: text('checked_by_name'),
    ...syncColumns,
  },
  (t) => [index('idx_medlogs_slot').on(t.medicationId, t.scheduledSlot)],
);

export type PetRow = typeof pets.$inferSelect;
export type SrrRecordRow = typeof srrRecords.$inferSelect;
export type MedicationRow = typeof medications.$inferSelect;
export type MedLogRow = typeof medLogs.$inferSelect;
