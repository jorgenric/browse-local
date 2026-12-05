// Website checks against a real database, with a fake fetch. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { categories, reports, shops } from './schema.ts';
import { checkWebsite, runWebsiteChecks } from './website-checks.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('website checks', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};
  const answers: Record<string, () => Response> = {
    [`https://fine-${run}.example`]: () => new Response('<h1>Open daily</h1>'),
    [`https://hijacked-${run}.example`]: () => new Response('<p>Slot gacor hari ini</p>'),
    [`https://gone-${run}.example`]: () => new Response('Not found', { status: 404 }),
  };
  const fake = (async (input: string | URL | Request) =>
    (answers[String(input)] ?? (() => new Response('', { status: 500 })))()) as typeof fetch;

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    // Earlier test files leave listed shops with websites; mark them checked so only these are due.
    await db.update(shops).set({ websiteCheckedAt: new Date() });
    await db.insert(categories).values({ id: `wc-${run}`, label: 'Website test', carries: 'things', color: '#778899' });
    for (const name of ['fine', 'hijacked', 'gone']) {
      const [s] = await db
        .insert(shops)
        .values({
          slug: `wc-${name}-${run}`,
          name,
          source: 'seed',
          reviewStatus: 'listed',
          categoryId: `wc-${run}`,
          website: `https://${name}-${run}.example`,
        })
        .returning();
      ids[name] = s!.id;
    }
  });
  afterAll(async () => close?.());

  const shop = async (name: string) => (await db.select().from(shops).where(eq(shops.id, ids[name]!)))[0]!;
  const websiteReports = async (name: string) =>
    db
      .select()
      .from(reports)
      .where(and(eq(reports.shopId, ids[name]!), eq(reports.kind, 'website')));

  it('tells a working site from a dead or taken-over one', async () => {
    expect(await checkWebsite(`https://fine-${run}.example`, fake)).toBe('ok');
    expect(await checkWebsite(`https://hijacked-${run}.example`, fake)).toBe('spam');
    expect(await checkWebsite(`https://gone-${run}.example`, fake)).toBe('dead');
  });

  it('flags a taken-over site at once, and a dead one after two weeks', async () => {
    const week = (n: number) => new Date(Date.now() + n * 8 * 864e5);
    expect(await runWebsiteChecks(db, { now: week(0), fetchImpl: fake, pauseMs: 0 })).toEqual({
      ok: 1,
      dead: 1,
      spam: 1,
    });
    expect((await shop('hijacked')).websiteStatus).toBe('spam');
    expect(await websiteReports('hijacked')).toHaveLength(1);
    expect((await shop('gone')).websiteStatus).toBe('ok'); // one failure isn't enough
    expect(await websiteReports('gone')).toHaveLength(0);

    await runWebsiteChecks(db, { now: week(1), fetchImpl: fake, pauseMs: 0 });
    expect((await shop('gone')).websiteStatus).toBe('dead');
    expect(await websiteReports('gone')).toHaveLength(1);
    expect(await websiteReports('hijacked')).toHaveLength(1); // not filed twice
    expect((await shop('fine')).websiteStatus).toBe('ok');
  });
});
