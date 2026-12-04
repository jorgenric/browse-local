// Rate limits (decision 0036, B-28): fixed-window counters in Postgres. Keys hold salted hashes, never raw emails or
// addresses. Without a database, everything is allowed.
import { rateLimits } from '@browse-local/db';
import { sql } from 'drizzle-orm';
import { getDb } from './db.ts';
import { saltedHash } from './hashing.ts';

export const LIMITS = {
  signinPerEmail: { max: 5, windowSeconds: 3600 },
  signinPerNetwork: { max: 20, windowSeconds: 3600 },
  reportsPerNetwork: { max: 10, windowSeconds: 3600 },
  likesPerNetwork: { max: 120, windowSeconds: 3600 },
  codesPerUser: { max: 10, windowSeconds: 900 },
  locatePerNetwork: { max: 30, windowSeconds: 3600 },
  suggestionsPerNetwork: { max: 5, windowSeconds: 86400 },
  addsPerUser: { max: 3, windowSeconds: 86400 },
} as const;

/** Counts one more use of `key`; false when that would go over the limit for the current window. */
export async function allow(kind: keyof typeof LIMITS, value: string): Promise<boolean> {
  const db = getDb();
  if (!db) return true;
  const { max: base, windowSeconds } = LIMITS[kind];
  // The browser tests send everything from one address; they raise only the per-network limits (never set on an
  // instance). Per-email and per-account limits always apply as written.
  const scale = kind.endsWith('PerNetwork') ? Number(process.env.NETWORK_LIMIT_SCALE) || 1 : 1;
  const max = base * scale;
  const windowStart = new Date(Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds * 1000);
  const key = `${kind}:${saltedHash(value)}`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= max;
}
