// Corrections for OpenStreetMap against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { correctionsCsv, markSentToOsm, osmCorrections, osmRef } from './osm-export.ts';
import { categories, shops } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);
const tz = { timeZone: 'America/Los_Angeles' };
const admin = { id: '00000000-0000-0000-0000-000000000000', name: 'Test Admin', role: 'Moderator' };

describe.skipIf(!url)('OpenStreetMap corrections', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `om-${run}`, label: 'OSM test', carries: 'things', color: '#556677' });
    const base = { source: 'import' as const, reviewStatus: 'listed' as const, categoryId: `om-${run}` };
    await db.insert(shops).values([
      {
        ...base,
        slug: `om-fixed-${run}`,
        name: 'Fixed Phone',
        phone: '(541) 555-0101',
        osmUrl: 'https://www.openstreetmap.org/node/42',
        factSources: { phone: 'admin', name: 'osm' },
      },
      {
        ...base,
        slug: `om-closed-${run}`,
        name: 'Gone Shop',
        osmUrl: 'https://www.openstreetmap.org/way/7',
        status: 'closing',
        statusUntil: '2026-01-01',
      },
      {
        ...base,
        slug: `om-same-${run}`,
        name: 'Nothing New',
        osmUrl: 'https://www.openstreetmap.org/node/43',
        factSources: { name: 'osm' },
      },
      { ...base, slug: `om-local-${run}`, name: 'Not From The Map', phone: '1', factSources: { phone: 'admin' } },
    ]);
  });
  afterAll(async () => close?.());

  const mine = async () => (await osmCorrections(db, tz)).filter((c) => c.slug.endsWith(run));

  it('lists verified facts and closures for shops that came from the map', async () => {
    const list = await mine();
    expect(list.map((c) => c.name)).toEqual(['Fixed Phone', 'Gone Shop']);
    expect(list[0]).toMatchObject({ tags: [{ tag: 'phone', value: '(541) 555-0101', by: 'admin' }], closed: false });
    expect(list[0]!.osm.editUrl).toBe('https://www.openstreetmap.org/edit?editor=id&node=42');
    expect(list[1]).toMatchObject({ closed: true, tags: [] });
    expect(correctionsCsv(list)).toContain(
      'Fixed Phone,https://www.openstreetmap.org/node/42,,,phone,(541) 555-0101,admin',
    );
    expect(osmRef('https://example.org/osm/node/1')).toBeNull();
  });

  it('drops a shop once sent, until something changes again', async () => {
    expect(await markSentToOsm(db, admin, `om-fixed-${run}`, tz)).toBe(true);
    expect((await mine()).map((c) => c.name)).toEqual(['Gone Shop']);
    await db
      .update(shops)
      .set({ phone: '(541) 555-0199' })
      .where(eq(shops.slug, `om-fixed-${run}`));
    expect((await mine()).map((c) => c.name)).toEqual(['Fixed Phone', 'Gone Shop']);
  });
});
