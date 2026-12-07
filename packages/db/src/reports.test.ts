// Owner-first reports (decision 0005) against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { escalateDueReports, fileReport, ownerSettlesReport } from './reports.ts';
import { categories, reports, shopMembers, shops, users } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('reports', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};
  const owner = { id: '', email: `rep-owner-${run}@example.org` };

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `rp-${run}`, label: 'Report test', carries: 'things', color: '#667788' });
    for (const [key, pageStatus] of [
      ['owned', 'claimed'],
      ['stub', 'stub'],
    ] as const) {
      const [s] = await db
        .insert(shops)
        .values({
          slug: `rp-${key}-${run}`,
          name: `Report ${key}`,
          source: 'seed',
          reviewStatus: 'listed',
          pageStatus,
          categoryId: `rp-${run}`,
        })
        .returning();
      ids[key] = s!.id;
    }
    const [u] = await db.insert(users).values({ email: owner.email }).returning();
    owner.id = u!.id;
    await db.insert(shopMembers).values({ shopId: ids.owned!, userId: owner.id, role: 'owner' });
  });
  afterAll(async () => close?.());

  const escalated = async (id: string) =>
    (await db.select().from(reports).where(eq(reports.id, id)))[0]!.escalatedAt !== null;

  it('sends reports on unclaimed pages, and eligibility reports, straight to the admins', async () => {
    const a = await fileReport(db, { shopId: ids.stub!, kind: 'wrong-info', note: null, reporterHash: 'h1' });
    expect(a).toMatchObject({ escalated: true, ownerEmails: [] });
    const b = await fileReport(db, {
      shopId: ids.owned!,
      kind: 'not-independent',
      note: 'Part of a chain',
      reporterHash: 'h1',
    });
    expect(b.escalated).toBe(true);
    expect(await ownerSettlesReport(db, owner, ids.owned!, b.id, 'fixed')).toBe(false);
  });

  it('shows reports on owner pages to the owners first, and escalates three alike at once', async () => {
    const first = await fileReport(db, { shopId: ids.owned!, kind: 'moved', note: null, reporterHash: 'h1' });
    expect(first).toMatchObject({ escalated: false, ownerEmails: [owner.email] });
    await fileReport(db, { shopId: ids.owned!, kind: 'moved', note: null, reporterHash: 'h1' }); // same person again
    expect(await escalated(first.id)).toBe(false);
    await fileReport(db, { shopId: ids.owned!, kind: 'moved', note: null, reporterHash: 'h2' });
    const third = await fileReport(db, { shopId: ids.owned!, kind: 'moved', note: null, reporterHash: 'h3' });
    expect(third.escalated).toBe(true);
    expect(await escalated(first.id)).toBe(true);
  });

  it('lets owners mark a report fixed or pass it on, and escalates the rest after 10 days', async () => {
    const fixed = await fileReport(db, {
      shopId: ids.owned!,
      kind: 'wrong-info',
      note: 'Closes at 5 now',
      reporterHash: 'h4',
    });
    expect(await ownerSettlesReport(db, owner, ids.owned!, fixed.id, 'fixed')).toBe(true);
    const passed = await fileReport(db, { shopId: ids.owned!, kind: 'photo', note: null, reporterHash: 'h4' });
    expect(await ownerSettlesReport(db, owner, ids.owned!, passed.id, 'escalate')).toBe(true);
    expect(await escalated(passed.id)).toBe(true);
    const waiting = await fileReport(db, { shopId: ids.owned!, kind: 'other', note: null, reporterHash: 'h5' });
    await escalateDueReports(db, new Date(Date.now() + 5 * 864e5));
    expect(await escalated(waiting.id)).toBe(false);
    await escalateDueReports(db, new Date(Date.now() + 11 * 864e5));
    expect(await escalated(waiting.id)).toBe(true);
  });
});
