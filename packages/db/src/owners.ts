// Several owners per page (decision 0037). Owners are equal, up to three. Someone who verifies a claim on a page that
// already has owners joins as a pending owner: any owner can approve them at once or object (a dispute), and with
// neither they join after 14 days. An owner can leave at once unless they're the last, who releases the page instead;
// removing another owner gives them 14 days to object. Every change is logged in the same transaction.
import { and, eq, inArray, lte, ne } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { shopMembers, shops, users } from './schema.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;

export const MAX_OWNERS = 3;
export const JOIN_DAYS = 14;
export const REMOVAL_DAYS = 14;
/** Statuses that hold one of the three owner places. */
const OWNER_PLACES = ['active', 'pending', 'removal-pending', 'disputed'] as const;

export interface Who {
  id: string;
  email: string;
}

export async function ownersOf(db: Conn, shopId: string) {
  return db
    .select({
      userId: shopMembers.userId,
      email: users.email,
      name: users.name,
      role: shopMembers.role,
      status: shopMembers.status,
      pendingUntil: shopMembers.pendingUntil,
      removalBy: shopMembers.removalBy,
      disputeKind: shopMembers.disputeKind,
      disputeNote: shopMembers.disputeNote,
    })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(
      and(
        eq(shopMembers.shopId, shopId),
        eq(shopMembers.role, 'owner'),
        inArray(shopMembers.status, [...OWNER_PLACES]),
      ),
    );
}

/** Whether another owner can join: pending and disputed newcomers count toward the three. */
export async function hasOwnerPlace(db: Conn, shopId: string): Promise<boolean> {
  return (await ownersOf(db, shopId)).length < MAX_OWNERS;
}

async function shopRef(db: Conn, shopId: string) {
  const [s] = await db.select({ slug: shops.slug, name: shops.name }).from(shops).where(eq(shops.id, shopId));
  return s!;
}

async function membership(db: Conn, shopId: string, userId: string) {
  const [m] = await db
    .select()
    .from(shopMembers)
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, userId)));
  return m ?? null;
}

/** Owners who can act for the page: active, or with a removal under way (they keep access until it takes effect). */
const isActingOwner = (m: { role: string; status: string } | null) =>
  !!m && m.role === 'owner' && (m.status === 'active' || m.status === 'removal-pending');

const log = (
  tx: Tx,
  who: Who,
  s: { slug: string; name: string },
  action: string,
  before: string,
  after: string,
  reason: string,
  kind?: 'notice',
) =>
  appendLog(tx, {
    actorId: who.id,
    actorName: who.email,
    role: 'Owner',
    action,
    target: s.slug,
    targetName: s.name,
    before,
    after,
    reason,
    kind,
  });

/** A verified claim on a page with owners: the claimant joins as a pending owner (called inside the claim's transaction). */
export async function addPendingOwner(
  tx: Tx,
  shopId: string,
  user: Who,
  f: { method: string; verifiedBy: string },
  now = new Date(),
): Promise<Date> {
  const pendingUntil = new Date(now.getTime() + JOIN_DAYS * 864e5);
  await tx
    .insert(shopMembers)
    .values({
      shopId,
      userId: user.id,
      role: 'owner',
      status: 'pending',
      claimMethod: f.method as never,
      verifiedBy: f.verifiedBy,
      pendingUntil,
    })
    .onConflictDoUpdate({
      target: [shopMembers.shopId, shopMembers.userId],
      set: {
        role: 'owner',
        status: 'pending',
        verifiedBy: f.verifiedBy,
        pendingUntil,
        disputeKind: null,
        disputeNote: null,
      },
    });
  await log(
    tx,
    user,
    await shopRef(tx, shopId),
    'Owner pending',
    'Not an owner',
    `Pending owner until ${pendingUntil.toISOString().slice(0, 10)}`,
    `Verified by ${f.verifiedBy}`,
  );
  return pendingUntil;
}

export type OwnerResult = 'ok' | 'not-owner' | 'missing' | 'last-owner' | 'note' | 'self';

/** Any owner approves a pending owner: they're an owner at once. */
export async function approveOwner(db: Db, actor: Who, shopId: string, userId: string): Promise<OwnerResult> {
  return db.transaction(async (tx) => {
    if (!isActingOwner(await membership(tx, shopId, actor.id))) return 'not-owner';
    const m = await membership(tx, shopId, userId);
    if (m?.status !== 'pending') return 'missing';
    await tx
      .update(shopMembers)
      .set({ status: 'active', pendingUntil: null })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, userId)));
    const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId));
    await log(
      tx,
      actor,
      await shopRef(tx, shopId),
      'Owner approved',
      'Pending owner',
      `Owner: ${u?.email ?? ''}`,
      'Approved by an owner',
    );
    return 'ok';
  });
}

/** Any owner objects to a pending owner: it becomes a dispute for admins. */
export async function objectToOwner(
  db: Db,
  actor: Who,
  shopId: string,
  userId: string,
  noteIn: string,
): Promise<OwnerResult> {
  const note = noteIn.trim().slice(0, 1000);
  if (note.length < 3) return 'note';
  return db.transaction(async (tx) => {
    if (!isActingOwner(await membership(tx, shopId, actor.id))) return 'not-owner';
    const m = await membership(tx, shopId, userId);
    if (m?.status !== 'pending') return 'missing';
    await tx
      .update(shopMembers)
      .set({ status: 'disputed', disputeKind: 'join', disputeNote: note, disputedAt: new Date() })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, userId)));
    await log(
      tx,
      actor,
      await shopRef(tx, shopId),
      'Owner objected to a newcomer',
      'Pending owner',
      'Disputed: admins decide',
      note,
      'notice',
    );
    return 'ok';
  });
}

/** An owner leaves at once, unless they're the last owner (who releases the page instead). */
export async function leaveAsOwner(db: Db, actor: Who, shopId: string): Promise<OwnerResult> {
  return db.transaction(async (tx) => {
    const me = await membership(tx, shopId, actor.id);
    if (!isActingOwner(me)) return 'not-owner';
    const others = (await ownersOf(tx, shopId)).filter(
      (o) => o.userId !== actor.id && (o.status === 'active' || o.status === 'removal-pending'),
    );
    if (!others.length) return 'last-owner';
    await tx
      .update(shopMembers)
      .set({ status: 'revoked', pendingUntil: null, removalBy: null })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, actor.id)));
    await log(tx, actor, await shopRef(tx, shopId), 'Owner left', 'Owner', 'No access', 'Left the page');
    return 'ok';
  });
}

/** An owner starts removing another owner, who has 14 days to object. Returns the email to notify. */
export async function startRemoval(
  db: Db,
  actor: Who,
  shopId: string,
  userId: string,
  now = new Date(),
): Promise<{ result: OwnerResult; email?: string; until?: Date }> {
  if (userId === actor.id) return { result: 'self' };
  return db.transaction(async (tx) => {
    if (!isActingOwner(await membership(tx, shopId, actor.id))) return { result: 'not-owner' as const };
    const m = await membership(tx, shopId, userId);
    if (m?.role !== 'owner' || m.status !== 'active') return { result: 'missing' as const };
    const until = new Date(now.getTime() + REMOVAL_DAYS * 864e5);
    await tx
      .update(shopMembers)
      .set({ status: 'removal-pending', pendingUntil: until, removalBy: actor.id })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, userId)));
    const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId));
    await log(
      tx,
      actor,
      await shopRef(tx, shopId),
      'Owner removal started',
      `Owner: ${u!.email}`,
      `Removed on ${until.toISOString().slice(0, 10)} unless they object`,
      'Started by an owner',
    );
    return { result: 'ok' as const, email: u!.email, until };
  });
}

/** The owner being removed objects: it becomes a dispute, and they keep access meanwhile. */
export async function objectToRemoval(db: Db, actor: Who, shopId: string, noteIn: string): Promise<OwnerResult> {
  const note = noteIn.trim().slice(0, 1000);
  if (note.length < 3) return 'note';
  return db.transaction(async (tx) => {
    const m = await membership(tx, shopId, actor.id);
    if (m?.status !== 'removal-pending') return 'missing';
    await tx
      .update(shopMembers)
      .set({ status: 'disputed', disputeKind: 'removal', disputeNote: note, disputedAt: new Date() })
      .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.userId, actor.id)));
    await log(
      tx,
      actor,
      await shopRef(tx, shopId),
      'Owner objected to removal',
      'Removal pending',
      'Disputed: admins decide',
      note,
      'notice',
    );
    return 'ok';
  });
}

/** The last owner releases the page: it goes back to an unclaimed stub, with their content kept but hidden. */
export async function releasePage(db: Db, actor: Who, shopId: string): Promise<OwnerResult> {
  return db.transaction(async (tx) => {
    if (!isActingOwner(await membership(tx, shopId, actor.id))) return 'not-owner';
    const others = (await ownersOf(tx, shopId)).filter(
      (o) => o.userId !== actor.id && (o.status === 'active' || o.status === 'removal-pending'),
    );
    if (others.length) return 'missing';
    await tx
      .update(shopMembers)
      .set({ status: 'revoked', pendingUntil: null, removalBy: null })
      .where(and(eq(shopMembers.shopId, shopId), ne(shopMembers.status, 'revoked')));
    await tx.update(shops).set({ pageStatus: 'stub' }).where(eq(shops.id, shopId));
    await log(
      tx,
      actor,
      await shopRef(tx, shopId),
      'Page released',
      'Claimed',
      'Unclaimed',
      'Released by its last owner',
    );
    return 'ok';
  });
}

/**
 * The 14-day steps (run by the worker): pending owners nobody objected to join, and removals nobody objected to take
 * effect. Returns the shops that changed.
 */
export async function settleDueMemberships(db: Db, now = new Date()): Promise<string[]> {
  const due = await db
    .select({ m: shopMembers, slug: shops.slug, name: shops.name, email: users.email })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(inArray(shopMembers.status, ['pending', 'removal-pending']), lte(shopMembers.pendingUntil, now)));
  const changed: string[] = [];
  for (const row of due) {
    await db.transaction(async (tx) => {
      const [m] = await tx
        .select()
        .from(shopMembers)
        .where(and(eq(shopMembers.shopId, row.m.shopId), eq(shopMembers.userId, row.m.userId)))
        .for('update');
      if (!m || m.status !== row.m.status) return;
      const joining = m.status === 'pending';
      await tx
        .update(shopMembers)
        .set({ status: joining ? 'active' : 'revoked', pendingUntil: null, removalBy: null })
        .where(and(eq(shopMembers.shopId, m.shopId), eq(shopMembers.userId, m.userId)));
      await appendLog(tx, {
        actorId: m.userId,
        actorName: joining ? 'Pending owner' : 'Owner removal',
        role: 'System',
        action: joining ? 'Owner joined' : 'Owner removed',
        target: row.slug,
        targetName: row.name,
        before: joining ? 'Pending owner' : 'Owner',
        after: joining ? `Owner: ${row.email}` : 'No access',
        reason: `${joining ? JOIN_DAYS : REMOVAL_DAYS} days passed without an objection (decision 0037)`,
      });
      changed.push(row.slug);
    });
  }
  return changed;
}
