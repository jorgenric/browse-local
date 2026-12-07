// Regular website checks (B-40): each listed shop's own website is fetched once a week, politely (one request at a time,
// a second apart, the home page only). A site taken over by spam stops being linked at once and goes to the admin queue;
// a site that fails twice in a row goes to the queue as probably dead. A site that comes back clears the flag.
import { and, eq, isNotNull, lt, or, isNull, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { reports, shops } from './schema.ts';

export const RECHECK_DAYS = 7;
export const DEAD_AFTER = 2;
const SPAM = /\b(slot gacor|judi online|togel|situs slot|casino online|daftar|bandar|poker online|sbobet)\b/i;
const USER_AGENT = 'browse-local-website-check/1 (community shop directory)';

export type SiteStatus = 'ok' | 'dead' | 'spam';

export async function checkWebsite(url: string, fetchImpl: typeof fetch = fetch): Promise<SiteStatus> {
  try {
    const res = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok && res.status !== 403 && res.status !== 429) return 'dead'; // blocked or busy isn't dead
    const html = res.ok ? (await res.text()).slice(0, 200_000) : '';
    return SPAM.test(html) ? 'spam' : 'ok';
  } catch {
    return 'dead';
  }
}

/** Checks the shops due for one, and files a report for any newly taken over or dead. Returns what it found. */
export async function runWebsiteChecks(
  db: Db,
  opts: { now?: Date; limit?: number; fetchImpl?: typeof fetch; pauseMs?: number } = {},
): Promise<Record<SiteStatus, number>> {
  const now = opts.now ?? new Date();
  const due = await db
    .select({ id: shops.id, website: shops.website, status: shops.websiteStatus, failures: shops.websiteFailures })
    .from(shops)
    .where(
      and(
        eq(shops.reviewStatus, 'listed'),
        isNotNull(shops.website),
        or(isNull(shops.websiteCheckedAt), lt(shops.websiteCheckedAt, new Date(now.getTime() - RECHECK_DAYS * 864e5))),
      ),
    )
    .orderBy(sql`${shops.websiteCheckedAt} NULLS FIRST`)
    .limit(opts.limit ?? 500);
  const counts: Record<SiteStatus, number> = { ok: 0, dead: 0, spam: 0 };
  for (const s of due) {
    const found = await checkWebsite(s.website!, opts.fetchImpl);
    counts[found]++;
    const failures = found === 'dead' ? s.failures + 1 : 0;
    const status: SiteStatus =
      found === 'dead' && failures < DEAD_AFTER ? (s.status === 'spam' ? 'spam' : 'ok') : found;
    await db.transaction(async (tx) => {
      await tx
        .update(shops)
        .set({ websiteCheckedAt: now, websiteStatus: status, websiteFailures: failures })
        .where(eq(shops.id, s.id));
      // A new problem goes to the admin queue (reports with kind "website"); one already open isn't filed twice.
      if (status !== 'ok' && s.status !== status) {
        const [open] = await tx
          .select({ id: reports.id })
          .from(reports)
          .where(and(eq(reports.shopId, s.id), eq(reports.kind, 'website'), eq(reports.status, 'open')));
        if (!open)
          await tx.insert(reports).values({
            shopId: s.id,
            kind: 'website',
            note:
              status === 'spam'
                ? `The website (${s.website}) looks taken over by spam; it's no longer linked from the page.`
                : `The website (${s.website}) didn't answer ${DEAD_AFTER} weeks running; the shop may have closed or moved its site.`,
            reporterHash: 'website-check',
            escalatedAt: now,
          });
      }
    });
    if (opts.pauseMs !== 0) await new Promise((r) => setTimeout(r, opts.pauseMs ?? 1000));
  }
  return counts;
}
