import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import * as schema from './schema';

export { buildEmergencyCsvFromSqlite, shareEmergencyCsv } from './fallbackExportCsv';

export const rawDb = openDatabaseSync('pawcalm.db', {
  enableChangeListener: true,
});

rawDb.execSync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

export const db = drizzle(rawDb, { schema });

export type AppDb = typeof db;
