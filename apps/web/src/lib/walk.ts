// The street view's data (B-21): shops grouped by street in house-number order, with a sign at the start of each street.
// A district's street view goes neighborhood by neighborhood, then street by street; the city's runs street by street,
// A to Z; a shopping block is one street. Shops without a street address come last. Streets with a shopping block are
// starred (decision 0028). Sent to the browser as compact JSON, loaded when the street view opens (decision 0031).
import { shortStreetName } from '@browse-local/rules';
import type { Places, ShopView } from './places.ts';
import { photoUrl } from './photos.ts';

export interface WalkShop {
  slug: string;
  name: string;
  /** House number, for block markers; null without a street address. */
  number: number | null;
  /** The address line shown under the name. */
  address: string;
  hood: string;
  category: string;
  color: string;
  glyphs: string[];
  lit: boolean;
  seed: string;
  /** The owner's storefront photo, shown in place of the drawing (B-30a). */
  photo: string | null;
}

export interface WalkGroup {
  /** The full street name, or null for shops without a street address. */
  street: string | null;
  short: string;
  /** A neighborhood heading, in district street views. */
  section?: string;
  star: boolean;
  shops: WalkShop[];
}

export interface Walk {
  title: string;
  allLabel: string;
  groups: WalkGroup[];
}

export type WalkScope = { kind: 'city' } | { kind: 'district' | 'hood' | 'block'; slug: string };

export function parseScope(s: string | null): WalkScope | null {
  if (!s || s === 'city') return { kind: 'city' };
  const m = s.match(/^(district|hood|block):([a-z0-9-]+)$/);
  return m ? { kind: m[1] as 'district' | 'hood' | 'block', slug: m[2]! } : null;
}

function toWalkShop(s: ShopView, hoodName: (slug: string | null) => string, noAddress: string): WalkShop {
  return {
    slug: s.slug,
    name: s.name,
    number: s.number,
    address: s.number != null && s.street ? `${s.number} ${shortStreetName(s.street)}` : (s.place ?? noAddress),
    hood: hoodName(s.hoodSlug),
    category: s.categoryLabel,
    color: s.color,
    glyphs: s.glyphs,
    lit: s.claimed,
    seed: s.id,
    photo: s.photoKey ? photoUrl(s.photoKey, 480) : null,
  };
}

/** Groups shops by street, busiest street first, in house-number order; shops without an address last. */
export function groupByStreet(
  shops: ShopView[],
  starred: Set<string>,
  toShop: (s: ShopView) => WalkShop,
  elsewhere: string,
  order: 'busiest' | 'name' = 'busiest',
): WalkGroup[] {
  const by = new Map<string, ShopView[]>();
  const none: ShopView[] = [];
  for (const s of shops) {
    if (s.street && s.number != null) by.set(s.street, [...(by.get(s.street) ?? []), s]);
    else none.push(s);
  }
  const groups: WalkGroup[] = [...by].map(([street, list]) => ({
    street,
    short: shortStreetName(street),
    star: starred.has(street),
    shops: list.sort((a, b) => a.number! - b.number!).map(toShop),
  }));
  groups.sort((a, b) =>
    order === 'name'
      ? a.short.localeCompare(b.short, undefined, { numeric: true })
      : b.shops.length - a.shops.length || a.short.localeCompare(b.short),
  );
  if (none.length)
    groups.push({
      street: null,
      short: elsewhere,
      star: false,
      shops: none.sort((a, b) => a.name.localeCompare(b.name)).map(toShop),
    });
  return groups;
}

export function buildWalk(
  places: Places,
  scope: WalkScope,
  text: { all: (place: string) => string; elsewhere: string; noAddress: string },
): Walk | null {
  const hoodName = (slug: string | null) => places.hoods.find((h) => h.slug === slug)?.name ?? '';
  const toShop = (s: ShopView) => toWalkShop(s, hoodName, text.noAddress);
  // A street is starred where some of these shops are on one of its shopping blocks.
  const starredFor = (shops: ShopView[]) => {
    const ids = new Set(shops.map((s) => s.id));
    return new Set(places.blocks.filter((b) => b.shops.some((s) => ids.has(s.id))).map((b) => b.street));
  };
  if (scope.kind === 'city') {
    return {
      title: places.communityName,
      allLabel: text.all(places.communityName),
      groups: groupByStreet(places.shops, starredFor(places.shops), toShop, text.elsewhere, 'name'),
    };
  }
  if (scope.kind === 'hood') {
    const h = places.hoods.find((x) => x.slug === scope.slug);
    return h
      ? {
          title: h.name,
          allLabel: text.all(h.name),
          groups: groupByStreet(h.shops, starredFor(h.shops), toShop, text.elsewhere),
        }
      : null;
  }
  if (scope.kind === 'block') {
    const b = places.blocks.find((x) => x.slug === scope.slug);
    return b
      ? {
          title: b.name,
          allLabel: b.short,
          groups: [{ street: b.street, short: b.short, star: true, shops: b.shops.map(toShop) }],
        }
      : null;
  }
  const d = places.districts.find((x) => x.slug === scope.slug);
  if (!d) return null;
  const groups = d.hoods
    .filter((h) => h.shops.length)
    .flatMap((h) =>
      groupByStreet(h.shops, starredFor(h.shops), toShop, text.elsewhere).map((g) => ({ ...g, section: h.name })),
    );
  return { title: d.name, allLabel: text.all(d.name), groups };
}
