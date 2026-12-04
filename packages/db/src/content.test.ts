// Content edits against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { decideProposal, editContent } from './content.ts';
import { runMigrations } from './migrate.ts';
import {
  adminLog,
  adminRoles,
  categories,
  collectionCategories,
  collections,
  contentProposals,
  districts,
  hiddenBlocks,
  neighborhoods,
  shoppingBlocks,
  shops,
  users,
} from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('content edits', () => {
  let db: Db;
  let close: () => Promise<void>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `ct-${run}`, label: 'Content test', carries: 'things', color: '#336699' });
    const [d] = await db
      .insert(districts)
      .values({ slug: `ctd-${run}`, name: 'Content District' })
      .returning();
    const [d2] = await db
      .insert(districts)
      .values({ slug: `ctd2-${run}`, name: 'Other District' })
      .returning();
    const [h] = await db
      .insert(neighborhoods)
      .values({ slug: `cth-${run}`, name: 'Old Name', districtId: d!.id })
      .returning();
    const [s] = await db
      .insert(shops)
      .values({
        slug: `cts-${run}`,
        name: 'Fixable Shop',
        source: 'seed',
        reviewStatus: 'listed',
        categoryId: `ct-${run}`,
      })
      .returning();
    Object.assign(ids, { district: d!.id, district2: d2!.id, hood: h!.id, shop: s!.id });
    for (const role of ['Steward', 'Moderator', 'Region admin'] as const) {
      const [u] = await db
        .insert(users)
        .values({ email: `${role.replace(' ', '')}-${run}@example.org`, name: role })
        .returning();
      await db.insert(adminRoles).values({ userId: u!.id, role });
      ids[role] = u!.id;
    }
  });
  afterAll(async () => close?.());

  it('needs a reason, and logs each edit with it', async () => {
    const edit = { kind: 'intro', target: 'district', id: ids.district!, text: 'Where the river bends.' } as const;
    expect(await editContent(db, ids.Moderator!, edit, '')).toEqual({ status: 'invalid', reason: 'reason' });
    expect(await editContent(db, ids.Moderator!, edit, 'First intro')).toMatchObject({ status: 'applied' });
    const [d] = await db.select().from(districts).where(eq(districts.id, ids.district!));
    expect(d!.intro).toBe('Where the river bends.');
    const [last] = await db.select().from(adminLog).orderBy(desc(adminLog.seq)).limit(1);
    expect(last).toMatchObject({
      role: 'Moderator',
      reason: 'First intro',
      after: 'Where the river bends.',
      flags: [],
    });
  });

  it('lets only region admins change districts and neighborhoods, keeping old names as aliases', async () => {
    const rename = { kind: 'neighborhood-rename', id: ids.hood!, name: 'New Name' } as const;
    expect(await editContent(db, ids.Moderator!, rename, 'Community vote')).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    expect(await editContent(db, ids['Region admin']!, rename, 'Community vote')).toMatchObject({ status: 'applied' });
    const [h] = await db.select().from(neighborhoods).where(eq(neighborhoods.id, ids.hood!));
    expect(h).toMatchObject({ name: 'New Name', aliases: ['Old Name'] });
    expect(
      await editContent(
        db,
        ids['Region admin']!,
        { kind: 'neighborhood-move', id: ids.hood!, districtId: ids.district2! },
        'Moved',
      ),
    ).toMatchObject({ status: 'applied' });
    expect(
      await editContent(db, ids['Region admin']!, { kind: 'district-add', name: 'Admin' }, 'Reserved page name'),
    ).toEqual({ status: 'invalid', reason: 'input' });
  });

  it("turns a steward's edit into a proposal that a different, non-steward admin approves", async () => {
    const fix = {
      kind: 'shop-fix',
      shopId: ids.shop!,
      fields: { phone: '(541) 555-0199', streetNumber: 12, street: 'Elm St' },
    } as const;
    const r = await editContent(db, ids.Steward!, fix, 'Called the shop');
    expect(r.status).toBe('proposed');
    if (r.status !== 'proposed') return;
    expect((await db.select().from(shops).where(eq(shops.id, ids.shop!)))[0]!.phone).toBeNull();
    expect(await decideProposal(db, ids.Steward!, r.proposalId, 'approve', 'Looks fine')).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    expect(await decideProposal(db, ids.Moderator!, r.proposalId, 'approve', 'Matches the website')).toMatchObject({
      status: 'applied',
    });
    const [s] = await db.select().from(shops).where(eq(shops.id, ids.shop!));
    expect(s).toMatchObject({ phone: '(541) 555-0199', streetNumber: 12, street: 'Elm St' });
    expect(s!.factSources).toMatchObject({ phone: 'admin', street: 'admin' });
    const [p] = await db.select().from(contentProposals).where(eq(contentProposals.id, r.proposalId));
    expect(p!.status).toBe('approved');
    expect(await decideProposal(db, ids.Moderator!, r.proposalId, 'approve', 'Approve again')).toEqual({
      status: 'invalid',
      reason: 'missing',
    });
  });

  it("needs a region admin to approve a steward's proposed category", async () => {
    const add = {
      kind: 'category-add',
      id: `kites-${run}`,
      fields: { label: 'Kites', carries: 'kites and wind toys', color: '#2a7f62', examples: ['kites'], glyphs: ['🪁'] },
    } as const;
    const r = await editContent(db, ids.Steward!, add, 'Three kite shops now');
    if (r.status !== 'proposed') throw new Error(r.status);
    expect(await decideProposal(db, ids.Moderator!, r.proposalId, 'approve', 'Looks fine')).toEqual({
      status: 'invalid',
      reason: 'role',
    });
    expect(await decideProposal(db, ids['Region admin']!, r.proposalId, 'approve', 'Agreed')).toMatchObject({
      status: 'applied',
    });
    const [c] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, `kites-${run}`));
    expect(c).toMatchObject({ label: 'Kites', addedByAdmins: true });
    expect(
      await editContent(
        db,
        ids['Region admin']!,
        { ...add, id: 'x', fields: { ...add.fields, color: 'blue' } },
        'bad color',
      ),
    ).toEqual({ status: 'invalid', reason: 'input' });
  });

  it('names, hides and restores shopping blocks', async () => {
    const r = await editContent(
      db,
      ids.Moderator!,
      {
        kind: 'block-name',
        street: `Elm ${run} St`,
        fromNumber: 100,
        toNumber: 300,
        name: 'Elm Row',
        shortName: 'Elm Row',
        blurb: 'Three blocks of shops.',
      },
      'Named by the business association',
    );
    expect(r.status).toBe('applied');
    const [b] = await db.select().from(shoppingBlocks).where(eq(shoppingBlocks.name, 'Elm Row'));
    expect(b!.toNumber).toBe(300);
    expect(
      await editContent(db, ids.Moderator!, { kind: 'block-hide', slug: `found-${run}` }, 'Not really a block'),
    ).toMatchObject({ status: 'applied' });
    expect(
      (
        await db
          .select()
          .from(hiddenBlocks)
          .where(eq(hiddenBlocks.slug, `found-${run}`))
      ).length,
    ).toBe(1);
    expect(
      await editContent(db, ids.Moderator!, { kind: 'block-unhide', slug: `found-${run}` }, 'It is'),
    ).toMatchObject({ status: 'applied' });
    expect(await editContent(db, ids.Moderator!, { kind: 'block-unname', slug: b!.slug }, 'Undo')).toMatchObject({
      status: 'applied',
    });
  });

  it('saves and deletes collections', async () => {
    const save = (id?: string) =>
      editContent(
        db,
        ids.Moderator!,
        {
          kind: 'collection-save',
          id,
          title: `Rainy day ${run}`,
          note: 'Indoors',
          neighborhoodId: null,
          categoryIds: [`ct-${run}`],
          live: true,
        },
        'Seasonal',
      );
    expect(await save()).toMatchObject({ status: 'applied' });
    const [c] = await db
      .select()
      .from(collections)
      .where(eq(collections.title, `Rainy day ${run}`));
    expect(
      (await db.select().from(collectionCategories).where(eq(collectionCategories.collectionId, c!.id))).length,
    ).toBe(1);
    expect(await save(c!.id)).toMatchObject({ status: 'applied' });
    expect(
      await editContent(db, ids.Moderator!, { kind: 'collection-delete', id: c!.id }, 'Season over'),
    ).toMatchObject({
      status: 'applied',
    });
    expect((await db.select().from(collections).where(eq(collections.id, c!.id))).length).toBe(0);
  });
});
