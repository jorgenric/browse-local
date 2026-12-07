// Region digests (B-39, decisions 0003 and 0028): a weekly email of what's new in the city, a district or a
// neighborhood, with no account needed. Double opt-in: nothing is sent until the address confirms. Each digest has a
// one-click unsubscribe. A district or neighborhood offers one once it has five listed shops (decision 0003).
import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { digestSignups, districts, neighborhoods, ownerUpdates, shopContent, shops } from './schema.ts';

export const DIGEST_MIN_SHOPS = 5;
export const DIGEST_DAYS = 7;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export type DigestScope = { kind: 'city' } | { kind: 'district'; id: string } | { kind: 'hood'; id: string };

/** Signs an address up for a scope, or renews the confirmation for one not yet confirmed. Returns the confirm token. */
export async function signUpForDigest(
  db: Db,
  emailIn: string,
  scope: DigestScope,
): Promise<{ token: string } | { confirmed: true }> {
  const email = emailIn.trim().toLowerCase();
  const districtId = scope.kind === 'district' ? scope.id : null;
  const neighborhoodId = scope.kind === 'hood' ? scope.id : null;
  const [existing] = await db
    .select()
    .from(digestSignups)
    .where(
      and(
        eq(digestSignups.email, email),
        districtId ? eq(digestSignups.districtId, districtId) : isNull(digestSignups.districtId),
        neighborhoodId ? eq(digestSignups.neighborhoodId, neighborhoodId) : isNull(digestSignups.neighborhoodId),
      ),
    );
  if (existing?.confirmedAt) return { confirmed: true };
  const token = randomBytes(24).toString('base64url');
  if (existing)
    await db
      .update(digestSignups)
      .set({ confirmTokenHash: sha(token) })
      .where(eq(digestSignups.id, existing.id));
  else await db.insert(digestSignups).values({ email, districtId, neighborhoodId, confirmTokenHash: sha(token) });
  return { token };
}

export async function confirmDigest(db: Db, token: string): Promise<boolean> {
  const rows = await db
    .update(digestSignups)
    .set({ confirmedAt: new Date(), confirmTokenHash: null })
    .where(and(eq(digestSignups.confirmTokenHash, sha(token)), isNull(digestSignups.confirmedAt)))
    .returning({ id: digestSignups.id });
  return rows.length === 1;
}

export async function unsubscribeDigest(db: Db, token: string): Promise<boolean> {
  if (!/^[a-f0-9]{32}$/.test(token)) return false;
  return (
    (
      await db
        .delete(digestSignups)
        .where(eq(digestSignups.unsubscribeToken, token))
        .returning({ id: digestSignups.id })
    ).length === 1
  );
}

/** Whether a district or neighborhood is big enough for its own digest (the city always is). */
export async function digestOffered(db: Db, scope: DigestScope): Promise<boolean> {
  if (scope.kind === 'city') return true;
  const hoodIds =
    scope.kind === 'hood'
      ? [scope.id]
      : (
          await db.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.districtId, scope.id))
        ).map((h) => h.id);
  if (!hoodIds.length) return false;
  const [{ n }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(shops)
    .where(and(eq(shops.reviewStatus, 'listed'), inArray(shops.neighborhoodId, hoodIds)))) as [{ n: number }];
  return n >= DIGEST_MIN_SHOPS;
}

export interface DigestItem {
  slug: string;
  name: string;
  what: 'new-shop' | 'new-page' | 'update';
  text?: string;
}

export interface DueDigest {
  signupId: string;
  email: string;
  scopeName: string;
  unsubscribeToken: string;
  items: DigestItem[];
}

/** Confirmed sign-ups not sent in the last week, each with what's new in its area; quiet weeks have no items. */
export async function dueDigests(db: Db, opts: { communityName: string; now?: Date }): Promise<DueDigest[]> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - DIGEST_DAYS * 864e5);
  const due = await db
    .select({ s: digestSignups, district: districts.name, hood: neighborhoods.name })
    .from(digestSignups)
    .leftJoin(districts, eq(districts.id, digestSignups.districtId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, digestSignups.neighborhoodId))
    .where(
      and(
        isNotNull(digestSignups.confirmedAt),
        or(
          isNull(digestSignups.lastSentAt),
          lt(digestSignups.lastSentAt, new Date(now.getTime() - (DIGEST_DAYS - 1) * 864e5)),
        ),
      ),
    );
  const out: DueDigest[] = [];
  const cache = new Map<string, DigestItem[]>();
  for (const { s, district, hood } of due) {
    const key = s.neighborhoodId ? `h:${s.neighborhoodId}` : s.districtId ? `d:${s.districtId}` : 'city';
    if (!cache.has(key)) {
      const hoodIds = s.neighborhoodId
        ? [s.neighborhoodId]
        : s.districtId
          ? (
              await db
                .select({ id: neighborhoods.id })
                .from(neighborhoods)
                .where(eq(neighborhoods.districtId, s.districtId))
            ).map((h) => h.id)
          : null;
      const inArea = hoodIds ? (hoodIds.length ? inArray(shops.neighborhoodId, hoodIds) : sql`false`) : sql`true`;
      const listed = and(eq(shops.reviewStatus, 'listed'), sql`${shops.pageStatus} <> 'hidden'`, inArea);
      const newShops = await db
        .select({ slug: shops.slug, name: shops.name })
        .from(shops)
        .where(
          and(listed, or(gt(shops.confirmedAt, since), and(isNull(shops.confirmedAt), gt(shops.createdAt, since)))),
        )
        .limit(20);
      const newPages = await db
        .select({ slug: shops.slug, name: shops.name })
        .from(shopContent)
        .innerJoin(shops, eq(shops.id, shopContent.shopId))
        .where(
          and(
            listed,
            gt(shopContent.publishedAt, since),
            or(isNull(shopContent.review), eq(shopContent.review, 'approved')),
          ),
        )
        .limit(20);
      const updates = await db
        .select({ slug: shops.slug, name: shops.name, text: ownerUpdates.text })
        .from(ownerUpdates)
        .innerJoin(shops, eq(shops.id, ownerUpdates.shopId))
        .where(and(listed, gt(ownerUpdates.createdAt, since), eq(ownerUpdates.hidden, false)))
        .orderBy(desc(ownerUpdates.createdAt))
        .limit(20);
      cache.set(key, [
        ...newShops.map((x) => ({ ...x, what: 'new-shop' as const })),
        ...newPages
          .filter((p) => !newShops.some((n) => n.slug === p.slug))
          .map((x) => ({ ...x, what: 'new-page' as const })),
        ...updates.map((x) => ({ ...x, what: 'update' as const })),
      ]);
    }
    out.push({
      signupId: s.id,
      email: s.email,
      scopeName: hood ?? district ?? opts.communityName,
      unsubscribeToken: s.unsubscribeToken,
      items: cache.get(key)!,
    });
  }
  return out;
}

export async function markDigestSent(db: Db, signupId: string, now = new Date()): Promise<void> {
  await db.update(digestSignups).set({ lastSentAt: now }).where(eq(digestSignups.id, signupId));
}
