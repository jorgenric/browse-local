import { describe, expect, it } from 'vitest';
import { pagesFor } from './cache.ts';
import type { Places } from './places.ts';

const shop = (slug: string, hoodSlug: string) => ({
  id: slug,
  slug,
  name: slug,
  categoryId: 'tools',
  categoryLabel: 'Tools',
  color: '#000',
  glyphs: [],
  claimed: false,
  status: 'open' as const,
  tagline: null,
  photoKey: null,
  kind: null,
  number: 1,
  street: 'Main Street',
  place: null,
  lat: null,
  lon: null,
  hoodSlug,
});
const places = {
  communityName: 'Riverton',
  root: { level: 'city', city: 'riverton', showDistricts: true },
  districts: [
    {
      slug: 'riverside',
      name: 'Riverside',
      named: true,
      officialName: null,
      intro: null,
      coverageNote: null,
      hoods: [],
      shops: [],
    },
  ],
  hoods: [
    {
      id: 'h',
      slug: 'old-mill',
      name: 'Old Mill',
      districtSlug: 'riverside',
      aliases: [],
      intro: null,
      boundary: null,
      shops: [],
    },
  ],
  blocks: [
    {
      slug: 'main-st-100',
      name: 'Main',
      short: 'Main',
      street: 'Main Street',
      from: 100,
      to: 699,
      blurb: '',
      named: false,
      shops: [shop('mill-hardware', 'old-mill')],
      hoodSlugs: ['old-mill'],
    },
  ],
  shops: [shop('mill-hardware', 'old-mill'), shop('other', 'old-mill')],
  shows: () => true,
} as unknown as Places;

describe('pagesFor', () => {
  it('clears a shop’s page, its places up the tree, and its shopping blocks', () => {
    expect(pagesFor({ kind: 'shop', slug: 'mill-hardware' }, places).sort()).toEqual(
      [
        '/',
        '/api/featured',
        '/riverside/',
        '/riverside/old-mill/',
        '/search/',
        '/shop/mill-hardware/',
        '/shop/mill-hardware/poster/',
        '/sitemap.xml',
        '/streets/main-st-100/',
      ].sort(),
    );
  });
  it('leaves blocks the shop isn’t on alone', () => {
    expect(pagesFor({ kind: 'shop', slug: 'other' }, places)).not.toContain('/streets/main-st-100/');
  });
  it('clears everything for place and settings changes', () => {
    expect(pagesFor({ kind: 'settings' }, places)).toEqual(['/*']);
  });
});
