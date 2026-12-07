// The admin log's hash chain (architecture sketch, decision 0036). Each entry's hash covers its fields and the previous
// entry's hash, so changing or removing any entry breaks every hash after it. Uses Web Crypto, which the server and
// browsers both have.

export const GENESIS_HASH = '0'.repeat(64);

/** The fields an entry's hash covers, in a fixed order. */
export interface LogFields {
  seq: number;
  at: string; // ISO timestamp
  actorId: string | null;
  actorName: string;
  role: string;
  region: string;
  action: string;
  target: string;
  targetName: string;
  before: string;
  after: string;
  reason: string;
  kind: string;
  flags: string[];
}

const canonical = (f: LogFields, prevHash: string) =>
  JSON.stringify([
    f.seq,
    f.at,
    f.actorId,
    f.actorName,
    f.role,
    f.region,
    f.action,
    f.target,
    f.targetName,
    f.before,
    f.after,
    f.reason,
    f.kind,
    f.flags,
    prevHash,
  ]);

export async function logEntryHash(fields: LogFields, prevHash: string): Promise<string> {
  const bytes = new TextEncoder().encode(canonical(fields, prevHash));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Checks a run of entries in order. Returns the sequence number of the first broken entry, if any. */
export async function verifyChain(
  entries: Array<LogFields & { prevHash: string; hash: string }>,
  startHash = GENESIS_HASH,
): Promise<{ ok: true } | { ok: false; brokenAt: number }> {
  let prev = startHash;
  for (const e of entries) {
    if (e.prevHash !== prev || (await logEntryHash(e, e.prevHash)) !== e.hash) return { ok: false, brokenAt: e.seq };
    prev = e.hash;
  }
  return { ok: true };
}
