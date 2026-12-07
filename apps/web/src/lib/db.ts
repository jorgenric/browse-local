// The app's database connection, opened on first use. Without DATABASE_URL the app still serves pages that don't need
// data, and the health check says the database isn't configured.
import { createDb, type Db } from '@browse-local/db';

let db: Db | null | undefined;
export function getDb(): Db | null {
  if (db === undefined) db = process.env.DATABASE_URL ? createDb().db : null;
  return db;
}
