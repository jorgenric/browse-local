// Collections (decision 0028): curated themes, each with the shops in a place that fit its categories. A collection
// shows where at least three eligible shops fit; eligible means claimed (decision 0002) unless the region's settings say otherwise, and closed or hidden shops are
// never listed. City-wide collections can show anywhere; a neighborhood's only there and in its district.
import { collectionCategories, collections } from '@browse-local/db';
import { eq } from 'drizzle-orm';
import { getDb } from './db.ts';
import { getSettings } from './settings.ts';
import type { ShopView } from './places.ts';

export const MIN_MEMBERS = 3;
export interface CollectionView {
  slug: string;
  title: string;
  note: string | null;
  members: ShopView[];
}

export async function collectionsFor(
  shops: ShopView[],
  hoodSlugs: string[] | null,
  hoodIdBySlug: Map<string, string>,
): Promise<CollectionView[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(collections).where(eq(collections.live, true));
  const cats = await db.select().from(collectionCategories);
  // A region can let unclaimed shops in too, through governance (C-18).
  const { regionSettings } = await getSettings();
  const eligible = regionSettings.collectionsIncludeUnclaimed ? shops : shops.filter((s) => s.claimed);
  const allowedHoodIds = hoodSlugs ? new Set(hoodSlugs.map((h) => hoodIdBySlug.get(h))) : null;
  return rows
    .filter((c) => !c.neighborhoodId || !allowedHoodIds || allowedHoodIds.has(c.neighborhoodId))
    .map((c) => {
      const ids = new Set(cats.filter((x) => x.collectionId === c.id).map((x) => x.categoryId));
      return { slug: c.slug, title: c.title, note: c.note, members: eligible.filter((s) => ids.has(s.categoryId)) };
    })
    .filter((c) => c.members.length >= MIN_MEMBERS);
}
