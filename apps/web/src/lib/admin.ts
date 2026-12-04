// Admin pages' data (B-34): who's an admin, what's scheduled, and confirming shoppers' suggestions (decision 0013),
// which needs a second source or a visit and creates an unclaimed listed shop.
import {
  actionUndos,
  appendLog,
  categories,
  loadAdminUser,
  neighborhoods,
  scheduledActions,
  shops,
  suggestions,
  users,
} from '@browse-local/db';
import { ACTIONS, checkRole, slugify, type ActionId, type AdminUser, type ShopRef } from '@browse-local/rules';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import type { AstroCookies } from 'astro';
import { getSessionUser, type SessionUser } from './auth.ts';
import { getDb } from './db.ts';
import { splitAddress } from './geocode.ts';
import { refresh } from './owner.ts';

export async function currentAdmin(cookies: AstroCookies): Promise<{ user: SessionUser; admin: AdminUser } | null> {
  const user = await getSessionUser(cookies);
  const db = getDb();
  if (!user?.complete || !db) return null;
  const admin = await loadAdminUser(db, user.id);
  return admin ? { user, admin } : null;
}

export async function scheduledList() {
  const db = getDb()!;
  return db
    .select({
      s: scheduledActions,
      shopSlug: shops.slug,
      shopName: shops.name,
      byName: users.name,
      byEmail: users.email,
    })
    .from(scheduledActions)
    .innerJoin(shops, eq(shops.id, scheduledActions.shopId))
    .leftJoin(users, eq(users.id, scheduledActions.byUserId))
    .where(inArray(scheduledActions.status, ['waiting', 'countered']))
    .orderBy(asc(scheduledActions.effectiveAt));
}

/** Immediate actions on one shop in the last 30 days that weren't reversed, for the owner's notices and appeals (decision 0026). */
export async function immediateFor(shopId: string) {
  const since = new Date(Date.now() - 30 * 864e5);
  return getDb()!
    .select()
    .from(actionUndos)
    .where(and(eq(actionUndos.shopId, shopId), isNull(actionUndos.reversedAt), gt(actionUndos.createdAt, since)))
    .orderBy(asc(actionUndos.createdAt));
}

/** Which log entries can still be reversed in one step. */
export async function undosForLog(seqs: number[]) {
  if (!seqs.length) return new Map<number, { id: string; reversed: boolean }>();
  const rows = await getDb()!.select().from(actionUndos).where(inArray(actionUndos.logSeq, seqs));
  return new Map(rows.map((r) => [r.logSeq, { id: r.id, reversed: !!r.reversedAt }]));
}

/** Waiting actions on one shop, for the owner's notices (decision 0011). */
export async function noticesFor(shopId: string) {
  return getDb()!
    .select()
    .from(scheduledActions)
    .where(eq(scheduledActions.shopId, shopId))
    .orderBy(asc(scheduledActions.effectiveAt))
    .then((rows) => rows.filter((r) => r.status === 'waiting' || r.status === 'countered'));
}

export const actionLabel = (id: string) => ACTIONS[id as ActionId]?.label ?? id;

export async function categoryOptions() {
  return getDb()!
    .select({ id: categories.id, label: categories.label })
    .from(categories)
    .orderBy(asc(categories.sortOrder));
}

export type SuggestionResult = 'listed' | 'dismissed' | 'role' | 'missing' | 'reason' | 'category';

/** Confirms a suggestion with how it was checked, creating an unclaimed listed shop; or dismisses it. */
export async function decideSuggestion(
  admin: AdminUser,
  id: string,
  decision: 'list' | 'dismiss',
  f: { reason: string; categoryId: string },
): Promise<SuggestionResult> {
  if (!checkRole(admin, 'add-stub').ok) return 'role';
  const reason = f.reason.trim();
  if (reason.length < 3) return 'reason';
  const db = getDb()!;
  const [s] = await db.select().from(suggestions).where(eq(suggestions.id, id));
  if (!s || s.status !== 'open') return 'missing';
  const actor = { actorId: admin.id, actorName: admin.name, role: admin.role, region: admin.homeLabel };
  if (decision === 'dismiss') {
    await db.transaction(async (tx) => {
      await tx.update(suggestions).set({ status: 'dismissed' }).where(eq(suggestions.id, id));
      await appendLog(tx, {
        ...actor,
        action: 'Dismiss suggestion',
        target: `suggestion:${id}`,
        targetName: s.name,
        after: 'Dismissed',
        reason,
      });
    });
    return 'dismissed';
  }
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, f.categoryId));
  if (!cat) return 'category';
  const [hood] = s.neighborhoodId
    ? await db.select({ slug: neighborhoods.slug }).from(neighborhoods).where(eq(neighborhoods.id, s.neighborhoodId))
    : [];
  let slug = slugify(s.name) || 'shop';
  for (let n = 2; (await db.select({ id: shops.id }).from(shops).where(eq(shops.slug, slug))).length; n++)
    slug = `${slugify(s.name)}-${n}`;
  const { streetNumber, street } = splitAddress(s.where);
  await db.transaction(async (tx) => {
    const [shop] = await tx
      .insert(shops)
      .values({
        slug,
        name: s.name,
        source: 'suggestion',
        reviewStatus: 'listed',
        pageStatus: 'stub',
        categoryId: cat.id,
        neighborhoodId: s.neighborhoodId,
        streetNumber,
        street,
        place: streetNumber == null ? s.where : null,
        lat: s.lat,
        lon: s.lon,
        website: s.website,
        confirmedAt: new Date(),
        fitReason: `Suggested by a shopper; confirmed by ${admin.name}: ${reason}`,
      })
      .returning({ id: shops.id });
    await tx.update(suggestions).set({ status: 'listed', shopId: shop!.id }).where(eq(suggestions.id, id));
    await appendLog(tx, {
      ...actor,
      action: ACTIONS['add-stub'].label,
      target: slug,
      targetName: s.name,
      before: 'Suggested',
      after: `Listed${hood ? ` in ${hood.slug}` : ''}`,
      reason,
    });
  });
  await refresh(slug);
  return 'listed';
}

/** Every shop as the heads-up check sees it (decision 0007): same category counts as the same kind. */
export async function headsUpRefs(): Promise<ShopRef[]> {
  const rows = await getDb()!
    .select({
      slug: shops.slug,
      name: shops.name,
      kind: shops.categoryId,
      kindLabel: categories.label,
      hood: neighborhoods.name,
      hoodSlug: neighborhoods.slug,
      lat: shops.lat,
      lon: shops.lon,
    })
    .from(shops)
    .innerJoin(categories, eq(categories.id, shops.categoryId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId));
  return rows.map((r) => ({ ...r, hood: r.hood ?? '', hoodSlug: r.hoodSlug ?? '', lat: r.lat ?? 0, lon: r.lon ?? 0 }));
}
