import { describe, expect, it } from 'vitest';
import { exampleWords, search, tokens, type IndexEntry } from './search.ts';
import { resolveCategory } from './categories.ts';

const entry = (over: Partial<IndexEntry>): IndexEntry => ({
  slug: over.name?.toLowerCase().replace(/\W+/g, '-') ?? 'x',
  name: 'Shop',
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
  ...over,
});

const hardware = entry({
  name: 'Parkrose Hardware',
  known: ['Paint mixing', 'Keys cut while you wait'],
  unexpected: ['Canning supplies'],
});
const plainHardware = entry({ name: 'Corner Hardware' });
const grocery = entry({
  name: 'Namaste Indian Bazaar',
  category: 'food',
  categoryLabel: 'Pantry',
  kinds: ['supermarket'],
  kind: 'grocery',
  categoryIds: ['food'],
  known: ['Whole spices'],
});
const clothes = entry({
  name: 'Rock & Rose',
  category: 'style',
  categoryLabel: 'Clothing',
  kinds: ['clothes'],
  kind: 'clothing store',
  categoryIds: ['style'],
});
const games = entry({
  name: 'Guardian Games',
  category: 'kids',
  categoryLabel: 'Kids & play',
  kinds: ['games'],
  kind: 'game store',
  categoryIds: ['kids'],
});
const lumber = entry({ name: 'Mr. Plywood', kinds: ['trade'], kind: 'building supplier' });
const index = [hardware, plainHardware, grocery, clothes, games, lumber];

describe('search', () => {
  it("ranks a shop's own words above what its category suggests", () => {
    const r = search(index, 'canning jars');
    expect(r[0]!.entry.name).toBe('Parkrose Hardware');
    expect(r[0]!.reasons[0]).toBe('Also has: Canning supplies');
    expect(r.some((x) => x.entry.name === 'Corner Hardware')).toBe(true);
  });

  it('explains category guesses plainly', () => {
    const r = search([plainHardware], 'drill');
    expect(r[0]!.reasons).toEqual(['Hardware stores often carry drill']);
  });

  it('never counts a name as evidence of stock', () => {
    expect(search(index, 'rose bush').every((x) => x.entry.name !== 'Rock & Rose' || x.nameOnly)).toBe(true);
  });

  it('falls back to names, labeled, only when nothing matches on stock', () => {
    const r = search(index, 'rocks');
    expect(r.map((x) => [x.entry.name, x.nameOnly])).toEqual([['Rock & Rose', true]]);
  });

  it('keeps two-word products together', () => {
    const r = search(index, 'board game');
    expect(r[0]!.entry.name).toBe('Guardian Games');
    expect(r.some((x) => x.entry.name === 'Mr. Plywood')).toBe(false); // "board" alone would mean lumber
  });

  it('uses category ids in the vocabulary', () => {
    const r = search(index, 'lentils');
    expect(r[0]!.entry.name).toBe('Namaste Indian Bazaar');
  });

  it('uses category examples only when results are thin, unless admins added the category', () => {
    const yarn = entry({
      name: 'Yarn Place',
      category: 'fiber',
      categoryLabel: 'Fiber arts',
      kinds: ['wool'],
      kind: 'yarn shop',
      categoryIds: ['fiber'],
      categoryWords: ['loom'],
      categoryWordsAlways: true,
    });
    expect(search([yarn], 'loom')[0]!.reasons[0]).toBe('In the Fiber arts category (loom)');
    const covered = entry({ name: 'Covered', categoryWords: ['widget'] });
    expect(search([covered], 'widget')[0]!.reasons[0]).toBe('In the Tools category (widget)'); // fewer than 10 results, so examples count
  });

  it('returns nothing for empty or stop-word-only queries', () => {
    expect(search(index, '')).toEqual([]);
    expect(search(index, 'where can I buy')).toEqual([]);
  });
});

describe('words', () => {
  it('stems plurals and -ing forms, but not words that mean something else', () => {
    expect(tokens('Knitting supplies')).toEqual(['knit', 'supply']);
    expect(tokens('fishing boxes')).toEqual(['fishing', 'box']);
  });
  it('splits category examples', () => {
    expect(exampleWords('yarn, fabric and notions')).toEqual(['yarn', 'fabric', 'notions']);
  });
});

describe('resolveCategory', () => {
  const cats = [{ id: 'food', label: 'Pantry', aliases: ['groceries'] }];
  it('resolves ids, labels and aliases in any case', () => {
    expect(resolveCategory('food', cats)).toBe('food');
    expect(resolveCategory('pantry', cats)).toBe('food');
    expect(resolveCategory('Groceries', cats)).toBe('food');
    expect(resolveCategory('gizmos', cats)).toBeNull();
    expect(resolveCategory(null, cats)).toBeNull();
  });
});
