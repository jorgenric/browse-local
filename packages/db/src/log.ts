// Appending to the admin log (B-09, B-33): one entry at a time under a transaction-level advisory lock, so the hash
// chain never forks when two writes race. Each entry's hash covers its fields and the previous entry's hash.
import { GENESIS_HASH, logEntryHash } from '@browse-local/rules';
import { desc, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { adminLog } from './schema.ts';

export interface NewLogEntry {
  actorId: string | null;
  actorName: string;
  role: string; // "Owner", "System", or an admin role
  region?: string;
  action: string;
  target: string;
  targetName: string;
  before?: string;
  after: string;
  reason: string;
  kind?: 'action' | 'blocked' | 'routed' | 'scheduled' | 'notice';
  flags?: string[];
}

const LOG_LOCK = 4_200_042; // any constant shared by every writer

/** Appends an entry inside a transaction (pass the transaction to keep the log with the change it records). */
export async function appendLog(
  tx: Pick<Db, 'execute' | 'select' | 'insert'>,
  e: NewLogEntry,
): Promise<{ seq: number; hash: string }> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${LOG_LOCK})`);
  const [last] = await tx
    .select({ seq: adminLog.seq, hash: adminLog.hash })
    .from(adminLog)
    .orderBy(desc(adminLog.seq))
    .limit(1);
  // The number comes from the column's own sequence, so it's part of the hash and the sequence never falls behind
  // (a rolled-back entry leaves a gap, which the chain doesn't mind: it links by hash). An older database whose
  // sequence lags still gets the next free number.
  const [{ n }] = (await tx.execute(
    sql`SELECT nextval(pg_get_serial_sequence('admin_log', 'seq'))::int AS n`,
  )) as unknown as [{ n: number }];
  const seq = Math.max(Number(n), (last?.seq ?? 0) + 1);
  const prevHash = last?.hash ?? GENESIS_HASH;
  const at = new Date();
  const fields = {
    seq,
    at: at.toISOString(),
    actorId: e.actorId,
    actorName: e.actorName,
    role: e.role,
    region: e.region ?? '',
    action: e.action,
    target: e.target,
    targetName: e.targetName,
    before: e.before ?? '',
    after: e.after,
    reason: e.reason,
    kind: e.kind ?? 'action',
    flags: e.flags ?? [],
  };
  const hash = await logEntryHash(fields, prevHash);
  await tx
    .insert(adminLog)
    .overridingSystemValue()
    .values({ ...fields, at, prevHash, hash });
  return { seq, hash };
}
