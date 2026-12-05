// Several owners per page (decision 0037) against a real database. Needs DATABASE_URL (CI provides one); skipped
// otherwise.
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { takeAction } from './actions.ts';
import { isShopDisputed, openDisputes } from './disputes.ts';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import {
  addPendingOwner,
  approveOwner,
  hasOwnerPlace,
  leaveAsOwner,
  objectToOwner,
  objectToRemoval,
  releasePage,
  settleDueMemberships,
  startRemoval,
  type Who,
} from './owners.ts';
import { adminRoles, categories, shopMembers, shops, users } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('several owners', () => {
  let db: Db;
  let close: () => Promise<void>;
  let shopId = '';
  const people: Record<string, Who> = {};

  const status = async (who: Who) =>
    (
      await db
        .select({ s: shopMembers.status })
        .from(shopMembers)
        .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, who.id)))
    )[0]?.s;
  const join = (who: Who, now = new Date()) =>
    db.transaction((tx) => addPendingOwner(tx, shopId, who, { method: 'phone', verifiedBy: 'phone code' }, now));

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `ow-${run}`, label: 'Owners test', carries: 'things', color: '#445566' });
    const [s] = await db
      .insert(shops)
      .values({
        slug: `owned-${run}`,
        name: 'Owned Together',
        source: 'seed',
        reviewStatus: 'listed',
        pageStatus: 'claimed',
        categoryId: `ow-${run}`,
      })
      .returning();
    shopId = s!.id;
    for (const name of ['ana', 'ben', 'cy', 'dee', 'mod', 'mo', 'eve']) {
      const email = `${name}-${run}@example.org`;
      const [u] = await db.insert(users).values({ email }).returning();
      people[name] = { id: u!.id, email };
    }
    await db.insert(adminRoles).values({ userId: people.mod!.id, role: 'Super admin' });
    await db.insert(adminRoles).values({ userId: people.mo!.id, role: 'Moderator' });
    await db.insert(shopMembers).values({ shopId, userId: people.ana!.id, role: 'owner' });
  });
  afterAll(async () => close?.());

  it('makes a newcomer a pending owner, whom any owner can approve at once', async () => {
    await join(people.ben!);
    expect(await status(people.ben!)).toBe('pending');
    // A pending owner can't approve or remove anyone.
    expect(await approveOwner(db, people.ben!, shopId, people.ben!.id)).toBe('not-owner');
    expect(await approveOwner(db, people.ana!, shopId, people.ben!.id)).toBe('ok');
    expect(await status(people.ben!)).toBe('active');
  });

  it('adds a pending owner after 14 days without an objection, and counts them toward the three', async () => {
    const now = new Date();
    await join(people.cy!, now);
    expect(await hasOwnerPlace(db, shopId)).toBe(false); // ana, ben and pending cy
    await settleDueMemberships(db, new Date(now.getTime() + 10 * 864e5));
    expect(await status(people.cy!)).toBe('pending');
    await settleDueMemberships(db, new Date(now.getTime() + 15 * 864e5));
    expect(await status(people.cy!)).toBe('active');
  });

  it('removes another owner after 14 days unless they object, which goes to admins', async () => {
    const now = new Date();
    const r = await startRemoval(db, people.ana!, shopId, people.cy!.id, now);
    expect(r).toMatchObject({ result: 'ok', email: people.cy!.email });
    expect(await startRemoval(db, people.ana!, shopId, people.ana!.id)).toEqual({ result: 'self' });
    expect(await objectToRemoval(db, people.cy!, shopId, 'I still run the shop on weekends')).toBe('ok');
    await settleDueMemberships(db, new Date(now.getTime() + 20 * 864e5));
    expect(await status(people.cy!)).toBe('disputed'); // never removed on its own
    // A super admin decides for the claimant (the owner who started the removal): the removal goes ahead.
    const d = await takeAction(db, {
      adminUserId: people.mod!.id,
      action: 'decide-dispute',
      shopSlug: `owned-${run}`,
      reason: 'Sold their share in October',
      params: { memberUserId: people.cy!.id },
    });
    expect(d.status).toBe('done');
    expect(await status(people.cy!)).toBe('revoked');
  });

  it('turns an objection to a newcomer into a dispute, and dismissing it keeps them out', async () => {
    await join(people.dee!);
    expect(await objectToOwner(db, people.ben!, shopId, people.dee!.id, 'No')).toBe('note');
    expect(await objectToOwner(db, people.ben!, shopId, people.dee!.id, "We haven't sold the shop")).toBe('ok');
    expect(await status(people.dee!)).toBe('disputed');
    await takeAction(db, {
      adminUserId: people.mod!.id,
      action: 'dismiss',
      shopSlug: `owned-${run}`,
      reason: 'Owners confirmed',
      params: { memberUserId: people.dee!.id },
    });
    expect(await status(people.dee!)).toBe('revoked');
  });

  it('locks the page during a dispute, and after 14 days only a super admin settles it', async () => {
    expect(await isShopDisputed(db, shopId)).toBe(false);
    await join(people.eve!);
    expect(await objectToOwner(db, people.ana!, shopId, people.eve!.id, "We don't know her")).toBe('ok');
    expect(await isShopDisputed(db, shopId)).toBe(true);
    await db
      .update(shopMembers)
      .set({ disputedAt: new Date(Date.now() - 20 * 864e5) })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, people.eve!.id)));
    expect((await openDisputes(db)).find((d) => d.shopId === shopId)?.overdue).toBe(true);
    const settle = (adminUserId: string) =>
      takeAction(db, {
        adminUserId,
        action: 'dismiss',
        shopSlug: `owned-${run}`,
        reason: 'The owners never sold',
        params: { memberUserId: people.eve!.id },
      });
    const byModerator = await settle(people.mo!.id);
    expect(byModerator.status).toBe('blocked');
    if (byModerator.status === 'blocked') expect(byModerator.routedTo).not.toBeNull(); // to a super admin
    expect((await settle(people.mod!.id)).status).toBe('done');
    expect(await isShopDisputed(db, shopId)).toBe(false);
  });

  it('lets owners leave, but the last one releases the page instead', async () => {
    expect(await leaveAsOwner(db, people.ben!, shopId)).toBe('ok');
    expect(await leaveAsOwner(db, people.ana!, shopId)).toBe('last-owner');
    expect(await releasePage(db, people.ana!, shopId)).toBe('ok');
    const [s] = await db.select({ p: shops.pageStatus }).from(shops).where(eq(shops.id, shopId));
    expect(s!.p).toBe('stub');
    expect(await status(people.ana!)).toBe('revoked');
  });
});
