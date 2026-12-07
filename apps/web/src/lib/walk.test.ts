import { describe, expect, it } from 'vitest';
import type { ShopView } from './places.ts';
import { groupByStreet, parseScope, type WalkShop } from './walk.ts';

const shop = (id: string, street: string | null, number: number | null): ShopView => ({
  id,
  slug: id,
  name: id,
  categoryId: 'tools',
  categoryLabel: 'Tools',
  color: '#c0562e',
  glyphs: [],
  claimed: false,
  status: 'open' as const,
  tagline: null,
  photoKey: null,
  kind: null,
  number,
  street,
  place: street ? null : 'By appointment',
  lat: null,
  lon: null,
  hoodSlug: 'old-mill',
});
const toShop = (s: ShopView): WalkShop => ({
  slug: s.slug,
  name: s.name,
  number: s.number,
  address: '',
  hood: '',
  category: '',
  color: '',
  glyphs: [],
  lit: false,
  seed: s.id,
  photo: null,
});

describe('groupByStreet', () => {
  const shops = [
    shop('a', 'Main Street', 300),
    shop('b', 'Main Street', 120),
    shop('c', 'Harbor Avenue', 14),
    shop('d', null, null),
  ];
  it('puts the busiest street first, in house-number order, with no-address shops last', () => {
    const g = groupByStreet(shops, new Set(['Main Street']), toShop, 'No street address');
    expect(g.map((x) => [x.short, x.star, x.shops.map((s) => s.slug)])).toEqual([
      ['Main St', true, ['b', 'a']],
      ['Harbor Ave', false, ['c']],
      ['No street address', false, ['d']],
    ]);
  });
  it('can order streets by name', () => {
    expect(groupByStreet(shops, new Set(), toShop, 'None', 'name').map((x) => x.short)).toEqual([
      'Harbor Ave',
      'Main St',
      'None',
    ]);
  });
});

describe('parseScope', () => {
  it('reads scopes and refuses anything else', () => {
    expect(parseScope('hood:old-mill')).toEqual({ kind: 'hood', slug: 'old-mill' });
    expect(parseScope(null)).toEqual({ kind: 'city' });
    expect(parseScope('hood:../etc')).toBeNull();
    expect(parseScope('shop:x')).toBeNull();
  });
});
