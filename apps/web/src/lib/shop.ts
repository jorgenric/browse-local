// One shop's page data (B-22): its facts, the owner's content, featured items, recent visible updates, and neighbors on
// the same street and more of the same kind nearby. Only listed shops that aren't hidden have pages.
import { categories, featuredItems, neighborhoods, ownerUpdates, photos, shopContent, shops } from '@browse-local/db';
import { and, desc, eq, ne } from 'drizzle-orm';
import { getDb } from './db.ts';
import { getPlaces, type ShopView } from './places.ts';
import { photosFor } from './photos.ts';

export async function getShopPage(slug: string) {
  const db = getDb();
  if (!db) return null;
  const [row] = await db
    .select({ shop: shops, category: categories, hood: neighborhoods, content: shopContent })
    .from(shops)
    .innerJoin(categories, eq(categories.id, shops.categoryId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .leftJoin(shopContent, eq(shopContent.shopId, shops.id))
    .where(and(eq(shops.slug, slug), eq(shops.reviewStatus, 'listed'), ne(shops.pageStatus, 'hidden')))
    .limit(1);
  if (!row) return null;
  const items = await db
    .select({
      id: featuredItems.id,
      title: featuredItems.title,
      caption: featuredItems.caption,
      tag: featuredItems.tag,
      addedAt: featuredItems.addedAt,
      photoKey: photos.storageKey,
    })
    .from(featuredItems)
    .leftJoin(photos, and(eq(photos.id, featuredItems.photoId), eq(photos.status, 'live')))
    .where(eq(featuredItems.shopId, row.shop.id))
    .orderBy(featuredItems.sortOrder, desc(featuredItems.addedAt));
  const updates = await db
    .select()
    .from(ownerUpdates)
    .where(and(eq(ownerUpdates.shopId, row.shop.id), eq(ownerUpdates.hidden, false)))
    .orderBy(desc(ownerUpdates.createdAt))
    .limit(3);
  const shopPhotos = await photosFor(row.shop.id);
  const places = await getPlaces();
  const me = places?.shops.find((s) => s.id === row.shop.id);
  const nextDoor: ShopView[] = [];
  const nearby: ShopView[] = [];
  if (places && me) {
    if (me.street && me.number != null) {
      const street = places.shops
        .filter((s) => s.street === me.street && s.number != null)
        .sort((a, b) => a.number! - b.number!);
      const i = street.findIndex((s) => s.id === me.id);
      nextDoor.push(...street.slice(Math.max(0, i - 2), i), ...street.slice(i + 1, i + 3));
    }
    const km = (a: ShopView) =>
      a.lat != null && me.lat != null
        ? Math.hypot((a.lon! - me.lon!) * Math.cos((me.lat * Math.PI) / 180), a.lat - me.lat) * 111
        : Infinity;
    nearby.push(
      ...places.shops
        .filter((s) => s.id !== me.id && s.categoryId === me.categoryId && !nextDoor.includes(s))
        .sort((a, b) => km(a) - km(b))
        .slice(0, 4),
    );
  }
  return { ...row, items, updates, photos: shopPhotos, me: me ?? null, nextDoor, nearby, places };
}

export type ShopPage = NonNullable<Awaited<ReturnType<typeof getShopPage>>>;
