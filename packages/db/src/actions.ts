// The admin action service (B-33, decision 0032): the one write path for admin changes to shops. It loads who is acting
// and what they're acting on, asks the rules package for a decision, then applies the change, schedules it for 7 days,
// or refuses and routes it, always writing the admin log entry in the same transaction as the change. The web app adds
// cache clearing and emails; the worker applies scheduled actions when they come due, through the same effects.
import {
  ACTIONS,
  decide,
  draftHours,
  normalizeDraft,
  todayIn,
  WAIT_DAYS,
  type ActionId,
  type AdminUser,
  type Role,
  type ShopRef,
} from '@browse-local/rules';
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { addPendingOwner, hasOwnerPlace } from './owners.ts';
import { hasOverdueDispute } from './disputes.ts';
import {
  adminRoles,
  affiliations,
  categories,
  claims,
  districts,
  neighborhoods,
  ownerUpdates,
  actionUndos,
  photos,
  reports,
  scheduledActions,
  shopContent,
  shopMembers,
  shops,
  users,
  type UndoSnapshot,
} from './schema.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ActionParams {
  photoId?: string;
  updateId?: string;
  reportId?: string;
  claimId?: string;
  /** For deciding an objection to a scheduled action (keep or reverse it). */
  scheduledId?: string;
  /** For deciding a disputed membership (decision 0037). */
  memberUserId?: string;
  /** For reversing an immediate action, or deciding an appeal of one. */
  undoId?: string;
  /** Emergency actions' reason category (decision 0026). */
  category?: string;
}

export const EMERGENCY_CATEGORIES = ['account-takeover', 'harmful-content', 'scam-or-fraud', 'legal-request'] as const;
export const CATEGORY_LABELS: Record<(typeof EMERGENCY_CATEGORIES)[number], string> = {
  'account-takeover': 'Account takeover',
  'harmful-content': 'Harmful content',
  'scam-or-fraud': 'Scam or fraud',
  'legal-request': 'Legal request',
};
/** How long an owner's appeal of an immediate action may wait for a decision (decision 0026). */
export const APPEAL_DAYS = 3;

export interface ActionRequest {
  adminUserId: string;
  action: ActionId;
  shopSlug: string;
  reason: string;
  params?: ActionParams;
}

export type ActionOutcome =
  | {
      status: 'done';
      flags: string[];
      reversible: boolean;
      before: string;
      after: string;
      /** Owners to tell at once, for emergency actions and super admins' actions (decision 0026). */
      ownerEmails: string[];
      undoId: string | null;
    }
  | { status: 'scheduled'; flags: string[]; effectiveAt: Date; scheduledId: string; ownerEmails: string[] }
  | { status: 'blocked'; reason: string; routedTo: { id: string; name: string } | null }
  | { status: 'invalid'; reason: 'reason' | 'not-admin' | 'shop' | 'params' | 'unsupported' };

// ---- Who is acting, and on what ---------------------------------------------------------------------------------------

/** An account's current admin role as the rules package sees it, or null when it has none. */
export async function loadAdminUser(db: Db | Tx, userId: string, now = new Date()): Promise<AdminUser | null> {
  const [row] = await db
    .select({ role: adminRoles, email: users.email, name: users.name })
    .from(adminRoles)
    .innerJoin(users, eq(users.id, adminRoles.userId))
    .where(
      and(
        eq(adminRoles.userId, userId),
        lte(adminRoles.startsAt, now),
        or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now)),
      ),
    )
    .limit(1);
  if (!row) return null;
  let homeHoods: string[] | null = null;
  let homeLabel = 'the whole community';
  if (row.role.homeNeighborhoodId) {
    const [h] = await db
      .select({ slug: neighborhoods.slug, name: neighborhoods.name })
      .from(neighborhoods)
      .where(eq(neighborhoods.id, row.role.homeNeighborhoodId));
    homeHoods = h ? [h.slug] : [];
    homeLabel = h?.name ?? homeLabel;
  } else if (row.role.homeDistrictId) {
    const [d] = await db
      .select({ name: districts.name })
      .from(districts)
      .where(eq(districts.id, row.role.homeDistrictId));
    const hs = await db
      .select({ slug: neighborhoods.slug })
      .from(neighborhoods)
      .where(eq(neighborhoods.districtId, row.role.homeDistrictId));
    homeHoods = hs.map((h) => h.slug);
    homeLabel = d?.name ?? homeLabel;
  }
  const affs = await db
    .select({ shopSlug: shops.slug, orgName: affiliations.orgName, relationship: affiliations.relationship })
    .from(affiliations)
    .leftJoin(shops, eq(shops.id, affiliations.shopId))
    .where(eq(affiliations.userId, userId));
  return {
    id: userId,
    name: row.name ?? row.email,
    role: row.role.role as Role,
    homeHoods,
    homeLabel,
    affiliations: affs.map((a) =>
      a.shopSlug
        ? { kind: 'shop' as const, shop: a.shopSlug, name: a.shopSlug, relationship: a.relationship }
        : { kind: 'org' as const, name: a.orgName ?? '', relationship: a.relationship },
    ),
  };
}

async function loadAdmins(db: Db | Tx, now: Date): Promise<AdminUser[]> {
  const rows = await db
    .select({ userId: adminRoles.userId })
    .from(adminRoles)
    .where(and(lte(adminRoles.startsAt, now), or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now))));
  const out: AdminUser[] = [];
  for (const r of rows) {
    const a = await loadAdminUser(db, r.userId, now);
    if (a) out.push(a);
  }
  return out;
}

/** Every shop as the checks see it: same category counts as the same kind for heads-ups (decision 0007). */
async function shopRefs(db: Db | Tx): Promise<Array<ShopRef & { id: string }>> {
  const rows = await db
    .select({
      id: shops.id,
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
    .leftJoin(neighborhoods, eq(neighborhoods.id, shops.neighborhoodId))
    .where(sql`${shops.reviewStatus} <> 'dismissed'`);
  return rows.map((r) => ({
    ...r,
    hood: r.hood ?? '',
    hoodSlug: r.hoodSlug ?? '',
    lat: r.lat ?? 0,
    lon: r.lon ?? 0,
  }));
}

async function ownerEmails(db: Db | Tx, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ email: users.email })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.status, 'active')));
  return rows.map((r) => r.email);
}

// ---- What each action does ----------------------------------------------------------------------------------------------

type Shop = typeof shops.$inferSelect;
type Effect = (
  tx: Tx,
  shop: Shop,
  p: ActionParams,
  reason: string,
  now: Date,
  by?: string | null,
) => Promise<{ before: string; after: string } | 'params'>;

const uuid = (v: string | undefined): v is string => !!v && /^[0-9a-f-]{36}$/.test(v);

async function setReport(tx: Tx, shop: Shop, p: ActionParams, status: 'done' | 'dismissed' | 'routed') {
  if (uuid(p.reportId))
    await tx
      .update(reports)
      .set({ status })
      .where(and(eq(reports.id, p.reportId), eq(reports.shopId, shop.id)));
}

const hide: Effect = async (tx, shop) => {
  await tx.update(shops).set({ pageStatus: 'hidden' }).where(eq(shops.id, shop.id));
  return { before: shop.pageStatus, after: 'hidden' };
};

const hideAllPhotos: Effect = async (tx, shop) => {
  await tx
    .update(photos)
    .set({ status: 'hidden' })
    .where(and(eq(photos.shopId, shop.id), eq(photos.status, 'live')));
  return { before: 'Photos shown', after: 'All photos hidden' };
};

const EFFECTS: Partial<Record<ActionId, Effect>> = {
  'mark-fixed': async (tx, shop, p) => {
    await setReport(tx, shop, p, 'done');
    return { before: 'Open', after: 'Fixed' };
  },
  // Dismissing closes a report, or turns down a dispute or a request to verify another way.
  dismiss: async (tx, shop, p) => {
    // A disputed membership: keep things as they were (decision 0037).
    if (uuid(p.memberUserId)) {
      const m = await disputedMember(tx, shop, p.memberUserId);
      if (!m) return 'params';
      const join = m.disputeKind === 'join';
      await tx
        .update(shopMembers)
        .set({ status: join ? 'revoked' : 'active', pendingUntil: null, removalBy: null, disputeKind: null })
        .where(and(eq(shopMembers.shopId, shop.id), eq(shopMembers.userId, m.userId)));
      return { before: `Disputed: ${m.disputeNote ?? ''}`, after: join ? 'Newcomer not added' : 'Owner kept' };
    }
    // A shop that was never listed (an import or seed waiting to be checked) is simply set aside.
    if (!p.reportId && !p.claimId && shop.reviewStatus === 'unconfirmed') {
      await tx.update(shops).set({ reviewStatus: 'dismissed' }).where(eq(shops.id, shop.id));
      return { before: 'Unconfirmed', after: 'Dismissed' };
    }
    await setReport(tx, shop, p, 'dismissed');
    if (uuid(p.claimId))
      await tx
        .update(claims)
        .set({ status: 'failed' })
        .where(and(eq(claims.id, p.claimId), eq(claims.shopId, shop.id)));
    return { before: 'Open', after: 'Dismissed' };
  },
  'arrange-postcard': async (tx, shop, p) => {
    await setReport(tx, shop, p, 'routed');
    return { before: 'Waiting', after: 'Postcard arranged' };
  },
  'arrange-registry': async (tx, shop, p) => {
    await setReport(tx, shop, p, 'routed');
    return { before: 'Waiting', after: 'Video call arranged' };
  },
  'arrange-visit': async (tx, shop, p) => {
    await setReport(tx, shop, p, 'routed');
    return { before: 'Waiting', after: 'Visit arranged' };
  },
  // Sending content back (decision 0023) returns an added shop's pending page details with the reason; otherwise it
  // closes the report it came from.
  'send-to-owner': async (tx, shop, p, reason) => {
    const [content] = await tx.select().from(shopContent).where(eq(shopContent.shopId, shop.id));
    if (content?.review === 'pending') {
      await tx
        .update(shopContent)
        .set({ review: 'returned', reviewNote: reason })
        .where(eq(shopContent.shopId, shop.id));
      return { before: 'Page details waiting', after: 'Sent back to the owner' };
    }
    await setReport(tx, shop, p, 'done');
    return { before: 'Open', after: 'Sent to owner' };
  },
  'approve-content': async (tx, shop) => {
    const [content] = await tx.select().from(shopContent).where(eq(shopContent.shopId, shop.id));
    if (content?.review !== 'pending') return 'params';
    await tx.update(shopContent).set({ review: 'approved', reviewNote: null }).where(eq(shopContent.shopId, shop.id));
    // The hours were part of the details; they apply now.
    const hours = content.draft ? draftHours(normalizeDraft(content.draft)) : null;
    if (hours)
      await tx
        .update(shops)
        .set({ hours, factSources: { ...shop.factSources, hours: 'owner' } })
        .where(eq(shops.id, shop.id));
    return { before: 'Page details waiting', after: 'Page details shown' };
  },
  'mark-closed': async (tx, shop, _p, _r, now) => {
    // Closing with yesterday as the last day reads as closed for good everywhere (packages/rules status.ts).
    const yesterday = todayIn('UTC', new Date(now.getTime() - 864e5));
    await tx
      .update(shops)
      .set({ status: 'closing', statusUntil: yesterday, statusNote: null })
      .where(eq(shops.id, shop.id));
    return { before: shop.status, after: 'closed' };
  },
  'confirm-open': async (tx, shop, p) => {
    await tx
      .update(shops)
      .set({ status: 'open', statusUntil: null, statusNote: null, statusNext: null })
      .where(eq(shops.id, shop.id));
    await setReport(tx, shop, p, 'dismissed');
    return { before: shop.status, after: 'open' };
  },
  'hide-listing': hide,
  'emergency-hide': hide,
  'independence-unconfirmed': hide,
  'add-stub': async (tx, shop) => {
    if (shop.reviewStatus === 'listed') return 'params';
    await tx.update(shops).set({ reviewStatus: 'listed', confirmedAt: new Date() }).where(eq(shops.id, shop.id));
    return { before: shop.reviewStatus, after: 'listed' };
  },
  'confirm-independence': async (tx, shop) => {
    await tx
      .update(shops)
      .set({ independent: true, confirmedAt: new Date(), independenceConfirmedAt: new Date() })
      .where(eq(shops.id, shop.id));
    return { before: 'Independence to confirm', after: 'Independence confirmed' };
  },
  'approve-eligibility': async (tx, shop) => {
    await tx
      .update(shops)
      .set({
        fit: 'core',
        fitReason: 'Approved by an admin',
        ...(shop.source === 'owner' && shop.pageStatus === 'claimed' ? { reviewStatus: 'listed' as const } : {}),
      })
      .where(eq(shops.id, shop.id));
    return { before: shop.fit ?? 'unknown', after: 'core' };
  },
  'reject-eligibility': async (tx, shop) => {
    await tx
      .update(shops)
      .set({ reviewStatus: 'dismissed', fit: 'out', fitReason: 'Not eligible (admin decision)' })
      .where(eq(shops.id, shop.id));
    return { before: shop.reviewStatus, after: 'dismissed' };
  },
  'revoke-claim': async (tx, shop) => {
    await tx
      .update(shopMembers)
      .set({ status: 'revoked', pendingUntil: null })
      .where(and(eq(shopMembers.shopId, shop.id), ne(shopMembers.status, 'revoked')));
    await tx.update(shops).set({ pageStatus: 'stub' }).where(eq(shops.id, shop.id));
    return { before: 'Claimed', after: 'Unclaimed' };
  },
  'decide-dispute': async (tx, shop, p) => {
    // A disputed membership (decision 0037): apply what was objected to, the newcomer joining or the owner's removal.
    if (uuid(p.memberUserId)) {
      const m = await disputedMember(tx, shop, p.memberUserId);
      if (!m) return 'params';
      const join = m.disputeKind === 'join';
      await tx
        .update(shopMembers)
        .set({ status: join ? 'active' : 'revoked', pendingUntil: null, removalBy: null, disputeKind: null })
        .where(and(eq(shopMembers.shopId, shop.id), eq(shopMembers.userId, m.userId)));
      return { before: `Disputed: ${m.disputeNote ?? ''}`, after: join ? 'Newcomer is an owner' : 'Owner removed' };
    }
    if (!uuid(p.claimId)) return 'params';
    const [claim] = await tx
      .select()
      .from(claims)
      .where(
        and(
          eq(claims.id, p.claimId),
          eq(claims.shopId, shop.id),
          inArray(claims.status, ['disputed', 'waiting-transfer']),
        ),
      );
    if (!claim) return 'params';
    await tx
      .update(shopMembers)
      .set({ status: 'revoked' })
      .where(and(eq(shopMembers.shopId, shop.id), eq(shopMembers.status, 'active')));
    await tx
      .insert(shopMembers)
      .values({
        shopId: shop.id,
        userId: claim.userId,
        role: 'owner',
        claimMethod: claim.method,
        verifiedBy: 'an admin decision',
      })
      .onConflictDoUpdate({
        target: [shopMembers.shopId, shopMembers.userId],
        set: { role: 'owner', status: 'active', verifiedBy: 'an admin decision' },
      });
    await tx.update(claims).set({ status: 'verified' }).where(eq(claims.id, claim.id));
    await tx.update(shops).set({ pageStatus: 'claimed' }).where(eq(shops.id, shop.id));
    return { before: 'Disputed', after: 'Transferred to the claimant' };
  },
  'hide-update': async (tx, shop, p) => {
    if (!uuid(p.updateId)) return 'params';
    const r = await tx
      .update(ownerUpdates)
      .set({ hidden: true })
      .where(and(eq(ownerUpdates.id, p.updateId), eq(ownerUpdates.shopId, shop.id)))
      .returning({ id: ownerUpdates.id });
    return r.length ? { before: 'Shown', after: 'Update hidden' } : 'params';
  },
  'hide-photo': async (tx, shop, p) => {
    if (!uuid(p.photoId)) return 'params';
    const r = await tx
      .update(photos)
      .set({ status: 'hidden' })
      .where(and(eq(photos.id, p.photoId), eq(photos.shopId, shop.id)))
      .returning({ id: photos.id });
    return r.length ? { before: 'Shown', after: 'One photo hidden' } : 'params';
  },
  'hide-all-photos': hideAllPhotos,
  'emergency-hide-photos': hideAllPhotos,
  'emergency-freeze': async (tx, shop) => {
    await tx.update(shops).set({ editingFrozenAt: new Date() }).where(eq(shops.id, shop.id));
    return { before: 'Owner can edit', after: 'Page frozen' };
  },
  // A claim verified another way (decision 0024): the same outcome as a code, recorded with how it was verified.
  'verify-claim': async (tx, shop, p, reason) => {
    if (!uuid(p.claimId)) return 'params';
    const [claim] = await tx
      .select()
      .from(claims)
      .where(and(eq(claims.id, p.claimId), eq(claims.shopId, shop.id), eq(claims.status, 'awaiting')));
    if (!claim) return 'params';
    const how = `${claim.method}: ${reason}`;
    if (shop.pageStatus === 'claimed' && claim.intent !== 'new') {
      // Decision 0037: a newcomer on a claimed page is a pending owner for 14 days.
      if (!(await hasOwnerPlace(tx, shop.id))) return 'params';
      await tx.update(claims).set({ status: 'verified', verifiedAt: new Date() }).where(eq(claims.id, claim.id));
      const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, claim.userId));
      const until = await addPendingOwner(
        tx,
        shop.id,
        { id: claim.userId, email: u!.email },
        { method: claim.method, verifiedBy: how },
      );
      return { before: 'Claimed', after: `Pending owner until ${until.toISOString().slice(0, 10)}` };
    }
    await tx.update(claims).set({ status: 'verified', verifiedAt: new Date() }).where(eq(claims.id, claim.id));
    await tx
      .insert(shopMembers)
      .values({ shopId: shop.id, userId: claim.userId, role: 'owner', claimMethod: claim.method, verifiedBy: how })
      .onConflictDoUpdate({
        target: [shopMembers.shopId, shopMembers.userId],
        set: { role: 'owner', status: 'active', claimMethod: claim.method, verifiedBy: how },
      });
    const added = shop.source === 'owner' && shop.reviewStatus === 'unconfirmed' && shop.fit !== 'review';
    await tx
      .update(shops)
      .set({ pageStatus: 'claimed', ...(added ? { reviewStatus: 'listed' as const } : {}) })
      .where(eq(shops.id, shop.id));
    return { before: 'Unclaimed', after: added ? 'Claimed and listed' : 'Claimed: independence to confirm' };
  },
  // An owner objected to a scheduled action (decision 0011); someone other than the admin who scheduled it decides.
  'uphold-appeal': async (tx, shop, p, reason, now) => {
    if (p.undoId) {
      const u = await openUndo(tx, shop, p.undoId);
      if (!u?.appealNote || u.appealDecidedAt) return 'params';
      await tx.update(actionUndos).set({ appealDecidedAt: new Date() }).where(eq(actionUndos.id, u.id));
      return {
        before: `Appealed: ${u.appealNote}`,
        after: `Appeal decided: ${ACTIONS[u.action as ActionId]?.label ?? u.action} kept`,
      };
    }
    const s = await countered(tx, shop, p);
    if (!s) return 'params';
    const effect = EFFECTS[s.action as ActionId];
    const r = effect ? await effect(tx, shop, s.params as ActionParams, s.reason, now) : 'params';
    await tx.update(scheduledActions).set({ status: 'applied' }).where(eq(scheduledActions.id, s.id));
    return {
      before: `Objected: ${s.counterNote ?? ''}`,
      after: r === 'params' ? 'Kept, but its target is gone' : `Kept: ${r.after}`,
    };
  },
  'reverse-action': async (tx, shop, p, _reason, _now, by) => {
    if (p.undoId) {
      const u = await openUndo(tx, shop, p.undoId);
      if (!u) return 'params';
      await restore(tx, shop.id, u.snapshot);
      await tx
        .update(actionUndos)
        .set({
          reversedAt: new Date(),
          reversedBy: by ?? null,
          ...(u.appealNote ? { appealDecidedAt: new Date() } : {}),
        })
        .where(eq(actionUndos.id, u.id));
      return {
        before: ACTIONS[u.action as ActionId]?.after ?? u.action,
        after: 'Reversed: the shop is as it was before',
      };
    }
    const s = await countered(tx, shop, p);
    if (!s) return 'params';
    await tx.update(scheduledActions).set({ status: 'withdrawn' }).where(eq(scheduledActions.id, s.id));
    return {
      before: `Objected: ${s.counterNote ?? ''}`,
      after: `Withdrawn: ${ACTIONS[s.action as ActionId]?.label ?? s.action}`,
    };
  },
};

// ---- One-step reversal (decision 0026) --------------------------------------------------------------------------------

const SHOP_FIELDS = [
  'pageStatus',
  'reviewStatus',
  'status',
  'statusUntil',
  'statusNote',
  'statusNext',
  'fit',
  'fitReason',
  'independent',
  'independenceConfirmedAt',
  'editingFrozenAt',
  'confirmedAt',
  'hours',
] as const;
const TIMESTAMPS = new Set(['independenceConfirmedAt', 'editingFrozenAt', 'confirmedAt']);

async function snapshot(tx: Tx, shop: Shop): Promise<UndoSnapshot> {
  const ps = await tx.select({ id: photos.id, status: photos.status }).from(photos).where(eq(photos.shopId, shop.id));
  const ms = await tx
    .select({ userId: shopMembers.userId, role: shopMembers.role, status: shopMembers.status })
    .from(shopMembers)
    .where(eq(shopMembers.shopId, shop.id));
  const [c] = await tx
    .select({ review: shopContent.review, reviewNote: shopContent.reviewNote })
    .from(shopContent)
    .where(eq(shopContent.shopId, shop.id));
  return {
    shop: { ...Object.fromEntries(SHOP_FIELDS.map((k) => [k, shop[k]])), content: c ?? null },
    photos: ps,
    members: ms,
  };
}

async function restore(tx: Tx, shopId: string, s: UndoSnapshot) {
  const set = Object.fromEntries(
    SHOP_FIELDS.map((k) => {
      const v = s.shop[k];
      return [k, TIMESTAMPS.has(k) && v ? new Date(v as string) : v];
    }),
  ) as Partial<typeof shops.$inferInsert>;
  await tx.update(shops).set(set).where(eq(shops.id, shopId));
  for (const p of s.photos)
    await tx
      .update(photos)
      .set({ status: p.status as 'live' | 'hidden' })
      .where(and(eq(photos.id, p.id), eq(photos.shopId, shopId)));
  // Members as they were; anyone added since (a transfer) loses access again.
  const now = await tx.select({ userId: shopMembers.userId }).from(shopMembers).where(eq(shopMembers.shopId, shopId));
  for (const m of now)
    if (!s.members.some((x) => x.userId === m.userId))
      await tx
        .update(shopMembers)
        .set({ status: 'revoked' })
        .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, m.userId)));
  for (const m of s.members)
    await tx
      .update(shopMembers)
      .set({ role: m.role as 'owner' | 'editor', status: m.status as 'active' })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, m.userId)));
  const content = s.shop.content as { review: string | null; reviewNote: string | null } | null;
  if (content)
    await tx
      .update(shopContent)
      .set({ review: content.review as 'pending' | null, reviewNote: content.reviewNote })
      .where(eq(shopContent.shopId, shopId));
}

async function openUndo(tx: Tx, shop: Shop, id: string) {
  if (!uuid(id)) return null;
  const [u] = await tx
    .select()
    .from(actionUndos)
    .where(and(eq(actionUndos.id, id), eq(actionUndos.shopId, shop.id), isNull(actionUndos.reversedAt)))
    .for('update');
  return u ?? null;
}

/** An owner appeals an immediate action on their shop: someone other than the admin who acted decides, within 3 days. */
export async function appealAction(
  db: Db,
  owner: { id: string; email: string },
  shopId: string,
  undoId: string,
  note: string,
): Promise<boolean> {
  const clean = note.trim().slice(0, 1000);
  if (clean.length < 3 || !uuid(undoId)) return false;
  return db.transaction(async (tx) => {
    const [u] = await tx
      .update(actionUndos)
      .set({ appealNote: clean, appealedAt: new Date() })
      .where(
        and(
          eq(actionUndos.id, undoId),
          eq(actionUndos.shopId, shopId),
          isNull(actionUndos.reversedAt),
          isNull(actionUndos.appealedAt),
        ),
      )
      .returning();
    if (!u) return false;
    const [shop] = await tx.select({ slug: shops.slug, name: shops.name }).from(shops).where(eq(shops.id, shopId));
    await appendLog(tx, {
      actorId: owner.id,
      actorName: owner.email,
      role: 'Owner',
      action: `Appealed: ${ACTIONS[u.action as ActionId]?.label ?? u.action}`,
      target: shop!.slug,
      targetName: shop!.name,
      before: ACTIONS[u.action as ActionId]?.after ?? '',
      after: `Waiting for another admin, within ${APPEAL_DAYS} days`,
      reason: clean,
      kind: 'notice',
    });
    return true;
  });
}

async function disputedMember(tx: Tx, shop: Shop, userId: string) {
  const [m] = await tx
    .select()
    .from(shopMembers)
    .where(and(eq(shopMembers.shopId, shop.id), eq(shopMembers.userId, userId), eq(shopMembers.status, 'disputed')))
    .for('update');
  return m ?? null;
}

async function countered(tx: Tx, shop: Shop, p: ActionParams) {
  if (!uuid(p.scheduledId)) return null;
  const [s] = await tx
    .select()
    .from(scheduledActions)
    .where(
      and(
        eq(scheduledActions.id, p.scheduledId),
        eq(scheduledActions.shopId, shop.id),
        eq(scheduledActions.status, 'countered'),
      ),
    )
    .for('update');
  return s ?? null;
}

/** An owner objects to a scheduled action on their shop: it stops, and goes back to the queue for someone else. */
export async function objectToScheduled(
  db: Db,
  owner: { id: string; email: string },
  shopId: string,
  scheduledId: string,
  note: string,
): Promise<boolean> {
  const clean = note.trim().slice(0, 1000);
  if (clean.length < 3) return false;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(scheduledActions)
      .set({ status: 'countered', counterNote: clean })
      .where(
        and(
          eq(scheduledActions.id, scheduledId),
          eq(scheduledActions.shopId, shopId),
          eq(scheduledActions.status, 'waiting'),
        ),
      )
      .returning();
    if (!row) return false;
    const [shop] = await tx.select({ slug: shops.slug, name: shops.name }).from(shops).where(eq(shops.id, shopId));
    await appendLog(tx, {
      actorId: owner.id,
      actorName: owner.email,
      role: 'Owner',
      action: `Objected to: ${ACTIONS[row.action as ActionId]?.label ?? row.action}`,
      target: shop!.slug,
      targetName: shop!.name,
      before: 'Scheduled',
      after: 'Stopped: waiting for another admin to decide',
      reason: clean,
      kind: 'notice',
    });
    return true;
  });
}

export const SUPPORTED_ACTIONS = Object.keys(EFFECTS) as ActionId[];

// ---- Taking an action ---------------------------------------------------------------------------------------------------

export async function takeAction(db: Db, req: ActionRequest, now = new Date()): Promise<ActionOutcome> {
  const reason = req.reason.trim();
  if (reason.length < 3) return { status: 'invalid', reason: 'reason' };
  const effect = EFFECTS[req.action];
  if (!effect) return { status: 'invalid', reason: 'unsupported' };
  const emergency = req.action.startsWith('emergency-');
  const category = req.params?.category as (typeof EMERGENCY_CATEGORIES)[number] | undefined;
  if (emergency && (!category || !EMERGENCY_CATEGORIES.includes(category)))
    return { status: 'invalid', reason: 'params' };
  const logReason = emergency ? `[${CATEGORY_LABELS[category!]}] ${reason}` : reason;
  // Roles are checked against the real time; `now` only sets when a scheduled action takes effect.
  const admin = await loadAdminUser(db, req.adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const [shop] = await db.select().from(shops).where(eq(shops.slug, req.shopSlug));
  if (!shop) return { status: 'invalid', reason: 'shop' };
  const refs = await shopRefs(db);
  const ref = refs.find((r) => r.id === shop.id) ?? {
    slug: shop.slug,
    name: shop.name,
    kind: shop.categoryId,
    hood: '',
    hoodSlug: '',
    lat: shop.lat ?? 0,
    lon: shop.lon ?? 0,
  };
  const admins = await loadAdmins(db, new Date());
  // Deciding an objection: the rules need to know who scheduled the action, so they can hand it to someone else.
  let appeal: { actedBy: string; bySuperAdmin: boolean } | undefined;
  if ((req.action === 'uphold-appeal' || req.action === 'reverse-action') && req.params?.undoId) {
    if (!uuid(req.params.undoId)) return { status: 'invalid', reason: 'params' };
    const [u] = await db.select().from(actionUndos).where(eq(actionUndos.id, req.params.undoId));
    if (!u || u.reversedAt) return { status: 'invalid', reason: 'params' };
    const appealed = !!u.appealNote && !u.appealDecidedAt;
    if (req.action === 'uphold-appeal' && !appealed) return { status: 'invalid', reason: 'params' };
    if (appealed) appeal = { actedBy: u.byUserId ?? '', bySuperAdmin: u.bySuperAdmin };
    // Outside an appeal, emergency actions can be reversed by any moderator or above (the rules check the role); a
    // super admin's other actions, by a super admin.
    else if (u.bySuperAdmin && !u.action.startsWith('emergency-') && admin.role !== 'Super admin')
      return {
        status: 'blocked',
        reason: "Only a super admin can reverse a super admin's action, unless the owner appeals.",
        routedTo: null,
      };
  } else if (req.action === 'uphold-appeal' || req.action === 'reverse-action') {
    if (!uuid(req.params?.scheduledId)) return { status: 'invalid', reason: 'params' };
    const [s] = await db.select().from(scheduledActions).where(eq(scheduledActions.id, req.params.scheduledId));
    if (!s) return { status: 'invalid', reason: 'params' };
    const actor = s.byUserId ? admins.find((a) => a.id === s.byUserId) : undefined;
    appeal = { actedBy: s.byUserId ?? '', bySuperAdmin: actor?.role === 'Super admin' };
  }
  let decision = decide(admin, req.action, ref, { shops: refs, admins, now, appeal });
  // A dispute undecided for 14 days goes to the home organization: only a super admin decides it now (decision 0024).
  const settlesDispute =
    (req.action === 'decide-dispute' || req.action === 'dismiss' || req.action === 'revoke-claim') &&
    (req.params?.memberUserId || req.params?.claimId || req.action === 'revoke-claim');
  if (
    decision.type !== 'blocked' &&
    settlesDispute &&
    admin.role !== 'Super admin' &&
    (await hasOverdueDispute(db, shop.id, now))
  )
    decision = {
      type: 'blocked',
      reason: 'This dispute has waited more than 14 days, so the home organization decides it.',
      routeTo: admins.find((a) => a.role === 'Super admin') ?? null,
    };
  const def = ACTIONS[req.action];
  const base = {
    actorId: admin.id,
    actorName: admin.name,
    role: admin.role,
    region: admin.homeLabel,
    action: def.label,
    target: shop.slug,
    targetName: shop.name,
  };

  if (decision.type === 'blocked') {
    await db.transaction(async (tx) => {
      await appendLog(tx, { ...base, after: 'Blocked', reason: decision.reason, kind: 'blocked' });
      if (decision.routeTo)
        await appendLog(tx, {
          ...base,
          after: `Routed to ${decision.routeTo.name} (${decision.routeTo.role})`,
          reason: `${reason} (blocked: ${decision.reason})`,
          kind: 'routed',
        });
    });
    return {
      status: 'blocked',
      reason: decision.reason,
      routedTo: decision.routeTo ? { id: decision.routeTo.id, name: decision.routeTo.name } : null,
    };
  }

  if (decision.type === 'scheduled') {
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(scheduledActions)
        .values({
          action: req.action,
          shopId: shop.id,
          byUserId: admin.id,
          reason,
          params: { ...req.params } as Record<string, string>,
          flags: decision.flags,
          effectiveAt: decision.effectiveAt,
        })
        .returning({ id: scheduledActions.id });
      await appendLog(tx, {
        ...base,
        before: '',
        after: `${def.after} on ${decision.effectiveAt.toISOString().slice(0, 10)} unless countered`,
        reason,
        kind: 'scheduled',
        flags: decision.flags,
      });
      return row!.id;
    });
    return {
      status: 'scheduled',
      flags: decision.flags,
      effectiveAt: decision.effectiveAt,
      scheduledId: id,
      ownerEmails: await ownerEmails(db, shop.id),
    };
  }

  const reversible =
    (decision.type === 'immediate' || decision.reversible) &&
    req.action !== 'reverse-action' &&
    req.action !== 'uphold-appeal';
  const applied = await db.transaction(async (tx) => {
    const before = reversible ? await snapshot(tx, shop) : null;
    const r = await effect(tx, shop, req.params ?? {}, reason, now, admin.id);
    if (r === 'params') return r;
    const { seq } = await appendLog(tx, {
      ...base,
      before: r.before,
      after: r.after,
      reason: logReason,
      kind: 'action',
      flags: decision.flags,
    });
    let undoId: string | null = null;
    if (before) {
      const [u] = await tx
        .insert(actionUndos)
        .values({
          logSeq: seq,
          shopId: shop.id,
          action: req.action,
          byUserId: admin.id,
          bySuperAdmin: admin.role === 'Super admin',
          category: category ?? null,
          snapshot: before,
        })
        .returning({ id: actionUndos.id });
      undoId = u!.id;
    }
    return { ...r, undoId };
  });
  if (applied === 'params') return { status: 'invalid', reason: 'params' };
  return {
    status: 'done',
    flags: decision.flags,
    reversible,
    before: applied.before,
    after: applied.after,
    ownerEmails: reversible ? await ownerEmails(db, shop.id) : [],
    undoId: applied.undoId,
  };
}

/** Applies drastic actions whose 7 days have passed without a counter (run by the worker, B-38). */
export async function applyDueActions(
  db: Db,
  now = new Date(),
): Promise<Array<{ id: string; shopSlug: string; action: ActionId }>> {
  const due = await db
    .select({ s: scheduledActions, shop: shops })
    .from(scheduledActions)
    .innerJoin(shops, eq(shops.id, scheduledActions.shopId))
    .where(and(eq(scheduledActions.status, 'waiting'), lte(scheduledActions.effectiveAt, now)));
  const done: Array<{ id: string; shopSlug: string; action: ActionId }> = [];
  for (const { s, shop } of due) {
    const action = s.action as ActionId;
    const effect = EFFECTS[action];
    if (!effect) continue;
    const ok = await db.transaction(async (tx) => {
      // Re-check inside the transaction, so a counter that just arrived wins.
      const [still] = await tx
        .select({ status: scheduledActions.status })
        .from(scheduledActions)
        .where(eq(scheduledActions.id, s.id))
        .for('update');
      if (still?.status !== 'waiting') return false;
      const r = await effect(tx, shop, s.params as ActionParams, s.reason, now);
      await tx.update(scheduledActions).set({ status: 'applied' }).where(eq(scheduledActions.id, s.id));
      await appendLog(tx, {
        actorId: s.byUserId,
        actorName: 'Scheduled action',
        role: 'System',
        action: ACTIONS[action].label,
        target: shop.slug,
        targetName: shop.name,
        before: r === 'params' ? '' : r.before,
        after: r === 'params' ? 'Could not apply: its target is gone' : r.after,
        reason: `Applied after ${WAIT_DAYS} days without a counter: ${s.reason}`,
        flags: s.flags,
      });
      return true;
    });
    if (ok) done.push({ id: s.id, shopSlug: shop.slug, action });
  }
  return done;
}
