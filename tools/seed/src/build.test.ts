import { parseSeed, screenShops } from '@browse-local/rules';
import { describe, expect, it } from 'vitest';
import { boundariesForSetup, buildShops, toSeedFiles, type OsmElement } from './build.ts';
import { checkConfig, type SeedConfig } from './config.ts';
import { extractFacts, osmHours } from './enrich.ts';
import type { FeatureCollection } from './geo.ts';

const square = (x: number, y: number, props: Record<string, unknown>) => ({
  type: 'Feature' as const,
  properties: props,
  geometry: {
    type: 'Polygon' as const,
    coordinates: [
      [
        [x, y],
        [x + 0.01, y],
        [x + 0.01, y + 0.01],
        [x, y + 0.01],
        [x, y],
      ],
    ],
  },
});

const boundaries: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    square(-123, 45, { NAME: 'OLD MILL', DIST: 'RS' }),
    square(-122.99, 45, { NAME: 'HARBOR HILL', DIST: 'RS' }),
    square(-122.98, 45, { NAME: 'MARKET SQUARE', DIST: 'UP' }),
    square(-122.97, 45, { NAME: 'FAR AWAY', DIST: 'XX' }),
  ],
};

const config: SeedConfig = {
  community: { name: 'Riverton', region: 'Oregon', regionCode: 'OR', city: 'Riverton' },
  boundaries: {
    url: 'https://example.org/b',
    nameField: 'NAME',
    districtField: 'DIST',
    districtNames: { RS: 'Riverside', UP: 'Uptown' },
    source: 'https://example.org/b',
    titleCase: true,
  },
  area: ['OLD MILL', 'HARBOR HILL', 'MARKET SQUARE'],
  registry: { name: 'the state business registry', url: 'https://registry.example.org' },
};

const at = (lon: number, lat: number) => ({ lon, lat });
const osm: OsmElement[] = [
  {
    type: 'node',
    id: 1,
    ...at(-122.995, 45.005),
    tags: {
      name: 'Mill Hardware',
      shop: 'hardware',
      'addr:housenumber': '100',
      'addr:street': 'Main St',
      website: 'https://millhardware.example.org',
    },
  },
  { type: 'way', id: 2, center: at(-122.9951, 45.0051), tags: { name: 'Mill Hardware', shop: 'hardware' } }, // the same shop mapped twice
  { type: 'node', id: 3, ...at(-122.985, 45.005), tags: { name: 'Big Box Books', shop: 'books', brand: 'Big Box' } }, // a chain
  { type: 'node', id: 4, ...at(-122.975, 45.005), tags: { name: 'Market Pottery', craft: 'pottery' } }, // review
  { type: 'node', id: 5, ...at(-122.965, 45.005), tags: { name: 'Far Away Toys', shop: 'toys' } }, // outside the area
  { type: 'node', id: 6, ...at(-122.996, 45.006), tags: { name: 'Stale Shop', shop: 'gift' } }, // dropped by hand
  { type: 'node', id: 7, ...at(-122.996, 45.004), tags: { shop: 'books' } }, // no name
  { type: 'node', id: 8, ...at(-122.994, 45.004), tags: { name: 'Corner Smoke Shop', shop: 'tobacco' } }, // doesn't fit
];

describe('seed config', () => {
  it('says what a config is missing', () => {
    expect(checkConfig({})).toContain('"community.name" is missing.');
    expect(checkConfig(config)).toEqual([]);
  });
});

describe('build', () => {
  const shops = buildShops({
    config,
    boundaries,
    osm,
    enrichment: { 'osm-node-1': { status: 'ok', phone: '(541) 555-0120', openingHours: 'Mo-Sa 08:00-18:00' } },
    overrides: { 'osm-node-6': { drop: true } },
  });

  it('places, classifies, de-duplicates and fills in shops', () => {
    expect(shops.map((s) => s.id).sort()).toEqual([
      'osm-node-1',
      'osm-node-3',
      'osm-node-4',
      'osm-node-7',
      'osm-node-8',
    ]);
    const hw = shops.find((s) => s.id === 'osm-node-1')!;
    expect(hw).toMatchObject({
      fit: 'core',
      neighborhood: 'Old Mill',
      district: 'Riverside',
      address: '100 Main St',
      phone: '(541) 555-0120',
      websiteReached: true,
    });
    expect(shops.find((s) => s.id === 'osm-node-3')).toMatchObject({ fit: 'out', chain: true });
    expect(shops.find((s) => s.id === 'osm-node-4')).toMatchObject({
      fit: 'review',
      neighborhood: 'Market Square',
      district: 'Uptown',
    });
  });

  it('writes one seed file per district, that the import screens as ready', () => {
    const files = toSeedFiles(config, boundaries, shops);
    expect(files.map((f) => f.name).sort()).toEqual(['riverside.json', 'uptown.json']);
    const riverside = files.find((f) => f.name === 'riverside.json')!.file;
    expect(riverside.neighborhoods.map((n) => n.name)).toEqual(['Harbor Hill', 'Old Mill']);
    expect(riverside.shops).toHaveLength(1); // no chains, nameless places or tobacco shops
    expect(riverside.shops[0]).toMatchObject({
      name: 'Mill Hardware',
      confidence: 'high',
      city: 'Riverton',
      region: 'OR',
      kind: 'hardware store',
    });
    expect(riverside.shops[0]!.sources).toEqual([
      'https://www.openstreetmap.org/node/1',
      'https://millhardware.example.org',
    ]);
    expect(riverside.community.notes).toContain('registry.example.org');
    const uptown = files.find((f) => f.name === 'uptown.json')!.file;
    expect(uptown.shops[0]).toMatchObject({ name: 'Market Pottery', confidence: 'low' });
    for (const { file } of files) {
      const { file: parsed, errors } = parseSeed(JSON.stringify(file));
      expect(errors).toEqual([]);
      const screened = screenShops(
        parsed!,
        file.neighborhoods.map((n) => n.name.toLowerCase().replace(/\s+/g, '-')),
        ['tools', 'books', 'crafts'],
        [],
      );
      expect(screened.every((s) => s.status === 'ready')).toBe(true);
    }
  });

  it("writes the area's boundaries with plain names for the setup command", () => {
    const b = boundariesForSetup(config, boundaries);
    expect(b.features.map((f) => f.properties.name)).toEqual(['Old Mill', 'Harbor Hill', 'Market Square']);
  });
});

describe('website facts', () => {
  it('reads structured data, phone links and hours', () => {
    const html = `<script type="application/ld+json">{"@type":"Store","telephone":"+1 541-555-0142","address":{"streetAddress":"412 Harbor St"},
      "openingHoursSpecification":[{"dayOfWeek":["Monday","Tuesday","Wednesday"],"opens":"10:00","closes":"18:00"},{"dayOfWeek":"https://schema.org/Sunday","opens":"00:00","closes":"00:00"}]}</script>
      <a href="/contact">Contact us</a>`;
    expect(extractFacts(html)).toMatchObject({
      phone: '(541) 555-0142',
      address: '412 Harbor St',
      openingHours: 'Mo-We 10:00-18:00; Su off',
      morePage: '/contact',
    });
    expect(extractFacts('<p>Call 541.555.0199</p>', ['541']).phone).toBe('(541) 555-0199');
    expect(extractFacts('<p>Call 541.555.0199</p>').phone).toBeUndefined();
  });
  it('turns opening hours into the shared format', () => {
    expect(osmHours({ dayOfWeek: ['Friday', 'Saturday'], opens: '09:00:00', closes: '17:30:00' })).toBe(
      'Fr-Sa 09:00-17:30',
    );
  });
});
