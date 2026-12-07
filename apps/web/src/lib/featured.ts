// Featured places' signals (decision 0028): for each neighborhood and shopping block, its number of shops, shops added
// and owner updates in the last 30 days, and its shops' likes on the leveling-off curve. The browser scores and picks
// from these on every visit, so cached pages still vary. Refreshed every few minutes.
import { likes, ownerUpdates, shops } from '@browse-local/db';
import { likeWeight, type PlaceSignals } from '@browse-local/rules';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { getDb } from './db.ts';
import { getPlaces, type ShopView } from './places.ts';
import { urls } from './urls.ts';

export interface FeaturedPlace {
  key: string;
  kind: 'hood' | 'block';
  name: string;
  url: string;
  blurb: string;
  categories: Array<{ label: string; color: string }>;
  districtSlug: string | null;
  signals: PlaceSignals;
}

const TTL_MS = 5 * 60_000;
let cached: { at: number; value: FeaturedPlace[] } | null = null;

const topCategories = (list: ShopView[]) =>
  [
    ...list.reduce(
      (m, s) => m.set(s.categoryLabel, { color: s.color, n: (m.get(s.categoryLabel)?.n ?? 0) + 1 }),
      new Map<string, { color: string; n: number }>(),
    ),
  ]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 3)
    .map(([label, v]) => ({ label, color: v.color }));

export async function getFeaturedPlaces(): Promise<FeaturedPlace[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const db = getDb();
  const places = await getPlaces();
  if (!db || !places) return [];
  const since = new Date(Date.now() - 30 * 864e5);
  const added = new Set(
    (
      await db
        .select({ id: shops.id })
        .from(shops)
        .where(and(eq(shops.reviewStatus, 'listed'), gte(shops.createdAt, since)))
    ).map((r) => r.id),
  );
  const updates = new Map(
    (
      await db
        .select({ id: ownerUpdates.shopId, n: count() })
        .from(ownerUpdates)
        .where(and(eq(ownerUpdates.hidden, false), gte(ownerUpdates.createdAt, since)))
        .groupBy(ownerUpdates.shopId)
    ).map((r) => [r.id, r.n]),
  );
  const likeCounts = new Map(
    (
      await db
        .select({ id: likes.shopId, n: sql<number>`count(*)::int` })
        .from(likes)
        .groupBy(likes.shopId)
    ).map((r) => [r.id, r.n]),
  );
  const signals = (list: ShopView[]): PlaceSignals => ({
    shopCount: list.length,
    recentAdds: list.filter((s) => added.has(s.id)).length,
    recentUpdates: list.reduce((n, s) => n + (updates.get(s.id) ?? 0), 0),
    likeWeights: list.reduce((n, s) => n + likeWeight(likeCounts.get(s.id) ?? 0), 0),
  });
  const u = urls(places);
  const value: FeaturedPlace[] = [
    ...(places.shows('neighborhood') ? places.hoods.filter((h) => h.shops.length) : []).map((h) => ({
      key: `hood:${h.slug}`,
      kind: 'hood' as const,
      name: h.name,
      url: u.hood(h.slug),
      blurb: h.intro ?? '',
      categories: topCategories(h.shops),
      districtSlug: h.districtSlug,
      signals: signals(h.shops),
    })),
    ...places.blocks.map((b) => ({
      key: `block:${b.slug}`,
      kind: 'block' as const,
      name: b.name,
      url: u.block(b.slug),
      blurb: b.blurb,
      categories: topCategories(b.shops),
      districtSlug: places.hoods.find((h) => h.slug === b.hoodSlugs[0])?.districtSlug ?? null,
      signals: signals(b.shops),
    })),
  ];
  cached = { at: Date.now(), value };
  return value;
}
