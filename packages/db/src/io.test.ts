// Imports a small community end to end and exports it again. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { checkSetup, exportPublic, importBoundaries, importSeed, importSetup, type SetupFile } from './io.ts';
import { neighborhoods, shops } from './schema.ts';

const url = process.env.DATABASE_URL;

const setup: SetupFile = {
  format: 'browse-local-setup/1',
  settings: {
    communityName: 'Riverton',
    region: 'Oregon',
    regionCode: 'OR',
    timeZone: 'America/Los_Angeles',
    otherCommunities: [{ name: 'Browse Local Portland', url: 'https://example.org' }],
  },
  districts: [
    { name: 'Riverside', neighborhoods: ['Old Mill', { name: 'Harbor Heights', aliases: ['Harbor Hill'] }] },
    { name: 'Uptown', neighborhoods: ['Market Square'] },
  ],
  categories: [
    { id: 'tools', label: 'Tools', carries: 'tools and hardware', color: '#c0562e' },
    { id: 'books', label: 'Books', carries: 'books and comics', color: '#3c6fb0' },
  ],
};

const square = (x: number, y: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [x, y],
      [x + 0.01, y],
      [x + 0.01, y + 0.01],
      [x, y + 0.01],
      [x, y],
    ],
  ],
});
const shop = (name: string, over: Record<string, unknown> = {}) => ({
  name,
  address: '100 Main St',
  city: 'Riverton',
  postcode: '97000',
  neighborhood: 'Old Mill',
  category: 'tools',
  sources: ['https://www.openstreetmap.org/node/1', 'https://example.com'],
  lat: 45.005,
  lon: -122.995,
  ...over,
});

describe.skipIf(!url)('import and export', () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
  });
  afterAll(async () => close?.());

  it('explains what a setup file is missing', () => {
    expect(checkSetup({ format: 'x' })).toContain('"settings.communityName" is missing.');
    expect(checkSetup(setup)).toEqual([]);
  });

  it('imports a setup file, and importing it again updates instead of duplicating', async () => {
    expect(await importSetup(db, setup)).toEqual({ districts: 2, neighborhoods: 3, categories: 2 });
    await importSetup(db, { ...setup, settings: { ...setup.settings, communityName: 'Riverton City' } });
    const rows = await db.select().from(neighborhoods).where(eq(neighborhoods.slug, 'harbor-heights'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.aliases).toEqual(['Harbor Hill']);
  });

  it('matches boundaries by name or alias', async () => {
    const r = await importBoundaries(db, {
      features: [
        { properties: { name: 'OLD MILL' }, geometry: square(-123, 45) },
        { properties: { name: 'Harbor Hill' }, geometry: square(-122.9, 45) },
        { properties: { name: 'Nowhere' }, geometry: square(-122.8, 45) },
      ],
    });
    expect(r).toEqual({ matched: ['old-mill', 'harbor-heights'], unmatched: ['Nowhere'] });
  });

  it('imports seed shops: two sources listed, one source unconfirmed, the rest skipped', async () => {
    const file = {
      format: 'browse-local-seed/1',
      community: { name: 'Riverton' },
      neighborhoods: [{ name: 'Old Mill' }],
      shops: [
        shop('Mill Hardware'),
        shop('Riverton Books', {
          category: 'books',
          address: '200 Main St',
          sources: ['https://www.openstreetmap.org/node/2'],
        }),
        shop('Mill Hardware', { address: '300 Main St' }), // listed twice in the file
        shop('Corner Café', { address: '400 Main St' }), // not a fit
        shop('Mystery', { category: 'gizmos', address: '500 Main St' }), // missing details
      ],
    };
    expect(await importSeed(db, JSON.stringify(file))).toEqual({
      listed: 1,
      unconfirmed: 1,
      skipped: { duplicate: 1, notFit: 1, incomplete: 1 },
    });
    const [hw] = await db.select().from(shops).where(eq(shops.slug, 'mill-hardware'));
    expect(hw).toMatchObject({ reviewStatus: 'listed', streetNumber: 100, street: 'Main St', source: 'import' });
  });

  it('exports public data without unconfirmed shops', async () => {
    const out = await exportPublic(db);
    expect(out.format).toBe('browse-local-export/1');
    expect(out.settings?.communityName).toBe('Riverton City');
    expect(out.shops.map((s) => s.slug)).toContain('mill-hardware');
    expect(out.shops.map((s) => s.slug)).not.toContain('riverton-books');
    expect(out.neighborhoods.find((n) => n.slug === 'old-mill')?.boundary?.type).toBe('MultiPolygon');
  });
});
