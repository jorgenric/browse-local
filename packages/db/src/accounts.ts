// Account housekeeping (T-25): super admins' recovery codes, signing out everywhere, and deleting an account.
import { createHash, randomInt } from 'node:crypto';
import { and, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { adminRoles, recoveryCodes, sessions, shopMembers, shops, users } from './schema.ts';

export const RECOVERY_CODE_COUNT = 10;
// No 0/o, 1/l/i: codes are read off paper.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const hash = (userId: string, code: string) =>
  createHash('sha256').update(`recovery:${userId}:${code.toLowerCase()}`).digest('hex');
const oneCode = () => {
  const c = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${c.slice(0, 4)}-${c.slice(4)}`;
};
export const looksLikeRecoveryCode = (s: string) => /^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(s.trim());
const normalize = (s: string) => {
  const c = s.trim().toLowerCase().replace('-', '');
  return `${c.slice(0, 4)}-${c.slice(4)}`;
};

/** New recovery codes, replacing any earlier ones. Shown once; only hashes are kept. */
export async function createRecoveryCodes(db: Db, userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, oneCode);
  await db.transaction(async (tx) => {
    await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
    await tx.insert(recoveryCodes).values(codes.map((c) => ({ userId, codeHash: hash(userId, c) })));
  });
  return codes;
}

export async function recoveryCodesLeft(db: Db, userId: string): Promise<number> {
  return (
    await db
      .select({ h: recoveryCodes.codeHash })
      .from(recoveryCodes)
      .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)))
  ).length;
}

/** Uses a recovery code once; false when it's wrong or already used. */
export async function useRecoveryCode(db: Db, userId: string, code: string): Promise<boolean> {
  if (!looksLikeRecoveryCode(code)) return false;
  const rows = await db
    .update(recoveryCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(recoveryCodes.userId, userId),
        eq(recoveryCodes.codeHash, hash(userId, normalize(code))),
        isNull(recoveryCodes.usedAt),
      ),
    )
    .returning({ h: recoveryCodes.codeHash });
  return rows.length === 1;
}

/** Ends every session for an account (a lost phone, a shared computer). */
export async function signOutEverywhere(db: Db, userId: string): Promise<number> {
  return (await db.delete(sessions).where(eq(sessions.userId, userId)).returning({ t: sessions.tokenHash })).length;
}

export type DeleteResult = { ok: true } | { ok: false; reason: 'admin' | 'last-owner'; shops?: string[] };

/**
 * Deletes an account and what hangs off it: sessions, memberships and claims. Not while they hold an admin role (that
 * ends through governance), and not while they're the last owner of a page (they release it first). The admin log keeps
 * its earlier entries, as it's append-only.
 */
export async function deleteAccount(db: Db, userId: string, now = new Date()): Promise<DeleteResult> {
  const [role] = await db
    .select({ id: adminRoles.id })
    .from(adminRoles)
    .where(
      and(
        eq(adminRoles.userId, userId),
        lte(adminRoles.startsAt, now),
        or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now)),
      ),
    );
  if (role) return { ok: false, reason: 'admin' };
  const mine = await db
    .select({ shopId: shopMembers.shopId, name: shops.name })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .where(
      and(
        eq(shopMembers.userId, userId),
        eq(shopMembers.role, 'owner'),
        inArray(shopMembers.status, ['active', 'removal-pending']),
      ),
    );
  const sole: string[] = [];
  for (const m of mine) {
    const others = await db
      .select({ u: shopMembers.userId })
      .from(shopMembers)
      .where(
        and(
          eq(shopMembers.shopId, m.shopId),
          eq(shopMembers.role, 'owner'),
          inArray(shopMembers.status, ['active', 'removal-pending']),
        ),
      );
    if (others.every((o) => o.u === userId)) sole.push(m.name);
  }
  if (sole.length) return { ok: false, reason: 'last-owner', shops: sole };
  await db.transaction(async (tx) => {
    await appendLog(tx, {
      actorId: userId,
      actorName: 'A deleted account',
      role: 'Owner',
      action: 'Account deleted',
      target: userId,
      targetName: 'Account',
      after: 'Deleted',
      reason: 'Deleted by its owner',
      kind: 'notice',
    });
    await tx.delete(users).where(eq(users.id, userId));
  });
  return { ok: true };
}
