import { describe, expect, it } from 'vitest';
import {
  blockSlug,
  browseRoot,
  findShoppingBlocks,
  levelShown,
  pointInBoundary,
  shortStreetName,
  type BlockShop,
  type NavTree,
} from './places.ts';

const d = (slug: string, hoods: string[], named = true) => ({ slug, named, hoods });

describe('where shoppers start', () => {
  const cases: [string, NavTree, Partial<ReturnType<typeof browseRoot>>, Record<string, boolean>][] = [
    [
      'several districts',
      { city: 'portland', districts: [d('se', ['a', 'b']), d('ne', ['c'])], streets: ['stark'] },
      { level: 'city', showDistricts: true },
      { city: true, district: true, neighborhood: true, street: true },
    ],
    [
      'no districts',
      { city: 'bend', districts: [d('neighborhoods', ['a', 'b', 'c'], false)], streets: [] },
      { level: 'city', showDistricts: false },
      { city: true, district: false, neighborhood: true },
    ],
    [
      'one district',
      { city: 'portland', districts: [d('east', ['a', 'b'])], streets: [] },
      { level: 'district', district: 'east' },
      { city: false, district: true, neighborhood: true },
    ],
    [
      'one neighborhood',
      { city: 'portland', districts: [d('se', ['montavilla'])], streets: ['stark'] },
      { level: 'neighborhood', hood: 'montavilla' },
      { city: false, district: false, neighborhood: true, street: true },
    ],
    [
      'only one street',
      { city: 'portland', districts: [], streets: ['se-stark'] },
      { level: 'street', street: 'se-stark' },
      { city: false, district: false, neighborhood: false, street: true },
    ],
    [
      'empty districts ignored',
      { city: 'portland', districts: [d('se', ['a', 'b']), d('nw', [])], streets: [] },
      { level: 'district', district: 'se' },
      { city: false, district: true },
    ],
  ];
  for (const [name, tree, want, shown] of cases) {
    it(name, () => {
      const root = browseRoot(tree);
      expect(root).toMatchObject(want);
      for (const [level, v] of Object.entries(shown)) expect(levelShown(root, level as 'city')).toBe(v);
    });
  }
});

describe('shopping blocks', () => {
  const on = (street: string, numbers: number[], hood = 'Montavilla', label = 'Vintage'): BlockShop[] =>
    numbers.map((n, i) => ({ id: `${street}-${n}-${i}`, street, number: n, neighborhood: hood, categoryLabel: label }));

  it('finds the busiest ten-block stretch with five or more shops', () => {
    const shops = [
      ...on('Southeast Stark Street', [7609, 7700, 7828, 7901, 8040, 8215]),
      ...on('Southeast Stark Street', [12000]),
    ];
    const [b] = findShoppingBlocks(shops);
    expect(b).toMatchObject({
      slug: 'se-stark-st-7600',
      short: 'SE Stark St',
      from: 7600,
      to: 8299,
      name: 'SE Stark St, 7600–8200 blocks',
    });
    expect(b!.shopIds).toHaveLength(6);
    expect(b!.blurb).toBe('6 independent shops within about ten blocks, mostly vintage.');
  });

  it('needs at least five shops', () => {
    expect(findShoppingBlocks(on('North Lombard Street', [8400, 8500, 8600, 8700]))).toEqual([]);
  });

  it('leaves stretches that overlap a named block to it, and skips hidden ones', () => {
    const shops = on('Southeast Stark Street', [7609, 7700, 7828, 7901, 8040]);
    expect(findShoppingBlocks(shops, [{ street: 'Southeast Stark Street', from: 7600, to: 8399 }])).toEqual([]);
    expect(findShoppingBlocks(shops, [], ['se-stark-st-7600'])).toEqual([]);
  });

  it('lists neighborhoods along it, most shops first', () => {
    const shops = [
      ...on('Northeast Sandy Boulevard', [6000, 6100, 6200], 'Rose City Park'),
      ...on('Northeast Sandy Boulevard', [6300, 6400], 'Roseway'),
    ];
    expect(findShoppingBlocks(shops)[0]!.neighborhoods).toEqual(['Rose City Park', 'Roseway']);
  });

  it('abbreviates street names', () => {
    expect(shortStreetName('Northwest 23rd Avenue')).toBe('NW 23rd Ave');
    expect(shortStreetName('West Burnside Street')).toBe('W Burnside St');
    expect(blockSlug('Southwest Capitol Highway', 7700)).toBe('sw-capitol-highway-7700');
  });
});

describe('pointInBoundary', () => {
  const square = {
    type: 'Polygon' as const,
    coordinates: [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  };
  it('respects holes', () => {
    expect(pointInBoundary(2, 2, square)).toBe(true);
    expect(pointInBoundary(5, 5, square)).toBe(false);
    expect(pointInBoundary(12, 2, square)).toBe(false);
  });
  it('handles multipolygons', () => {
    const multi = {
      type: 'MultiPolygon' as const,
      coordinates: [
        square.coordinates,
        [
          [
            [20, 20],
            [30, 20],
            [30, 30],
            [20, 30],
            [20, 20],
          ],
        ],
      ],
    };
    expect(pointInBoundary(25, 25, multi)).toBe(true);
  });
});
