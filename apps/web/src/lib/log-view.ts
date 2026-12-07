// Reading the admin log (B-34): the log browser and its chain check, the flagged list (decision 0014), and the public
// monthly summary, which shows counts only: no names, shops or reasons.
import { adminLog } from '@browse-local/db';
import { verifyChain } from '@browse-local/rules';
import { asc, desc, sql } from 'drizzle-orm';
import { getDb } from './db.ts';

export const LOG_PAGE = 50;

export async function logPage(page: number) {
  return getDb()!
    .select()
    .from(adminLog)
    .orderBy(desc(adminLog.seq))
    .limit(LOG_PAGE)
    .offset(Math.max(0, page) * LOG_PAGE);
}

/** Recomputes every entry's hash from the first; a changed or removed entry breaks the chain at that point. */
export async function checkChain(): Promise<{ ok: true; entries: number } | { ok: false; brokenAt: number }> {
  const rows = await getDb()!.select().from(adminLog).orderBy(asc(adminLog.seq));
  const r = await verifyChain(rows.map((e) => ({ ...e, at: e.at.toISOString() })));
  return r.ok ? { ok: true, entries: rows.length } : { ok: false, brokenAt: r.brokenAt };
}

export async function flaggedEntries() {
  const rows = await getDb()!
    .select()
    .from(adminLog)
    .where(sql`cardinality(${adminLog.flags}) > 0`)
    .orderBy(desc(adminLog.seq))
    .limit(200);
  // Patterns matter more than single entries: how often each admin's actions were flagged, and for what.
  const byActor = new Map<string, number>();
  for (const r of rows) byActor.set(r.actorName, (byActor.get(r.actorName) ?? 0) + 1);
  return { rows, byActor: [...byActor].sort((a, b) => b[1] - a[1]) };
}

export interface MonthSummary {
  month: string;
  counts: Array<{ action: string; n: number }>;
  blocked: number;
  flagged: number;
  emergencies: number;
}

/** Counts of admin actions by month, for the public summary. Owners' own changes and system notices aren't counted. */
export async function monthlySummary(months = 12): Promise<MonthSummary[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.execute<{
    month: string;
    action: string;
    kind: string;
    n: number;
    flagged: number;
    emergencies: number;
  }>(sql`
    SELECT to_char(date_trunc('month', at), 'YYYY-MM') AS month, action, kind,
           count(*)::int AS n,
           count(*) FILTER (WHERE cardinality(flags) > 0)::int AS flagged,
           count(*) FILTER (WHERE 'Emergency action' = ANY(flags))::int AS emergencies
    FROM admin_log
    WHERE role NOT IN ('Owner') AND kind IN ('action', 'scheduled', 'blocked')
      AND at >= date_trunc('month', now()) - make_interval(months => ${months - 1})
    GROUP BY 1, 2, 3
    ORDER BY 1 DESC, 4 DESC`);
  const out = new Map<string, MonthSummary>();
  for (const r of rows) {
    const m = out.get(r.month) ?? { month: r.month, counts: [], blocked: 0, flagged: 0, emergencies: 0 };
    if (r.kind === 'blocked') m.blocked += Number(r.n);
    else {
      const label = r.kind === 'scheduled' ? `${r.action} (scheduled)` : r.action;
      m.counts.push({ action: label, n: Number(r.n) });
    }
    m.flagged += Number(r.flagged);
    m.emergencies += Number(r.emergencies);
    out.set(r.month, m);
  }
  return [...out.values()];
}
