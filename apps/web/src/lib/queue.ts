// The moderation queue (B-34): everything waiting for an admin, each with the actions that fit it. Items land in the
// queue of the admin whose home area covers them (decision 0011), with "All open" one click away; any admin can act
// anywhere, and the action service decides what each action does for who's taking it.
import {
  openDisputes,
  shopMembers,
  APPEAL_DAYS,
  actionUndos,
  claims,
  neighborhoods,
  photos,
  reports,
  scheduledActions,
  shopContent,
  shops,
  suggestions,
  users,
  type ActionParams,
} from '@browse-local/db';
import type { ActionId, AdminUser } from '@browse-local/rules';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { getDb } from './db.ts';

export type QueueKind =
  | 'report'
  | 'content'
  | 'independence'
  | 'eligibility'
  | 'request'
  | 'dispute'
  | 'objection'
  | 'appeal'
  | 'suggestion'
  | 'unconfirmed';

export interface QueueItem {
  key: string;
  kind: QueueKind;
  /** Null for a suggestion, which has no shop yet. */
  shop: { slug: string; name: string } | null;
  hood: { slug: string; name: string } | null;
  /** A plain description of what's being asked, and any detail: the report's note, the owner's objection. */
  title: string;
  detail: string | null;
  at: Date;
  actions: ActionId[];
  params: ActionParams;
  /** For a suggestion: its id. */
  suggestionId?: string;
  /** For an appeal: when it must be decided by (decision 0026). */
  due?: Date;
  /** A dispute past its 14 days: only a super admin decides it now (decision 0024). */
  overdue?: boolean;
}

const REPORT_ACTIONS: Record<string, ActionId[]> = {
  closed: ['confirm-open', 'mark-closed', 'dismiss'],
  moved: ['mark-fixed', 'send-to-owner', 'dismiss'],
  'wrong-info': ['mark-fixed', 'send-to-owner', 'dismiss'],
  // From the weekly website check (B-40): fix the link in Shop fixes, or tell the owner.
  website: ['send-to-owner', 'mark-fixed', 'dismiss'],
  'not-independent': ['independence-unconfirmed', 'revoke-claim', 'dismiss'],
  photo: ['hide-photo', 'dismiss'],
  other: ['mark-fixed', 'send-to-owner', 'dismiss'],
};
const ARRANGE: Record<string, ActionId> = {
  vouch: 'arrange-visit',
  steward: 'arrange-visit',
  postcard: 'arrange-postcard',
  registry: 'arrange-registry',
};

export async function loadQueue(): Promise<QueueItem[]> {
  const db = getDb();
  if (!db) return [];
  const shopCols = {
    id: shops.id,
    slug: shops.slug,
    name: shops.name,
    hoodSlug: neighborhoods.slug,
    hoodName: neighborhoods.name,
  };
  const hoodOf = (r: { hoodSlug: string | null; hoodName: string | null }) =>
    r.hoodSlug ? { slug: r.hoodSlug, name: r.hoodName ?? '' } : null;
  const items: QueueItem[] = [];

  const reportRows = await db
    .select({ r: reports, ...shopCols, photoKey: photos.storageKey })
    .from(reports)
    .innerJoin(shops, eq(shops.id, reports.shopId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .leftJoin(photos, eq(photos.id, reports.photoId))
    .where(and(inArray(reports.status, ['open', 'routed']), isNotNull(reports.escalatedAt)));
  for (const row of reportRows)
    items.push({
      key: `report:${row.r.id}`,
      kind: 'report',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: row.r.kind,
      detail: row.r.note,
      at: row.r.createdAt,
      actions: REPORT_ACTIONS[row.r.kind] ?? REPORT_ACTIONS.other!,
      params: { reportId: row.r.id, ...(row.r.photoId ? { photoId: row.r.photoId } : {}) },
    });

  const pending = await db
    .select({ c: shopContent, ...shopCols })
    .from(shopContent)
    .innerJoin(shops, eq(shops.id, shopContent.shopId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(eq(shopContent.review, 'pending'));
  for (const row of pending)
    items.push({
      key: `content:${row.id}`,
      kind: 'content',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: 'content',
      detail: row.c.tagline,
      at: row.c.publishedAt ?? row.c.updatedAt,
      actions: ['approve-content', 'send-to-owner'],
      params: {},
    });

  const unconfirmed = await db
    .select({ ...shopCols, at: shops.updatedAt })
    .from(shops)
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(
      and(
        eq(shops.pageStatus, 'claimed'),
        isNull(shops.independenceConfirmedAt),
        sql`${shops.reviewStatus} <> 'dismissed'`,
      ),
    );
  for (const row of unconfirmed)
    items.push({
      key: `independence:${row.id}`,
      kind: 'independence',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: 'independence',
      detail: null,
      at: row.at,
      actions: ['confirm-independence', 'independence-unconfirmed'],
      params: {},
    });

  const unsure = await db
    .select({ ...shopCols, at: shops.updatedAt, reason: shops.fitReason })
    .from(shops)
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(and(eq(shops.fit, 'review'), eq(shops.reviewStatus, 'unconfirmed'), eq(shops.pageStatus, 'claimed')));
  for (const row of unsure)
    items.push({
      key: `eligibility:${row.id}`,
      kind: 'eligibility',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: 'eligibility',
      detail: row.reason,
      at: row.at,
      actions: ['approve-eligibility', 'reject-eligibility'],
      params: {},
    });

  const claimRows = await db
    .select({ c: claims, ...shopCols, email: users.email })
    .from(claims)
    .innerJoin(shops, eq(shops.id, claims.shopId))
    .innerJoin(users, eq(users.id, claims.userId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(
      sql`(${claims.status} = 'awaiting' AND ${claims.method} IN ('vouch', 'steward', 'postcard', 'registry')) OR ${claims.status} = 'disputed'`,
    );
  for (const row of claimRows) {
    const dispute = row.c.status === 'disputed';
    items.push({
      key: `claim:${row.c.id}`,
      kind: dispute ? 'dispute' : 'request',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: dispute ? 'dispute' : row.c.method,
      detail: row.email,
      at: row.c.createdAt,
      actions: dispute
        ? ['decide-dispute', 'dismiss']
        : [ARRANGE[row.c.method] ?? 'arrange-visit', 'verify-claim', 'dismiss'],
      params: { claimId: row.c.id },
    });
  }

  // Owners' disputes (decision 0037): an owner objected to a newcomer, or an owner objected to being removed.
  const memberDisputes = await db
    .select({ m: shopMembers, ...shopCols, email: users.email })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(eq(shopMembers.status, 'disputed'));
  for (const row of memberDisputes)
    items.push({
      key: `member:${row.id}:${row.m.userId}`,
      kind: 'dispute',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: row.m.disputeKind === 'removal' ? 'removal' : 'join',
      detail: `${row.email}: ${row.m.disputeNote ?? ''}`,
      at: row.m.createdAt,
      actions: ['decide-dispute', 'dismiss', 'revoke-claim'],
      params: { memberUserId: row.m.userId },
    });

  const objections = await db
    .select({ s: scheduledActions, ...shopCols })
    .from(scheduledActions)
    .innerJoin(shops, eq(shops.id, scheduledActions.shopId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(eq(scheduledActions.status, 'countered'));
  for (const row of objections)
    items.push({
      key: `objection:${row.s.id}`,
      kind: 'objection',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: row.s.action,
      detail: row.s.counterNote,
      at: row.s.createdAt,
      actions: ['uphold-appeal', 'reverse-action'],
      params: { scheduledId: row.s.id },
    });

  // Imported or seeded shops waiting for a check against their sources (decisions 0002, 0020).
  const waiting = await db
    .select({ ...shopCols, at: shops.createdAt, sources: shops.seedSources, reason: shops.fitReason })
    .from(shops)
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(and(eq(shops.reviewStatus, 'unconfirmed'), inArray(shops.source, ['import', 'seed'])));
  for (const row of waiting)
    items.push({
      key: `unconfirmed:${row.id}`,
      kind: 'unconfirmed',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: 'unconfirmed',
      detail: [row.reason, ...row.sources].filter(Boolean).join(' · '),
      at: row.at,
      actions: ['add-stub', 'dismiss'],
      params: {},
    });

  const appeals = await db
    .select({ u: actionUndos, ...shopCols })
    .from(actionUndos)
    .innerJoin(shops, eq(shops.id, actionUndos.shopId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(
      sql`${actionUndos.appealedAt} IS NOT NULL AND ${actionUndos.appealDecidedAt} IS NULL AND ${actionUndos.reversedAt} IS NULL`,
    );
  for (const row of appeals)
    items.push({
      key: `appeal:${row.u.id}`,
      kind: 'appeal',
      shop: { slug: row.slug, name: row.name },
      hood: hoodOf(row),
      title: row.u.action,
      detail: row.u.appealNote,
      at: row.u.appealedAt!,
      actions: ['reverse-action', 'uphold-appeal'],
      params: { undoId: row.u.id },
      due: new Date(row.u.appealedAt!.getTime() + APPEAL_DAYS * 864e5),
    });

  const sugg = await db
    .select({ s: suggestions, hoodSlug: neighborhoods.slug, hoodName: neighborhoods.name })
    .from(suggestions)
    .leftJoin(neighborhoods, eq(neighborhoods.id, suggestions.neighborhoodId))
    .where(eq(suggestions.status, 'open'))
    .orderBy(asc(suggestions.createdAt));
  for (const row of sugg)
    items.push({
      key: `suggestion:${row.s.id}`,
      kind: 'suggestion',
      shop: null,
      hood: hoodOf(row),
      title: row.s.name,
      detail: [row.s.where, row.s.sells, row.s.howKnown, row.s.website].filter(Boolean).join(' · '),
      at: row.s.createdAt,
      actions: [],
      params: {},
      suggestionId: row.s.id,
    });

  const overdue = new Set((await openDisputes(db)).filter((d) => d.overdue).map((d) => d.key));
  for (const i of items)
    if (i.kind === 'dispute') i.overdue = overdue.has(i.key) || overdue.has(`claim:${i.params.claimId ?? ''}`);
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Items in the admin's home area (decision 0011); an admin for the whole community sees everything. */
export const inHomeArea = (admin: AdminUser, item: QueueItem): boolean =>
  !admin.homeHoods || (!!item.hood && admin.homeHoods.includes(item.hood.slug));
