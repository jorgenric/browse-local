import { describe, expect, it } from 'vitest';
import { find, parseFindQuery, PAGE_SIZE } from './find.ts';
import type { IndexedShop } from './search-index.ts';

const shop = (name: string, over: Partial<IndexedShop> = {}): IndexedShop => ({
  id: name,
  slug: name.toLowerCase().replace(/\W+/g, '-'),
  name,
  category: 'tools',
  categoryLabel: 'Tools',
  kinds: ['hardware'],
  kind: 'hardware store',
  categoryIds: ['tools'],
  categoryWords: [],
  categoryWordsAlways: false,
  known: [],
  unexpected: [],
  shelf: [],
  more: [],
  tagline: '',
  site: [],
  hoodSlug: 'old-mill',
  number: 100,
  street: 'Main Street',
  color: '#c0562e',
  ...over,
});
const index = [
  shop('Mill Hardware', { known: ['Paint mixing'] }),
  shop('Dockside Tool Library', { hoodSlug: 'harbor-heights', number: 52, street: 'Harbor Avenue' }),
  shop('Second Chapter Books', {
    category: 'books',
    categoryLabel: 'Books',
    kinds: ['books'],
    kind: 'bookstore',
    categoryIds: ['books'],
    number: 205,
  }),
];
const inDistrict = (d: string) => (d === 'riverside' ? ['old-mill', 'harbor-heights'] : []);
const q = (over: Partial<ReturnType<typeof parseFindQuery>>) => ({
  q: '',
  place: '',
  category: '',
  sort: 'best' as const,
  page: 1,
  ...over,
});

describe('find', () => {
  it('ranks by what shops carry', () => {
    const r = find(index, q({ q: 'paint' }), inDistrict);
    expect(r.results[0]!.entry.name).toBe('Mill Hardware');
    expect(r.results[0]!.reasons[0]).toBe('Known for: Paint mixing');
  });
  it('filters by neighborhood, district and category', () => {
    expect(
      find(index, q({ q: 'drill', place: 'hood:harbor-heights' }), inDistrict).results.map((r) => r.entry.name),
    ).toEqual(['Dockside Tool Library']);
    expect(find(index, q({ place: 'district:riverside' }), inDistrict).total).toBe(3);
    expect(find(index, q({ category: 'books' }), inDistrict).results.map((r) => r.entry.name)).toEqual([
      'Second Chapter Books',
    ]);
  });
  it('lists shops A to Z without a query, or by street', () => {
    expect(find(index, q({}), inDistrict).results.map((r) => r.entry.name)).toEqual([
      'Dockside Tool Library',
      'Mill Hardware',
      'Second Chapter Books',
    ]);
    expect(find(index, q({ sort: 'street' }), inDistrict).results.map((r) => r.entry.name)).toEqual([
      'Dockside Tool Library',
      'Mill Hardware',
      'Second Chapter Books',
    ]);
  });
  it('pages results', () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => shop(`Shop ${String(i).padStart(2, '0')}`));
    const r = find(many, q({ page: 2 }), inDistrict);
    expect([r.page, r.pages, r.results.length, r.total]).toEqual([2, 2, 5, PAGE_SIZE + 5]);
    expect(find(many, q({ page: 99 }), inDistrict).page).toBe(2);
  });
});

describe('parseFindQuery', () => {
  it('reads and cleans the query string', () => {
    expect(parseFindQuery(new URLSearchParams('q=+paint+&in=hood:old-mill&category=tools&sort=name&page=3'))).toEqual({
      q: 'paint',
      place: 'hood:old-mill',
      category: 'tools',
      sort: 'name',
      page: 3,
    });
    expect(parseFindQuery(new URLSearchParams('in=evil;drop&sort=x&page=-4&category=a%20b'))).toEqual({
      q: '',
      place: '',
      category: '',
      sort: 'best',
      page: 1,
    });
  });
});
