// Owner nudges (decision 0005, B-39): what's due today, and recording each one so it's sent once. The worker writes and
// sends the emails. Due: a confirmation reminder every 6 months for owner pages; a holiday-hours prompt in the 14 days
// before a major holiday; and "3 days left" for pending owners and removals (decision 0037).
import {
  CONFIRM_REMINDER_DAYS,
  PENDING_REMINDER_DAYS,
  confirmDue,
  todayIn,
  upcomingHolidays,
} from '@browse-local/rules';
import { and, eq, gt, inArray, like, lte } from 'drizzle-orm';
import type { Db } from './client.ts';
import { nudges, shopContent, shopMembers, shops, users } from './schema.ts';

export type NudgeKind = 'confirm' | 'holiday' | 'pending' | 'removal';

export interface Nudge {
  key: string;
  kind: NudgeKind;
  shopId: string;
  shop: { slug: string; name: string };
  to: string[];
  vars: Record<string, string>;
}

/** Everyone who hears about an owner page: active owners (and those mid-removal) and editors. */
async function teamEmails(db: Db, shopIds: string[]) {
  if (!shopIds.length) return new Map<string, string[]>();
  const rows = await db
    .select({ shopId: shopMembers.shopId, email: users.email })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(inArray(shopMembers.shopId, shopIds), inArray(shopMembers.status, ['active', 'removal-pending'])));
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.shopId, [...(out.get(r.shopId) ?? []), r.email]);
  return out;
}

export async function dueNudges(db: Db, opts: { country: string; timeZone: string; now?: Date }): Promise<Nudge[]> {
  const now = opts.now ?? new Date();
  const out: Nudge[] = [];
  const owned = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      confirmed: shops.detailsConfirmedAt,
      published: shopContent.publishedAt,
    })
    .from(shops)
    .leftJoin(shopContent, eq(shopContent.shopId, shops.id))
    .where(and(eq(shops.pageStatus, 'claimed'), eq(shops.reviewStatus, 'listed')));
  const team = await teamEmails(
    db,
    owned.map((s) => s.id),
  );
  const sent = owned.length
    ? await db
        .select()
        .from(nudges)
        .where(
          inArray(
            nudges.shopId,
            owned.map((s) => s.id),
          ),
        )
    : [];
  const recentConfirm = new Set(
    sent
      .filter((n) => n.key.startsWith('confirm-') && now.getTime() - n.sentAt.getTime() < CONFIRM_REMINDER_DAYS * 864e5)
      .map((n) => n.shopId),
  );
  const holidays = upcomingHolidays(opts.country, todayIn(opts.timeZone, now));
  for (const s of owned) {
    const to = team.get(s.id) ?? [];
    if (!to.length) continue;
    const confirmedAt = s.confirmed ?? s.published;
    if (confirmDue(confirmedAt, now) && !recentConfirm.has(s.id))
      out.push({
        key: `confirm-${now.toISOString().slice(0, 7)}`,
        kind: 'confirm',
        shopId: s.id,
        shop: { slug: s.slug, name: s.name },
        to,
        vars: { date: confirmedAt ? confirmedAt.toISOString().slice(0, 10) : '' },
      });
    for (const h of holidays)
      if (!sent.some((n) => n.shopId === s.id && n.key === `holiday-${h.key}`))
        out.push({
          key: `holiday-${h.key}`,
          kind: 'holiday',
          shopId: s.id,
          shop: { slug: s.slug, name: s.name },
          to,
          vars: { holiday: h.name, date: h.date },
        });
  }

  // "3 days left" (decision 0037): to the owners about a pending owner, and to an owner about their own removal.
  const soon = new Date(now.getTime() + PENDING_REMINDER_DAYS * 864e5);
  const waiting = await db
    .select({ m: shopMembers, email: users.email, slug: shops.slug, name: shops.name })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .where(
      and(
        inArray(shopMembers.status, ['pending', 'removal-pending']),
        gt(shopMembers.pendingUntil, now),
        lte(shopMembers.pendingUntil, soon),
      ),
    );
  const waitingTeams = await teamEmails(db, [...new Set(waiting.map((w) => w.m.shopId))]);
  const waitingSent = waiting.length
    ? await db
        .select({ shopId: nudges.shopId, key: nudges.key })
        .from(nudges)
        .where(
          and(
            inArray(
              nudges.shopId,
              waiting.map((w) => w.m.shopId),
            ),
            like(nudges.key, '%-left-%'),
          ),
        )
    : [];
  for (const w of waiting) {
    const pending = w.m.status === 'pending';
    const key = `${pending ? 'pending' : 'removal'}-left-${w.m.userId}-${w.m.pendingUntil!.toISOString().slice(0, 10)}`;
    if (waitingSent.some((n) => n.shopId === w.m.shopId && n.key === key)) continue;
    const to = pending ? (waitingTeams.get(w.m.shopId) ?? []).filter((e) => e !== w.email) : [w.email];
    if (!to.length) continue;
    out.push({
      key,
      kind: pending ? 'pending' : 'removal',
      shopId: w.m.shopId,
      shop: { slug: w.slug, name: w.name },
      to,
      vars: { email: w.email, date: w.m.pendingUntil!.toISOString().slice(0, 10) },
    });
  }
  return out;
}

/** Records a nudge as sent; false when it already was (another run got there first), so it's never sent twice. */
export async function claimNudge(db: Db, n: Pick<Nudge, 'shopId' | 'key'>): Promise<boolean> {
  const rows = await db
    .insert(nudges)
    .values({ shopId: n.shopId, key: n.key })
    .onConflictDoNothing()
    .returning({ key: nudges.key });
  return rows.length > 0;
}
