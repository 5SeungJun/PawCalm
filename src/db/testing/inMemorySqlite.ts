import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import type { AppDb } from '@/db/client';
import * as schema from '@/db/schema';

function normalizeParam(value: unknown): SQLInputValue {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (value === undefined) {
    return null;
  }
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return JSON.stringify(value);
}

function normalizeParams(params: unknown): SQLInputValue[] {
  if (!Array.isArray(params)) {
    return [];
  }
  return params.map(normalizeParam);
}

export interface TestDbHandle {
  sqlite: DatabaseSync;
  raw: {
    execSync: (source: string) => void;
    getAllSync: <T = Record<string, unknown>>(source: string) => T[];
    prepareSync: (source: string) => unknown;
  };
  db: AppDb;
  close: () => void;
}

export function createTestDb(options?: { applyMigrations?: boolean }): TestDbHandle {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const applyMigrations = options?.applyMigrations ?? true;
  if (applyMigrations) {
    const migrationsDir = path.resolve(__dirname, '../migrations');
    const sqlFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of sqlFiles) {
      const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const statements = content
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const stmt of statements) {
        sqlite.exec(stmt);
      }
    }
  }

  const raw = {
    execSync(source: string) {
      sqlite.exec(source);
    },
    getAllSync<T = Record<string, unknown>>(source: string): T[] {
      const stmt = sqlite.prepare(source);
      stmt.setReturnArrays(false);
      return stmt.all() as T[];
    },
    prepareSync(source: string) {
      const stmt = sqlite.prepare(source);
      return {
        executeSync(params: unknown[] = []) {
          const bound = normalizeParams(params);
          const hasColumns = stmt.columns().length > 0;
          if (hasColumns) {
            stmt.setReturnArrays(false);
            return {
              changes: 0,
              lastInsertRowId: 0,
              getAllSync: () => stmt.all(...bound),
              getFirstSync: () => stmt.get(...bound) ?? null,
            };
          }
          const info = stmt.run(...bound);
          return {
            changes: Number(info.changes),
            lastInsertRowId: Number(info.lastInsertRowid),
            getAllSync: () => [],
            getFirstSync: () => null,
          };
        },
        executeForRawResultSync(params: unknown[] = []) {
          const bound = normalizeParams(params);
          stmt.setReturnArrays(true);
          return {
            getAllSync: () => stmt.all(...bound),
          };
        },
      };
    },
  };

  const db = drizzle(raw as unknown as Parameters<typeof drizzle>[0], {
    schema,
  }) as unknown as AppDb;

  return {
    sqlite,
    raw,
    db,
    close: () => sqlite.close(),
  };
}
