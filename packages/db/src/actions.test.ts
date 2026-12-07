// The admin action service against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { FLAG_RIVAL, FLAG_SUPER, WAIT_DAYS } from '@browse-local/rules';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appealAction, applyDueActions, objectToScheduled, takeAction } from './actions.ts';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import {
  adminLog,
  adminRoles,
  affiliations,
  categories,
  districts,
  neighborhoods,
  scheduledActions,
  shopContent,
  shopMembers,
  shops,
  users,
} from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('admin action service', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};
  const slug = (s: string) => `${s}-${run}`;

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db
      .insert(categories)
      .values({ id: `acts-${run}`, label: 'Action test', carries: 'things', color: '#555555' });
    const [d] = await db
      .insert(districts)
      .values({ slug: slug('actd'), name: 'Action District' })
      .returning();
    const [h] = await db
      .insert(neighborhoods)
      .values({ slug: slug('acth'), name: 'Action Hood', districtId: d!.id })
      .returning();
    const shop = async (name: string, over: Partial<typeof shops.$inferInsert> = {}) => {
      const [s] = await db
        .insert(shops)
        .values({
          slug: slug(name),
          name,
          source: 'seed',
          reviewStatus: 'listed',
          categoryId: `acts-${run}`,
          neighborhoodId: h!.id,
          lat: 45,
          lon: -122,
          ...over,
        })
        .returning();
      ids[name] = s!.id;
    };
    await shop('target');
    await shop('rival');
    await shop('added', { source: 'owner', pageStatus: 'claimed' });
    await shop('appealed');
    await shop('emergency');
    const user = async (name: string, role?: 'Super admin' | 'Moderator' | 'Steward') => {
      const [u] = await db
        .insert(users)
        .values({ email: `${name}-${run}@example.org`, name })
        .returning();
      ids[name] = u!.id;
      if (role) await db.insert(adminRoles).values({ userId: u!.id, role });
    };
    await user('steward', 'Steward');
    await user('moderator', 'Moderator');
    await user('super', 'Super admin');
    await user('owner');
    await db.insert(shopMembers).values({ shopId: ids.target!, userId: ids.owner!, role: 'owner' });
  });
  afterAll(async () => close?.());

  const lastLog = async (target: string, n = 1) =>
    db.select().from(adminLog).where(eq(adminLog.target, target)).orderBy(desc(adminLog.seq)).limit(n);

  it('needs a reason and an admin', async () => {
    const req = { action: 'hide-listing' as const, shopSlug: slug('target') };
    expect(await takeAction(db, { ...req, adminUserId: ids.moderator!, reason: ' ' })).toEqual({
      status: 'invalid',
      reason: 'reason',
    });
    expect(await takeAction(db, { ...req, adminUserId: ids.owner!, reason: 'Closed' })).toEqual({
      status: 'invalid',
      reason: 'not-admin',
    });
  });

  it("refuses an action the role can't take, and routes it to an admin who can", async () => {
    const r = await takeAction(db, {
      adminUserId: ids.steward!,
      action: 'hide-listing',
      shopSlug: slug('target'),
      reason: 'Reported as a chain store',
    });
    expect(r.status).toBe('blocked');
    if (r.status === 'blocked') expect(r.routedTo).not.toBeNull();
    const [routed, blocked] = await lastLog(slug('target'), 2);
    expect(blocked).toMatchObject({ kind: 'blocked', role: 'Steward' });
    expect(routed).toMatchObject({ kind: 'routed' });
    const [s] = await db.select().from(shops).where(eq(shops.id, ids.target!));
    expect(s!.pageStatus).toBe('stub');
  });

  it('schedules a drastic action for 7 days, tells the owner, and the worker applies it when due', async () => {
    const now = new Date('2026-12-01T12:00:00Z');
    const r = await takeAction(
      db,
      { adminUserId: ids.moderator!, action: 'hide-listing', shopSlug: slug('target'), reason: 'Reported as a chain' },
      now,
    );
    expect(r.status).toBe('scheduled');
    if (r.status !== 'scheduled') return;
    expect(r.effectiveAt.getTime() - now.getTime()).toBe(WAIT_DAYS * 864e5);
    expect(r.ownerEmails).toEqual([`owner-${run}@example.org`]);
    expect((await lastLog(slug('target')))[0]).toMatchObject({ kind: 'scheduled', action: 'Hide from listings' });
    expect((await db.select().from(shops).where(eq(shops.id, ids.target!)))[0]!.pageStatus).toBe('stub');

    expect(await applyDueActions(db, new Date(now.getTime() + 3 * 864e5))).toEqual([]);
    const applied = await applyDueActions(db, new Date(now.getTime() + 8 * 864e5));
    expect(applied.map((a) => a.id)).toContain(r.scheduledId);
    expect((await db.select().from(shops).where(eq(shops.id, ids.target!)))[0]!.pageStatus).toBe('hidden');
    expect((await lastLog(slug('target')))[0]).toMatchObject({ role: 'System', after: 'hidden' });
    // Applying again does nothing.
    expect(await applyDueActions(db, new Date(now.getTime() + 9 * 864e5))).toEqual([]);
  });

  it('never applies a scheduled action that was countered', async () => {
    const now = new Date('2026-12-01T12:00:00Z');
    const r = await takeAction(
      db,
      { adminUserId: ids.moderator!, action: 'mark-closed', shopSlug: slug('rival'), reason: 'Looks closed' },
      now,
    );
    if (r.status !== 'scheduled') throw new Error(r.status);
    await db
      .update(scheduledActions)
      .set({ status: 'countered', counterNote: "We're open!" })
      .where(eq(scheduledActions.id, r.scheduledId));
    await applyDueActions(db, new Date(now.getTime() + 8 * 864e5));
    expect((await db.select().from(shops).where(eq(shops.id, ids.rival!)))[0]!.status).toBe('open');
  });

  it("applies a super admin's drastic action at once, reversible and flagged", async () => {
    const r = await takeAction(db, {
      adminUserId: ids.super!,
      action: 'mark-closed',
      shopSlug: slug('rival'),
      reason: 'Owner confirmed by phone',
    });
    expect(r).toMatchObject({ status: 'done', reversible: true, after: 'closed' });
    if (r.status === 'done') expect(r.flags).toContain(FLAG_SUPER);
    const [s] = await db.select().from(shops).where(eq(shops.id, ids.rival!));
    expect(s!.status).toBe('closing');
    expect(s!.statusUntil! < new Date().toISOString().slice(0, 10)).toBe(true);
  });

  it('flags a drastic action on a rival of a shop the admin is affiliated with', async () => {
    await db.insert(affiliations).values({ userId: ids.moderator!, shopId: ids.rival!, relationship: 'Owner' });
    const r = await takeAction(db, {
      adminUserId: ids.moderator!,
      action: 'hide-all-photos',
      shopSlug: slug('added'),
      reason: 'Photos of another shop',
    });
    expect(r.status).toBe('scheduled');
    if (r.status === 'scheduled') expect(r.flags).toContain(FLAG_RIVAL);
  });

  it("approves or returns an added shop's page details (decision 0023)", async () => {
    const draft = {
      tagline: 'Mugs',
      hours: Array.from({ length: 7 }, () => ({ open: '10:00', close: '17:00', closed: false })),
    };
    await db
      .insert(shopContent)
      .values({ shopId: ids.added!, tagline: 'Mugs', draft, publishedAt: new Date(), review: 'pending' });
    const back = await takeAction(db, {
      adminUserId: ids.moderator!,
      action: 'send-to-owner',
      shopSlug: slug('added'),
      reason: 'Please describe the shop rather than a sale.',
    });
    expect(back).toMatchObject({ status: 'done', after: 'Sent back to the owner' });
    let [c] = await db.select().from(shopContent).where(eq(shopContent.shopId, ids.added!));
    expect(c).toMatchObject({ review: 'returned', reviewNote: 'Please describe the shop rather than a sale.' });

    await db.update(shopContent).set({ review: 'pending' }).where(eq(shopContent.shopId, ids.added!));
    const ok = await takeAction(db, {
      adminUserId: ids.moderator!,
      action: 'approve-content',
      shopSlug: slug('added'),
      reason: 'About the shop and its goods',
    });
    expect(ok).toMatchObject({ status: 'done', after: 'Page details shown' });
    [c] = await db.select().from(shopContent).where(eq(shopContent.shopId, ids.added!));
    expect(c!.review).toBe('approved');
    const [s] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.id, ids.added!)));
    expect(s!.hours).toBe('Mo-Su 10:00-17:00');
    // Nothing waiting: approving again is refused.
    expect(
      await takeAction(db, {
        adminUserId: ids.moderator!,
        action: 'approve-content',
        shopSlug: slug('added'),
        reason: 'again',
      }),
    ).toEqual({ status: 'invalid', reason: 'params' });
  });

  it('stops a scheduled action when the owner objects, and someone else decides it', async () => {
    await db.insert(shopMembers).values({ shopId: ids.appealed!, userId: ids.owner!, role: 'owner' });
    const schedule = async () => {
      const r = await takeAction(db, {
        adminUserId: ids.moderator!,
        action: 'mark-closed',
        shopSlug: slug('appealed'),
        reason: 'Reported closed by two shoppers',
      });
      if (r.status !== 'scheduled') throw new Error(r.status);
      return r.scheduledId;
    };
    const first = await schedule();
    const owner = { id: ids.owner!, email: `owner-${run}@example.org` };
    expect(await objectToScheduled(db, owner, ids.appealed!, first, ' ')).toBe(false);
    expect(await objectToScheduled(db, owner, ids.appealed!, first, "We're open, just new hours")).toBe(true);
    expect((await lastLog(slug('appealed')))[0]).toMatchObject({ kind: 'notice', role: 'Owner' });
    // A countered action never applies on its own.
    await applyDueActions(db, new Date(Date.now() + 30 * 864e5));
    expect((await db.select().from(shops).where(eq(shops.id, ids.appealed!)))[0]!.status).toBe('open');

    const decide = (adminUserId: string, action: 'uphold-appeal' | 'reverse-action', scheduledId: string) =>
      takeAction(db, {
        adminUserId,
        action,
        shopSlug: slug('appealed'),
        reason: 'Checked the hours',
        params: { scheduledId },
      });
    expect((await decide(ids.moderator!, 'reverse-action', first)).status).toBe('blocked'); // they scheduled it
    expect(await decide(ids.super!, 'reverse-action', first)).toMatchObject({ status: 'done' });
    const [w] = await db.select().from(scheduledActions).where(eq(scheduledActions.id, first));
    expect(w!.status).toBe('withdrawn');

    const second = await schedule();
    await objectToScheduled(db, owner, ids.appealed!, second, 'Still open');
    expect(await decide(ids.super!, 'uphold-appeal', second)).toMatchObject({ status: 'done' });
    expect((await db.select().from(shops).where(eq(shops.id, ids.appealed!)))[0]!.status).toBe('closing');
  });

  it('takes emergency actions at once with a reason category, tells the owner, and lets the owner appeal', async () => {
    await db.insert(shopMembers).values({ shopId: ids.emergency!, userId: ids.owner!, role: 'owner' });
    const req = {
      adminUserId: ids.moderator!,
      action: 'emergency-hide' as const,
      shopSlug: slug('emergency'),
      reason: 'Phishing link on the page',
    };
    expect(await takeAction(db, req)).toEqual({ status: 'invalid', reason: 'params' }); // no category
    const r = await takeAction(db, { ...req, params: { category: 'scam-or-fraud' } });
    expect(r).toMatchObject({ status: 'done', reversible: true });
    if (r.status !== 'done') return;
    expect(r.ownerEmails).toEqual([`owner-${run}@example.org`]);
    expect((await db.select().from(shops).where(eq(shops.id, ids.emergency!)))[0]!.pageStatus).toBe('hidden');
    expect((await lastLog(slug('emergency')))[0]!.reason).toBe('[Scam or fraud] Phishing link on the page');

    const owner = { id: ids.owner!, email: `owner-${run}@example.org` };
    expect(await appealAction(db, owner, ids.emergency!, r.undoId!, 'Our account was hacked; we removed it')).toBe(
      true,
    );
    const decide = (adminUserId: string, action: 'uphold-appeal' | 'reverse-action') =>
      takeAction(db, {
        adminUserId,
        action,
        shopSlug: slug('emergency'),
        reason: 'Checked the page',
        params: { undoId: r.undoId! },
      });
    expect((await decide(ids.moderator!, 'reverse-action')).status).toBe('blocked'); // they acted
    expect(await decide(ids.super!, 'reverse-action')).toMatchObject({
      status: 'done',
      after: 'Reversed: the shop is as it was before',
    });
    expect((await db.select().from(shops).where(eq(shops.id, ids.emergency!)))[0]!.pageStatus).toBe('stub');
  });

  it("reverses an emergency freeze in one step, and a super admin's action only by a super admin", async () => {
    const freeze = await takeAction(db, {
      adminUserId: ids.moderator!,
      action: 'emergency-freeze',
      shopSlug: slug('emergency'),
      reason: 'Owner account taken over',
      params: { category: 'account-takeover' },
    });
    if (freeze.status !== 'done') throw new Error(freeze.status);
    expect((await db.select().from(shops).where(eq(shops.id, ids.emergency!)))[0]!.editingFrozenAt).not.toBeNull();
    expect(
      await takeAction(db, {
        adminUserId: ids.moderator!,
        action: 'reverse-action',
        shopSlug: slug('emergency'),
        reason: 'Owner back in control',
        params: { undoId: freeze.undoId! },
      }),
    ).toMatchObject({ status: 'done' });
    expect((await db.select().from(shops).where(eq(shops.id, ids.emergency!)))[0]!.editingFrozenAt).toBeNull();

    const closed = await takeAction(db, {
      adminUserId: ids.super!,
      action: 'mark-closed',
      shopSlug: slug('emergency'),
      reason: 'Owner said so',
    });
    if (closed.status !== 'done') throw new Error(closed.status);
    const reverse = (adminUserId: string) =>
      takeAction(db, {
        adminUserId,
        action: 'reverse-action',
        shopSlug: slug('emergency'),
        reason: 'Wrong shop',
        params: { undoId: closed.undoId! },
      });
    expect((await reverse(ids.moderator!)).status).toBe('blocked');
    expect(await reverse(ids.super!)).toMatchObject({ status: 'done' });
    expect((await db.select().from(shops).where(eq(shops.id, ids.emergency!)))[0]!.status).toBe('open');
    expect((await reverse(ids.super!)).status).toBe('invalid'); // already reversed
  });
});
