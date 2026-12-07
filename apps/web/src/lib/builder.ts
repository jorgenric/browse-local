// The storefront builder (B-30): the owner edits a draft that autosaves; publishing copies it to the live page and
// stores their hours. Featured items (each with an optional photo) apply at once, like photos. For a shop its owner
// added, the details wait for a local admin until they're first approved (decision 0023): publishing submits them,
// and the page keeps showing public facts and "Likely carries…" meanwhile.
import { appendLog, featuredItems, photos, shopContent, shops } from '@browse-local/db';
import { CONTENT_LIMITS, canPublish, draftFrom, draftHours, normalizeDraft, type Draft } from '@browse-local/rules';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from './db.ts';
import { refresh, type Member } from './owner.ts';
import { addPhoto, removePhoto } from './photos.ts';
import { needsReview } from './content-review.ts';

export { isLive } from './content-review.ts';

export const ITEM_TAGS = ['New', 'Staff pick', 'Local maker', 'Seasonal', 'Just back in'] as const;

export async function loadBuilder(m: Member) {
  const db = getDb()!;
  const [content] = await db.select().from(shopContent).where(eq(shopContent.shopId, m.shop.id));
  const draft: Draft = content?.draft
    ? normalizeDraft(content.draft)
    : draftFrom(
        content
          ? {
              ...content,
              freeform: content.freeform ?? '',
              ownerLine: content.ownerLine ?? '',
              tagline: content.tagline ?? '',
              visit: { parking: '', transit: '', access: '', calls: '', ...content.visit },
            }
          : null,
        m.shop.hours,
      );
  const items = await db
    .select({ item: featuredItems, photo: photos })
    .from(featuredItems)
    .leftJoin(photos, eq(photos.id, featuredItems.photoId))
    .where(eq(featuredItems.shopId, m.shop.id))
    .orderBy(asc(featuredItems.sortOrder), asc(featuredItems.addedAt));
  return {
    draft,
    content: content ?? null,
    items,
    unpublished: !!content?.draft && (!content.publishedAt || (content.draftSavedAt ?? 0) > content.publishedAt),
  };
}

/** Builder form fields as the draft's shape; the rules package does the checking. */
export function draftInput(form: FormData): Record<string, unknown> {
  const f = (k: string) => String(form.get(k) ?? '');
  return {
    tagline: f('tagline'),
    story: f('story'),
    ownerLine: f('ownerLine'),
    knownFor: f('knownFor'),
    unexpected: f('unexpected'),
    moreItems: f('moreItems'),
    visit: { parking: f('parking'), transit: f('transit'), access: f('access'), calls: f('calls') },
    hours: [0, 1, 2, 3, 4, 5, 6].map((i) => ({
      open: f(`open${i}`),
      close: f(`close${i}`),
      closed: form.get(`closed${i}`) === 'on',
    })),
    theme: f('theme'),
    freeform: f('freeform'),
  };
}

export async function saveDraft(m: Member, input: Record<string, unknown>): Promise<Draft> {
  const draft = normalizeDraft(input);
  const now = new Date();
  await getDb()!
    .insert(shopContent)
    .values({ shopId: m.shop.id, draft: draft as unknown as Record<string, unknown>, draftSavedAt: now })
    .onConflictDoUpdate({
      target: shopContent.shopId,
      set: { draft: draft as unknown as Record<string, unknown>, draftSavedAt: now },
    });
  return draft;
}

export async function publish(m: Member): Promise<'published' | 'submitted' | 'needs-tagline'> {
  const db = getDb()!;
  const { draft, content } = await loadBuilder(m);
  if (!canPublish(draft)) return 'needs-tagline';
  const first = !content?.publishedAt;
  const review = needsReview(m.shop, content);
  // Hours are part of the details: for a shop waiting for review they're applied when an admin approves.
  const hours = review ? null : draftHours(draft);
  await db.transaction(async (tx) => {
    const live = {
      tagline: draft.tagline,
      story: draft.story,
      ownerLine: draft.ownerLine || null,
      knownFor: draft.knownFor,
      unexpected: draft.unexpected,
      moreItems: draft.moreItems,
      visit: draft.visit,
      theme: { key: draft.theme },
      freeform: draft.freeform || null,
      draft: draft as unknown as Record<string, unknown>,
      publishedAt: new Date(),
      ...(review ? { review: 'pending' as const, reviewNote: null } : {}),
    };
    await tx
      .insert(shopContent)
      .values({ shopId: m.shop.id, ...live })
      .onConflictDoUpdate({ target: shopContent.shopId, set: live });
    // The owner's hours are the owner's fact now (for corrections sent back to OpenStreetMap, B-48).
    if (hours && hours !== m.shop.hours)
      await tx
        .update(shops)
        .set({ hours, factSources: { ...m.shop.factSources, hours: 'owner' } })
        .where(eq(shops.id, m.shop.id));
    // Publishing counts as confirming the page is current (decision 0005).
    await tx.update(shops).set({ detailsConfirmedAt: new Date() }).where(eq(shops.id, m.shop.id));
    if (review)
      await appendLog(tx, {
        actorId: m.userId,
        actorName: m.email,
        role: 'Owner',
        action: 'Page details submitted',
        target: m.shop.slug,
        targetName: m.shop.name,
        after: 'Waiting for a local admin',
        reason: 'New shop page details from the owner (decision 0023)',
      });
    else if (first)
      await appendLog(tx, {
        actorId: m.userId,
        actorName: m.email,
        role: 'Owner',
        action: 'Page published',
        target: m.shop.slug,
        targetName: m.shop.name,
        after: 'Owner page live',
        reason: 'Published in the storefront builder',
      });
  });
  if (review) return 'submitted';
  await refresh(m.shop.slug);
  return 'published';
}

// ---- Featured items -------------------------------------------------------------------------------------------------

export type ItemError = 'item-title' | 'items-full' | 'too-big' | 'not-image' | 'too-many';

export async function addItem(
  m: Member,
  f: { title: string; caption: string; tag: string; photo: Uint8Array | null },
): Promise<ItemError | null> {
  const db = getDb()!;
  const title = f.title.trim().slice(0, CONTENT_LIMITS.itemTitle);
  if (!title) return 'item-title';
  const [{ n }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(featuredItems)
    .where(eq(featuredItems.shopId, m.shop.id))) as [{ n: number }];
  if (n >= CONTENT_LIMITS.featuredItems) return 'items-full';
  let photoId: string | null = null;
  if (f.photo && f.photo.byteLength) {
    const r = await addPhoto(m.shop.id, 'item', f.photo, title);
    if ('error' in r) return r.error;
    photoId = r.id;
  }
  await db.insert(featuredItems).values({
    shopId: m.shop.id,
    title,
    caption: f.caption.trim().slice(0, CONTENT_LIMITS.itemCaption) || null,
    tag: (ITEM_TAGS as readonly string[]).includes(f.tag) ? (f.tag as (typeof ITEM_TAGS)[number]) : null,
    photoId,
    sortOrder: n,
  });
  await refresh(m.shop.slug);
  return null;
}

export async function removeItem(m: Member, id: string): Promise<void> {
  const db = getDb()!;
  const [item] = await db
    .delete(featuredItems)
    .where(and(eq(featuredItems.id, id), eq(featuredItems.shopId, m.shop.id)))
    .returning();
  const removed = item?.photoId ? await removePhoto(m.shop.id, item.photoId) : null;
  await refresh(m.shop.slug, removed ?? []);
}
