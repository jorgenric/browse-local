import { describe, expect, it } from 'vitest';
import {
  isAnotherLocation,
  normAddress,
  parseSeed,
  screenShops,
  siteKey,
  type SeedFile,
  type SeedShop,
} from './seed.ts';

const CATS = ['tools', 'plants', 'food', 'books', 'music'];
const shop = (over: Partial<SeedShop>): SeedShop => ({
  name: 'Test Shop',
  address: '100 SE Main St',
  city: 'Portland',
  postcode: '97214',
  neighborhood: 'Buckman',
  category: 'tools',
  sources: ['https://www.openstreetmap.org/node/1', 'https://testshop.example'],
  ...over,
});
const file = (shops: SeedShop[]): SeedFile => ({
  format: 'browse-local-seed/1',
  community: { name: 'Portland' },
  neighborhoods: [{ name: 'Buckman' }],
  shops,
});

describe('parseSeed', () => {
  it('accepts a file wrapped in a code fence', () => {
    const text = '```json\n' + JSON.stringify(file([])) + '\n```';
    expect(parseSeed(text).file?.community.name).toBe('Portland');
  });
  it('explains what is wrong', () => {
    expect(parseSeed('{"format":"x"}').errors).toEqual([
      '"format" should be "browse-local-seed/1".',
      '"community.name" is missing.',
      '"neighborhoods" should be a list.',
      '"shops" should be a list.',
    ]);
    expect(parseSeed('not json').errors[0]).toMatch(/^Not valid JSON/);
  });
});

describe('screenShops', () => {
  it('marks a complete, sourced shop ready', () => {
    const [s] = screenShops(file([shop({})]), [], CATS, []);
    expect(s!.status).toBe('ready');
    expect(s!.issues).toEqual([]);
  });

  it('needs a known neighborhood, a category id and a source', () => {
    const [s] = screenShops(file([shop({ neighborhood: 'Atlantis', category: 'gizmos', sources: [] })]), [], CATS, []);
    expect(s!.status).toBe('incomplete');
    expect(s!.issues).toEqual([
      'Neighborhood "Atlantis" isn\'t in the file or the current list',
      'Category "gizmos" isn\'t one of the category ids',
      'No sources',
    ]);
  });

  it('flags services, restaurants, project work and restricted goods, including accented words', () => {
    const names = [
      'Posies Bakery & Café',
      'Kenton Station Bar',
      'Main St Barber',
      'Granite Countertops Co',
      'Green Leaf Dispensary',
    ];
    const res = screenShops(file(names.map((name, i) => shop({ name, address: `${i} Elm St` }))), [], CATS, []);
    expect(res.map((r) => r.status)).toEqual(['not-fit', 'not-fit', 'not-fit', 'not-fit', 'not-fit']);
  });

  it("doesn't flag words that merely contain a flagged word", () => {
    const res = screenShops(
      file([
        shop({ name: 'Barbara’s Books', category: 'books' }),
        shop({ name: 'Spade & Barrow Garden', category: 'plants', address: '2 Elm St' }),
      ]),
      [],
      CATS,
      [],
    );
    expect(res.map((r) => r.status)).toEqual(['ready', 'ready']);
  });

  it('finds duplicates by name, by spelled-out address and by website', () => {
    const existing = [
      { name: 'Pistils', address: '3811 North Mississippi Avenue', website: 'https://pistilsnursery.com/' },
      { name: 'Joe Bike', address: '2039 SE César E. Chávez Blvd', website: null },
    ];
    const res = screenShops(
      file([
        shop({ name: 'Pistils Nursery', address: '3811 N Mississippi Ave', category: 'plants' }),
        shop({
          name: 'Pistils Garden Shop',
          address: '99 Other St',
          website: 'https://www.pistilsnursery.com/shop',
          category: 'plants',
        }),
        shop({ name: 'The Joe Bike', address: '1 New St' }),
      ]),
      [],
      CATS,
      existing,
    );
    expect(res.map((r) => [r.status, r.duplicateOf])).toEqual([
      ['duplicate', 'Pistils'],
      ['duplicate', 'Pistils'],
      ['duplicate', 'Joe Bike'],
    ]);
  });

  it('catches a shop listed twice in the same import', () => {
    const res = screenShops(file([shop({}), shop({ address: '200 SE Main St' })]), [], CATS, []);
    expect(res[1]!.issues).toContain('Listed twice in the import');
  });

  it('notes missing address parts without blocking the import', () => {
    const [s] = screenShops(file([shop({ postcode: undefined })]), [], CATS, []);
    expect(s!.status).toBe('ready');
    expect(s!.issues).toEqual(['Address has no city or postcode']);
  });
});

describe('another location of a listed shop', () => {
  const existing = [{ name: 'Tender Loving Empire', address: '3541 SE Hawthorne Blvd', website: null }];
  it('counts a same-name shop at a different address', () => {
    const [s] = screenShops(
      file([shop({ name: 'Tender Loving Empire', address: '412 SW 10th Ave' })]),
      [],
      CATS,
      existing,
    );
    expect(
      isAnotherLocation(
        s!,
        existing.map((e) => e.address),
      ),
    ).toBe(true);
  });
  it("doesn't count the same address spelled differently", () => {
    const [s] = screenShops(
      file([shop({ name: 'Tender Loving Empire', address: '3541 Southeast Hawthorne Boulevard' })]),
      [],
      CATS,
      existing,
    );
    expect(
      isAnotherLocation(
        s!,
        existing.map((e) => e.address),
      ),
    ).toBe(false);
  });
});

describe('helpers', () => {
  it('normalizes addresses', () => {
    expect(normAddress('3811 North Mississippi Avenue')).toBe('3811 n mississippi ave');
    expect(normAddress('10625 N.E. Sandy Blvd.')).toBe(normAddress('10625 NE Sandy Boulevard'));
  });
  it('keys websites by host', () => {
    expect(siteKey('https://www.example.com/shop?x=1')).toBe('example.com');
    expect(siteKey('not a url')).toBe('');
    expect(siteKey(undefined)).toBe('');
  });
});
