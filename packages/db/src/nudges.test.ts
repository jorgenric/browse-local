// Owner nudges against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { claimNudge, dueNudges } from './nudges.ts';
import { categories, shopMembers, shops, users } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('owner nudges', () => {
  let db: Db;
  let close: () => Promise<void>;
  let shopId = '';
  const now = new Date('2026-11-15T18:00:00Z'); // 11 days before Thanksgiving

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `nu-${run}`, label: 'Nudge test', carries: 'things', color: '#556677' });
    const [s] = await db
      .insert(shops)
      .values({
        slug: `nudged-${run}`,
        name: 'Nudged Shop',
        source: 'seed',
        reviewStatus: 'listed',
        pageStatus: 'claimed',
        categoryId: `nu-${run}`,
        detailsConfirmedAt: new Date(now.getTime() - 200 * 864e5),
      })
      .returning();
    shopId = s!.id;
    const [owner] = await db
      .insert(users)
      .values({ email: `nudge-owner-${run}@example.org` })
      .returning();
    const [newcomer] = await db
      .insert(users)
      .values({ email: `nudge-new-${run}@example.org` })
      .returning();
    await db.insert(shopMembers).values([
      { shopId, userId: owner!.id, role: 'owner' },
      {
        shopId,
        userId: newcomer!.id,
        role: 'owner',
        status: 'pending',
        pendingUntil: new Date(now.getTime() + 2 * 864e5),
      },
    ]);
  });
  afterAll(async () => close?.());

  const mine = async () =>
    (await dueNudges(db, { country: 'us', timeZone: 'America/Los_Angeles', now })).filter((n) => n.shopId === shopId);

  it('finds a confirmation reminder, a holiday prompt and a "3 days left", each for the right people', async () => {
    const due = await mine();
    expect(due.map((n) => n.kind).sort()).toEqual(['confirm', 'holiday', 'pending']);
    const owner = `nudge-owner-${run}@example.org`;
    expect(due.find((n) => n.kind === 'confirm')!.to).toEqual([owner]);
    expect(due.find((n) => n.kind === 'holiday')!.vars).toMatchObject({ holiday: 'Thanksgiving', date: '2026-11-26' });
    // The pending owner's own address doesn't get the "approve or object" email.
    expect(due.find((n) => n.kind === 'pending')!.to).toEqual([owner]);
  });

  it('sends each nudge once', async () => {
    for (const n of await mine()) expect(await claimNudge(db, n)).toBe(true);
    expect(await mine()).toEqual([]);
    expect(await claimNudge(db, { shopId, key: `confirm-${now.toISOString().slice(0, 7)}` })).toBe(false);
  });
});
