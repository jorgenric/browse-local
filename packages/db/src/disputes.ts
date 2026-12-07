// Open disputes (decisions 0024 and 0037, claim-flow.md): someone says a page isn't run by the shop, an owner objects to
// a pending owner, or an owner objects to being removed. While one is open the page is locked: no content or team
// changes, though the owners can still set the shop's status. Admins have 14 days; after that the home organization
// (its super admins) decides.
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { adminRoles, claims, shopMembers, shops, users } from './schema.ts';

type Conn = Pick<Db, 'select'>;

export const DISPUTE_DAYS = 14;

export interface OpenDispute {
  key: string; // "claim:<id>" or "member:<shop>:<user>", stable for notices
  shopId: string;
  slug: string;
  name: string;
  startedAt: Date;
  overdue: boolean;
}

export async function openDisputes(db: Conn, now = new Date()): Promise<OpenDispute[]> {
  const cutoff = now.getTime() - DISPUTE_DAYS * 864e5;
  const claimRows = await db
    .select({
      id: claims.id,
      shopId: claims.shopId,
      slug: shops.slug,
      name: shops.name,
      at: claims.verifiedAt,
      created: claims.createdAt,
    })
    .from(claims)
    .innerJoin(shops, eq(shops.id, claims.shopId))
    .where(eq(claims.status, 'disputed'));
  const memberRows = await db
    .select({
      shopId: shopMembers.shopId,
      userId: shopMembers.userId,
      slug: shops.slug,
      name: shops.name,
      at: shopMembers.disputedAt,
      created: shopMembers.createdAt,
    })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .where(eq(shopMembers.status, 'disputed'));
  return [
    ...claimRows.map((r) => ({ key: `claim:${r.id}`, ...r })),
    ...memberRows.map((r) => ({ key: `member:${r.shopId}:${r.userId}`, ...r })),
  ].map((r) => {
    const startedAt = r.at ?? r.created;
    return {
      key: r.key,
      shopId: r.shopId,
      slug: r.slug,
      name: r.name,
      startedAt,
      overdue: startedAt.getTime() <= cutoff,
    };
  });
}

/** Whether a page is locked by an open dispute. */
export async function isShopDisputed(db: Conn, shopId: string): Promise<boolean> {
  const [c] = await db
    .select({ id: claims.id })
    .from(claims)
    .where(and(eq(claims.shopId, shopId), eq(claims.status, 'disputed')))
    .limit(1);
  if (c) return true;
  const [m] = await db
    .select({ id: shopMembers.userId })
    .from(shopMembers)
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.status, 'disputed')))
    .limit(1);
  return !!m;
}

/** Whether a page's open dispute has passed its 14 days, so only a super admin decides it. */
export async function hasOverdueDispute(db: Conn, shopId: string, now = new Date()): Promise<boolean> {
  const cutoff = new Date(now.getTime() - DISPUTE_DAYS * 864e5);
  const [c] = await db
    .select({ id: claims.id })
    .from(claims)
    .where(
      and(
        eq(claims.shopId, shopId),
        eq(claims.status, 'disputed'),
        sql`coalesce(${claims.verifiedAt}, ${claims.createdAt}) <= ${cutoff.toISOString()}::timestamptz`,
      ),
    )
    .limit(1);
  if (c) return true;
  const [m] = await db
    .select({ id: shopMembers.userId })
    .from(shopMembers)
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.status, 'disputed'), lte(shopMembers.disputedAt, cutoff)))
    .limit(1);
  return !!m;
}

export async function superAdminEmails(db: Conn, now = new Date()): Promise<string[]> {
  const rows = await db
    .select({ email: users.email, endsAt: adminRoles.endsAt, startsAt: adminRoles.startsAt })
    .from(adminRoles)
    .innerJoin(users, eq(users.id, adminRoles.userId))
    .where(inArray(adminRoles.role, ['Super admin']));
  return rows.filter((r) => r.startsAt <= now && (!r.endsAt || r.endsAt > now)).map((r) => r.email);
}
