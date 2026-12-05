// Shoppers' reports (decision 0005, B-39): a report about an owner page goes to its owners first. It reaches the admin
// queue at once when the page is unclaimed, when it's about eligibility (an owner can't settle that), or when three
// independent reports of the same kind arrive within 30 days; otherwise after 10 days still open, or when an owner
// passes it on. Owners can also mark a report fixed. Reporters are only ever a salted hash.
import { and, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { reports, shopMembers, shops, users } from './schema.ts';

export const OWNER_FIRST_DAYS = 10;
export const SAME_KIND_COUNT = 3;
export const SAME_KIND_DAYS = 30;
/** Report kinds only admins can settle. */
const ADMINS_ONLY = ['not-independent'];

export interface FiledReport {
  id: string;
  escalated: boolean;
  /** Owners and editors to tell, when the report went to them first. */
  ownerEmails: string[];
}

export async function fileReport(
  db: Db,
  f: { shopId: string; kind: string; note: string | null; reporterHash: string; photoId?: string | null },
  now = new Date(),
): Promise<FiledReport> {
  return db.transaction(async (tx) => {
    const [shop] = await tx.select({ pageStatus: shops.pageStatus }).from(shops).where(eq(shops.id, f.shopId));
    const team = await tx
      .select({ email: users.email })
      .from(shopMembers)
      .innerJoin(users, eq(users.id, shopMembers.userId))
      .where(and(eq(shopMembers.shopId, f.shopId), inArray(shopMembers.status, ['active', 'removal-pending'])));
    const ownerFirst = shop?.pageStatus === 'claimed' && team.length > 0 && !ADMINS_ONLY.includes(f.kind);
    const [r] = await tx
      .insert(reports)
      .values({
        shopId: f.shopId,
        kind: f.kind,
        note: f.note,
        reporterHash: f.reporterHash,
        photoId: f.photoId ?? null,
        escalatedAt: ownerFirst ? null : now,
      })
      .returning({ id: reports.id });
    let escalated = !ownerFirst;
    if (ownerFirst) {
      // Three independent reports of the same kind within 30 days go to the admins at once, all of them.
      const since = new Date(now.getTime() - SAME_KIND_DAYS * 864e5);
      const [{ n }] = (await tx
        .select({ n: sql<number>`count(DISTINCT ${reports.reporterHash})::int` })
        .from(reports)
        .where(and(eq(reports.shopId, f.shopId), eq(reports.kind, f.kind), gt(reports.createdAt, since)))) as [
        { n: number },
      ];
      if (n >= SAME_KIND_COUNT) {
        await tx
          .update(reports)
          .set({ escalatedAt: now })
          .where(
            and(
              eq(reports.shopId, f.shopId),
              eq(reports.kind, f.kind),
              isNull(reports.escalatedAt),
              inArray(reports.status, ['open', 'routed']),
            ),
          );
        escalated = true;
      }
    }
    return { id: r!.id, escalated, ownerEmails: ownerFirst && !escalated ? team.map((t) => t.email) : [] };
  });
}

/** Reports still with an owner after 10 days go to the admin queue (run by the worker). */
export async function escalateDueReports(db: Db, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - OWNER_FIRST_DAYS * 864e5);
  const rows = await db
    .update(reports)
    .set({ escalatedAt: now })
    .where(and(isNull(reports.escalatedAt), eq(reports.status, 'open'), lte(reports.createdAt, cutoff)))
    .returning({ id: reports.id });
  return rows.length;
}

/** Open reports about one shop, for its owners: what and when, never who. */
export async function reportsForOwners(db: Db, shopId: string) {
  return db
    .select({
      id: reports.id,
      kind: reports.kind,
      note: reports.note,
      createdAt: reports.createdAt,
      escalatedAt: reports.escalatedAt,
    })
    .from(reports)
    .where(and(eq(reports.shopId, shopId), inArray(reports.status, ['open', 'routed'])));
}

/** An owner settles a report on their page: fixed, or passed to an admin. Eligibility reports aren't theirs to close. */
export async function ownerSettlesReport(
  db: Db,
  owner: { id: string; email: string },
  shopId: string,
  reportId: string,
  decision: 'fixed' | 'escalate',
  now = new Date(),
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [r] = await tx
      .select()
      .from(reports)
      .where(and(eq(reports.id, reportId), eq(reports.shopId, shopId), eq(reports.status, 'open')));
    if (!r || (decision === 'fixed' && ADMINS_ONLY.includes(r.kind))) return false;
    if (decision === 'fixed') await tx.update(reports).set({ status: 'done' }).where(eq(reports.id, r.id));
    else await tx.update(reports).set({ escalatedAt: now }).where(eq(reports.id, r.id));
    const [shop] = await tx.select({ slug: shops.slug, name: shops.name }).from(shops).where(eq(shops.id, shopId));
    await appendLog(tx, {
      actorId: owner.id,
      actorName: owner.email,
      role: 'Owner',
      action: decision === 'fixed' ? 'Report fixed by the owner' : 'Report passed to an admin',
      target: shop!.slug,
      targetName: shop!.name,
      before: `Report: ${r.kind}`,
      after: decision === 'fixed' ? 'Fixed' : 'In the admin queue',
      reason: decision === 'fixed' ? 'The owner says it is fixed' : 'The owner asked an admin to look',
      kind: 'notice',
    });
    return true;
  });
}
