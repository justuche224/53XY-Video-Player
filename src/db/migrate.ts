export interface MigrationDb {
  execAsync(source: string): Promise<unknown>;
  getFirstAsync<T>(source: string): Promise<T | null>;
}

export interface Migration {
  version: number;
  up: string;
}

export async function runMigrations(
  db: MigrationDb,
  migrations: Migration[],
): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  const pending = migrations
    .filter((m) => m.version > current)
    .sort((a, b) => a.version - b.version);
  for (const m of pending) {
    // SAVEPOINT works both standalone and when the caller already opened an
    // outer transaction (e.g. `db.withTransactionAsync` in `_layout.tsx`).
    const sp = `mig_${m.version}`;
    await db.execAsync(`SAVEPOINT ${sp}`);
    try {
      await db.execAsync(m.up);
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
      await db.execAsync(`RELEASE SAVEPOINT ${sp}`);
    } catch (err) {
      try {
        await db.execAsync(`ROLLBACK TO SAVEPOINT ${sp}`);
        await db.execAsync(`RELEASE SAVEPOINT ${sp}`);
      } catch {
        // Ignore rollback failure so the original migration error surfaces.
      }
      throw err;
    }
  }
  return pending.length ? pending[pending.length - 1].version : current;
}
