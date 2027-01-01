import type { SQLiteDatabase } from 'expo-sqlite';

import { runMigrations } from '../migrate';
import { MIGRATIONS } from '../schema';

type Value = string | number | null;

interface Statement {
  run(...params: Value[]): unknown;
  all(...params: Value[]): unknown[];
  get(...params: Value[]): unknown;
}

interface SqliteModule {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): Statement };
}

export type TestDb = SQLiteDatabase & {
  /** Every statement that went through runAsync. */
  writes: string[];
};

/**
 * In-memory SQLite with every migration applied, behind the expo-sqlite calls
 * the repos use. History bugs live in the SQL, so a mock would prove nothing.
 */
export async function openTestDb(): Promise<TestDb> {
  const { DatabaseSync } = (
    process as unknown as { getBuiltinModule(id: string): SqliteModule }
  ).getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  const writes: string[] = [];

  const db = {
    writes,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, params: Value[] = []) {
      writes.push(sql);
      return raw.prepare(sql).run(...params);
    },
    async getAllAsync(sql: string, params: Value[] = []) {
      return raw.prepare(sql).all(...params);
    },
    async getFirstAsync(sql: string, params: Value[] = []) {
      return raw.prepare(sql).get(...params) ?? null;
    },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as TestDb;

  await runMigrations(db, MIGRATIONS);
  return db;
}
