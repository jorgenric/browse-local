// Governance against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { FLAG_SUPER } from '@browse-local/rules';
import { and, desc, eq, isNull, gt, or } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import {
  applyDueChanges,
  declareAffiliation,
  lapseInactiveRoles,
  objectToChange,
  proposeChange,
  removeAffiliation,
  settleChange,
} from './governance.ts';
import { runMigrations } from './migrate.ts';
import { adminLog, adminRoles, affiliations, governanceProposals, instanceSettings, users } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('governance', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};

  const roleOf = async (email: string) => {
    const now = new Date();
    const [r] = await db
      .select({ role: adminRoles.role, endsAt: adminRoles.endsAt })
      .from(adminRoles)
      .innerJoin(users, eq(users.id, adminRoles.userId))
      .where(and(eq(users.email, email), or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now))));
    return r ?? null;
  };

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db
      .insert(instanceSettings)
      .values({
        communityName: 'Riverton',
        communitySlug: 'riverton',
        region: 'Oregon',
        timeZone: 'America/Los_Angeles',
      })
      .onConflictDoNothing();
    for (const role of ['Super admin', 'Region admin', 'Moderator'] as const) {
      const [u] = await db
        .insert(users)
        .values({ email: `gov-${role.replace(' ', '')}-${run}@example.org`, name: `Gov ${role}` })
        .returning();
      await db.insert(adminRoles).values({ userId: u!.id, role });
      ids[role] = u!.id;
    }
  });
  afterAll(async () => close?.());

  it('lets region admins propose; the change waits 7 days, every admin is told, and then it applies', async () => {
    const email = `new-mod-${run}@example.org`;
    const now = new Date();
    const r = await proposeChange(
      db,
      ids['Region admin']!,
      { kind: 'add-admin', email, name: 'New Mod', role: 'Moderator' },
      'Active volunteer',
      now,
    );
    expect(r.status).toBe('waiting');
    if (r.status !== 'waiting') return;
    expect(r.notify).toContain(`gov-Moderator-${run}@example.org`);
    expect(await roleOf(email)).toBeNull();
    await applyDueChanges(db, new Date(now.getTime() + 3 * 864e5));
    expect(await roleOf(email)).toBeNull();
    await applyDueChanges(db, new Date(now.getTime() + 8 * 864e5));
    const role = await roleOf(email);
    expect(role?.role).toBe('Moderator');
    // Roles last a year (decision 0004).
    expect(role!.endsAt!.getTime() - Date.now()).toBeGreaterThan(360 * 864e5);
  });

  it('refuses proposals from moderators, and super admin changes from anyone but a super admin', async () => {
    const add = { kind: 'add-admin', email: `x-${run}@example.org`, role: 'Moderator' } as const;
    expect(await proposeChange(db, ids.Moderator!, add, 'Because')).toEqual({ status: 'invalid', reason: 'role' });
    expect(await proposeChange(db, ids['Region admin']!, { ...add, role: 'Super admin' }, 'Because')).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    expect(
      await proposeChange(db, ids['Region admin']!, { kind: 'remove-admin', userId: ids['Super admin']! }, 'Because'),
    ).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    // Removing someone who isn't an admin can't work, so it's refused now rather than in a week.
    const [u] = await db
      .insert(users)
      .values({ email: `not-admin-${run}@example.org` })
      .returning();
    expect(await proposeChange(db, ids['Region admin']!, { kind: 'remove-admin', userId: u!.id }, 'Because')).toEqual({
      status: 'invalid',
      reason: 'input',
    });
  });

  it("applies a super admin's change at once, flagged", async () => {
    const r = await proposeChange(
      db,
      ids['Super admin']!,
      { kind: 'region-setting', key: 'collectionsIncludeUnclaimed', value: true },
      'Few claimed shops yet',
    );
    expect(r.status).toBe('applied');
    const [s] = await db.select({ rs: instanceSettings.regionSettings }).from(instanceSettings);
    expect(s!.rs.collectionsIncludeUnclaimed).toBe(true);
    const [last] = await db.select().from(adminLog).orderBy(desc(adminLog.seq)).limit(1);
    expect(last!.flags).toContain(FLAG_SUPER);
  });

  it('stops a change when any admin objects; the home organization decides', async () => {
    const r = await proposeChange(
      db,
      ids['Region admin']!,
      { kind: 'remove-admin', userId: ids.Moderator! },
      'Inactive for six months',
    );
    if (r.status !== 'waiting') throw new Error(r.status);
    expect(await objectToChange(db, ids.Moderator!, r.proposalId, 'I was away on leave')).toMatchObject({
      status: 'objected',
    });
    await applyDueChanges(db, new Date(Date.now() + 30 * 864e5));
    expect((await roleOf(`gov-Moderator-${run}@example.org`))?.role).toBe('Moderator');
    expect(await settleChange(db, ids['Region admin']!, r.proposalId, 'apply', 'Please')).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    expect(
      await settleChange(db, ids['Super admin']!, r.proposalId, 'withdraw', 'Leave is not inactivity'),
    ).toMatchObject({
      status: 'withdrawn',
    });
    const [p] = await db.select().from(governanceProposals).where(eq(governanceProposals.id, r.proposalId));
    expect(p).toMatchObject({ status: 'withdrawn' });
    expect(p!.objections[0]).toMatchObject({ note: 'I was away on leave' });
  });

  it('records affiliations, which admins declare themselves', async () => {
    expect(
      await declareAffiliation(db, ids.Moderator!, {
        orgName: 'Riverton Business Association',
        relationship: 'Board member',
      }),
    ).toBe('ok');
    expect(await declareAffiliation(db, ids.Moderator!, { relationship: 'Owner' })).toBe('input');
    const [a] = await db.select().from(affiliations).where(eq(affiliations.userId, ids.Moderator!));
    expect(a!.orgName).toBe('Riverton Business Association');
    expect(await removeAffiliation(db, ids.Moderator!, a!.id)).toBe(true);
  });

  it('ends a role after six months without an admin action', async () => {
    const [u] = await db
      .insert(users)
      .values({ email: `idle-${run}@example.org` })
      .returning();
    await db
      .insert(adminRoles)
      .values({ userId: u!.id, role: 'Steward', startsAt: new Date(Date.now() - 400 * 864e5) });
    const lapsed = await lapseInactiveRoles(db);
    expect(lapsed).toContain(u!.id);
    expect(lapsed).not.toContain(ids['Super admin']); // started today
    expect(await roleOf(`idle-${run}@example.org`)).toBeNull();
  });
});
