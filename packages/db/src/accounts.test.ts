// Account housekeeping against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createRecoveryCodes,
  deleteAccount,
  recoveryCodesLeft,
  signOutEverywhere,
  useRecoveryCode,
} from './accounts.ts';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { adminRoles, categories, sessions, shopMembers, shops, users } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('accounts', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    for (const name of ['admin', 'solo', 'pair', 'leaver']) {
      const [u] = await db
        .insert(users)
        .values({ email: `acct-${name}-${run}@example.org` })
        .returning();
      ids[name] = u!.id;
    }
    await db.insert(adminRoles).values({ userId: ids.admin!, role: 'Super admin' });
    await db.insert(categories).values({ id: `ac-${run}`, label: 'Account test', carries: 'things', color: '#334455' });
    const [s] = await db
      .insert(shops)
      .values({ slug: `ac-${run}`, name: 'Solo Shop', source: 'seed', categoryId: `ac-${run}` })
      .returning();
    const [s2] = await db
      .insert(shops)
      .values({ slug: `ac2-${run}`, name: 'Pair Shop', source: 'seed', categoryId: `ac-${run}` })
      .returning();
    await db.insert(shopMembers).values([
      { shopId: s!.id, userId: ids.solo!, role: 'owner' },
      { shopId: s2!.id, userId: ids.pair!, role: 'owner' },
      { shopId: s2!.id, userId: ids.leaver!, role: 'owner' },
    ]);
  });
  afterAll(async () => close?.());

  it('makes ten recovery codes that each work once, and new ones cancel the old', async () => {
    const codes = await createRecoveryCodes(db, ids.admin!);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(await useRecoveryCode(db, ids.admin!, codes[0]!.toUpperCase().replace('-', ''))).toBe(true); // forgiving input
    expect(await useRecoveryCode(db, ids.admin!, codes[0]!)).toBe(false);
    expect(await useRecoveryCode(db, ids.leaver!, codes[1]!)).toBe(false); // someone else's
    expect(await recoveryCodesLeft(db, ids.admin!)).toBe(9);
    await createRecoveryCodes(db, ids.admin!);
    expect(await useRecoveryCode(db, ids.admin!, codes[1]!)).toBe(false);
  });

  it('signs out everywhere', async () => {
    const later = new Date(Date.now() + 864e5);
    await db.insert(sessions).values([
      { tokenHash: `a-${run}`, userId: ids.leaver!, expiresAt: later },
      { tokenHash: `b-${run}`, userId: ids.leaver!, expiresAt: later },
    ]);
    expect(await signOutEverywhere(db, ids.leaver!)).toBe(2);
  });

  it("won't delete an admin or a page's last owner, and otherwise removes the account and its memberships", async () => {
    expect(await deleteAccount(db, ids.admin!)).toEqual({ ok: false, reason: 'admin' });
    expect(await deleteAccount(db, ids.solo!)).toEqual({ ok: false, reason: 'last-owner', shops: ['Solo Shop'] });
    expect(await deleteAccount(db, ids.leaver!)).toEqual({ ok: true });
    expect(await db.select().from(users).where(eq(users.id, ids.leaver!))).toHaveLength(0);
    expect(await db.select().from(shopMembers).where(eq(shopMembers.userId, ids.leaver!))).toHaveLength(0);
    // Pair Shop still has its other owner.
    expect(await deleteAccount(db, ids.pair!)).toEqual({ ok: false, reason: 'last-owner', shops: ['Pair Shop'] });
  });
});
