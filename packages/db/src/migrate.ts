// Runs pending migrations. The container runs this before starting the web app, so a new release's database
// changes apply on start (decision 0033). Usage: node --import tsx packages/db/src/migrate.ts
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './client.ts';

export const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

export async function runMigrations(url?: string): Promise<void> {
  const { db, close } = createDb(url);
  try {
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
