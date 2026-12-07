// The search index (B-23; decisions 0027 and 0036): every listed shop with what its owner says it carries, its
// featured items and its category's examples, ranked by the rules package's "what we carry" search. Built on the
// server and cached briefly; at city size, ranking in memory is fast. A larger instance can put Postgres full-text
// search in front as a first pass.
import { categories, featuredItems, shopContent, shops } from '@browse-local/db';
import { DEFAULT_CATEGORY_KINDS, KIND, exampleWords, type IndexEntry } from '@browse-local/rules';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from './db.ts';
import { getPlaces } from './places.ts';
import { isLive } from './content-review.ts';

// Plain words → map kind ("hardware store" → "hardware"), from the rules package's own table.
const KIND_BY_WORDS = new Map(Object.entries(KIND).map(([osm, words]) => [words, osm]));

/** A shop's map kinds: from its plain-words kind, then its category's representative kind. */
export function kindsFor(kindWords: string | null, categoryId: string): string[] {
  const own = kindWords ? KIND_BY_WORDS.get(kindWords.toLowerCase()) : undefined;
  const fromCategory = DEFAULT_CATEGORY_KINDS[categoryId]?.[0];
  return [...new Set([own, fromCategory].filter((k): k is string => !!k))];
}

export interface IndexedShop extends IndexEntry {
  id: string;
  hoodSlug: string | null;
  number: number | null;
  street: string | null;
  color: string;
}

const TTL_MS = 30_000;
let cached: { at: number; value: IndexedShop[] } | null = null;

/** Forget the cached index, after an owner publishes or a shop changes. */
export const clearSearchIndex = (): void => {
  cached = null;
};

export async function getSearchIndex(): Promise<IndexedShop[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({ shop: shops, category: categories, content: shopContent })
    .from(shops)
    .innerJoin(categories, eq(categories.id, shops.categoryId))
    .leftJoin(shopContent, eq(shopContent.shopId, shops.id))
    .where(and(eq(shops.reviewStatus, 'listed'), ne(shops.pageStatus, 'hidden')));
  const items = await db
    .select({ shopId: featuredItems.shopId, title: featuredItems.title, caption: featuredItems.caption })
    .from(featuredItems);
  const places = await getPlaces();
  const hoodOf = new Map((places?.shops ?? []).map((s) => [s.id, s.hoodSlug]));
  const value: IndexedShop[] = rows.map(({ shop, category, content: stored }) => {
    // Only what the owner has published counts (B-30a); a builder draft never reaches search.
    const content = isLive(stored) ? stored : null;
    return {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      category: category.id,
      categoryLabel: category.label,
      kinds: kindsFor(shop.kind, category.id),
      kind: shop.kind ?? category.label.toLowerCase(),
      categoryIds: [category.id],
      categoryWords: [...category.examples, ...exampleWords(category.carries)],
      categoryWordsAlways: category.addedByAdmins,
      known: content?.knownFor ?? [],
      unexpected: content?.unexpected ?? [],
      shelf: items.filter((i) => i.shopId === shop.id).flatMap((i) => [i.title, i.caption ?? ''].filter(Boolean)),
      more: content?.moreItems ?? [],
      tagline: content?.tagline ?? '',
      site: [],
      hoodSlug: hoodOf.get(shop.id) ?? null,
      number: shop.streetNumber,
      street: shop.street,
      color: category.color,
    };
  });
  cached = { at: Date.now(), value };
  return value;
}
