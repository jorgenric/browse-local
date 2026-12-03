import { describe, expect, it } from 'vitest';
import { GENESIS_HASH, logEntryHash, verifyChain, type LogFields } from './log.ts';

const fields = (seq: number, over: Partial<LogFields> = {}): LogFields => ({
  seq,
  at: `2026-12-03T12:0${seq}:00.000Z`,
  actorId: 'dana',
  actorName: 'Dana Ortiz',
  role: 'Region admin',
  region: 'Portland',
  action: 'Independence confirmed',
  target: 'parkrose-hardware',
  targetName: 'Parkrose Hardware',
  before: 'Independence to confirm',
  after: 'Independence confirmed',
  reason: 'Claimed by phone code; one location',
  kind: 'action',
  flags: [],
  ...over,
});

async function chain(n: number) {
  const out: Array<LogFields & { prevHash: string; hash: string }> = [];
  let prev = GENESIS_HASH;
  for (let i = 1; i <= n; i++) {
    const f = fields(i);
    const hash = await logEntryHash(f, prev);
    out.push({ ...f, prevHash: prev, hash });
    prev = hash;
  }
  return out;
}

describe('admin log hash chain', () => {
  it('produces stable SHA-256 hex hashes', async () => {
    const h = await logEntryHash(fields(1), GENESIS_HASH);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await logEntryHash(fields(1), GENESIS_HASH)).toBe(h);
  });
  it('verifies an untouched chain', async () => {
    expect(await verifyChain(await chain(5))).toEqual({ ok: true });
  });
  it('finds an altered entry', async () => {
    const c = await chain(5);
    c[2] = { ...c[2]!, reason: 'Edited afterward' };
    expect(await verifyChain(c)).toEqual({ ok: false, brokenAt: 3 });
  });
  it('finds a removed entry', async () => {
    const c = await chain(5);
    c.splice(1, 1);
    expect(await verifyChain(c)).toEqual({ ok: false, brokenAt: 3 });
  });
});
