// A database connection for one instance. DATABASE_URL comes from the environment (decision 0033).
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

export type Db = ReturnType<typeof createDb>['db'];

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is not set');
  const client = postgres(url, { max: Number(process.env.DATABASE_POOL_SIZE ?? 10), onnotice: () => {} });
  return { db: drizzle(client, { schema, casing: 'snake_case' }), close: () => client.end() };
}

// Answers whether the database is reachable, for the health check.
export async function ping(db: Db): Promise<boolean> {
  try {
    await db.execute('select 1');
    return true;
  } catch {
    return false;
  }
}

/** The instance's settings row, or null before setup. */
export async function getSettingsRow(db: Db) {
  const [row] = await db.select().from(schema.instanceSettings).limit(1);
  return row ?? null;
}
