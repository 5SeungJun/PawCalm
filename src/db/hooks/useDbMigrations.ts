import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';

export function useDbMigrations(): {
  success: boolean;
  error?: Error;
} {
  return useMigrations(db, migrations);
}
