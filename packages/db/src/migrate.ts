// Runs pending migrations. The container runs this before starting the web app, so a new release's database
// changes apply on start (decision 0033). Usage: node --import tsx packages/db/src/migrate.ts
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb, ping, type Db } from './client.ts';

export const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

// A database that's still starting (or restarting after first-time setup) refuses connections for a moment, so the
// first connection is retried for up to a minute before giving up.
async function waitForDatabase(db: Db, timeoutMs: number): Promise<void> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    if (await ping(db)) return;
    if (Date.now() > until) throw new Error(`database not reachable after ${Math.round(timeoutMs / 1000)}s`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

export async function runMigrations(url?: string, { waitMs = 60_000 } = {}): Promise<void> {
  const { db, close } = createDb(url);
  try {
    await waitForDatabase(db, waitMs);
    await migrate(db, { migrationsFolder: MIGRATIONS });
  } finally {
    await close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMigrations()
    .then(() => console.log('migrations: up to date'))
    .catch((err) => {
      console.error('migrations failed:', err);
      process.exit(1);
    });
}
