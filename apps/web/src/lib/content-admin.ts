// The web side of content edits (B-35): every edit goes through editContent / decideProposal in packages/db, which
// check, log and (for stewards) turn it into a proposal. This clears what the edit changes: the shop's pages for a
// shop fix, and every page for places, categories, intros, blocks and collections.
import {
  categories,
  collectionCategories,
  collections,
  contentProposals,
  decideProposal,
  districts,
  editContent,
  hiddenBlocks,
  instanceSettings,
  neighborhoods,
  shops,
  users,
  type ContentEdit,
  type ContentResult,
} from '@browse-local/db';
import { slugify } from '@browse-local/rules';
import { asc, eq, sql } from 'drizzle-orm';
import { pagesFor, purge } from './cache.ts';
import { getDb } from './db.ts';
import { clearPlacesCache, getPlaces } from './places.ts';
import { clearSearchIndex } from './search-index.ts';
import { clearSettingsCache } from './settings.ts';

async function clearFor(edit: ContentEdit, shopSlug?: string) {
  const local = [clearPlacesCache, clearSearchIndex, clearSettingsCache];
  if (edit.kind === 'shop-fix' && shopSlug) {
    const before = await getPlaces();
    for (const c of local) c();
    const after = await getPlaces();
    // Both the old and new neighborhood pages, when the fix moved it.
    const paths = new Set([
      ...(before ? pagesFor({ kind: 'shop', slug: shopSlug }, before) : []),
      ...(after ? pagesFor({ kind: 'shop', slug: shopSlug }, after) : []),
    ]);
    await purge([...paths]);
  } else await purge(['/*'], local);
}

export async function edit(
  adminUserId: string,
  e: ContentEdit,
  reason: string,
  shopSlug?: string,
): Promise<ContentResult> {
  const db = getDb();
  if (!db) return { status: 'invalid', reason: 'missing' };
  const r = await editContent(db, adminUserId, e, reason);
  if (r.status === 'applied') await clearFor(e, shopSlug);
  return r;
}

export async function decide(
  adminUserId: string,
  id: string,
  decision: 'approve' | 'reject',
  reason: string,
  e: ContentEdit,
  shopSlug?: string,
): Promise<ContentResult> {
  const r = await decideProposal(getDb()!, adminUserId, id, decision, reason);
  if (r.status === 'applied' && decision === 'approve') await clearFor(e, shopSlug);
  return r;
}

// ---- What the editors show ------------------------------------------------------------------------------------------

export async function editorData() {
  const db = getDb()!;
  const [ds, hs, cats, cols, colCats, proposals, hidden, settings] = await Promise.all([
    db.select().from(districts).orderBy(asc(districts.sortOrder), asc(districts.name)),
    db.select().from(neighborhoods).orderBy(asc(neighborhoods.name)),
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.label)),
    db.select().from(collections).orderBy(asc(collections.title)),
    db.select().from(collectionCategories),
    db
      .select({ p: contentProposals, by: users.name, byEmail: users.email })
      .from(contentProposals)
      .leftJoin(users, eq(users.id, contentProposals.proposedBy))
      .where(eq(contentProposals.status, 'pending'))
      .orderBy(asc(contentProposals.createdAt)),
    db.select().from(hiddenBlocks),
    db.select({ intro: instanceSettings.intro }).from(instanceSettings).limit(1),
  ]);
  return {
    districts: ds,
    neighborhoods: hs,
    categories: cats,
    collections: cols.map((c) => ({
      ...c,
      categoryIds: colCats.filter((x) => x.collectionId === c.id).map((x) => x.categoryId),
    })),
    proposals,
    hidden: hidden.map((h) => h.slug),
    cityIntro: settings[0]?.intro ?? '',
  };
}

/** Shops worth a look (prototype "Shop fixes"): no street address for a storefront, no neighborhood, or a name shared with another shop. */
export async function needsALook() {
  const db = getDb()!;
  const rows = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      presence: shops.presence,
      street: shops.street,
      hood: shops.neighborhoodId,
    })
    .from(shops)
    .where(sql`${shops.reviewStatus} = 'listed'`);
  const byName = new Map<string, number>();
  for (const r of rows) byName.set(slugify(r.name), (byName.get(slugify(r.name)) ?? 0) + 1);
  return rows
    .map((r) => ({
      ...r,
      why: [
        r.presence === 'storefront' && !r.street ? 'no-street' : null,
        !r.hood ? 'no-hood' : null,
        (byName.get(slugify(r.name)) ?? 0) > 1 ? 'duplicate' : null,
      ].filter((x): x is 'no-street' | 'no-hood' | 'duplicate' => !!x),
    }))
    .filter((r) => r.why.length)
    .slice(0, 50);
}

export async function shopForFix(slug: string) {
  const [s] = await getDb()!.select().from(shops).where(eq(shops.slug, slug));
  return s ?? null;
}
