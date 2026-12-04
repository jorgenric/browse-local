// Content edits (B-35, decision 0034): what admins maintain that can't be generated: intro text, districts and
// neighborhoods, categories, shop fixes, shopping blocks and collections. Content edits can't harm a shop, so they're
// never flagged (packages/rules contentDecision); stewards propose and a different admin who isn't a steward approves.
// Districts, neighborhoods and categories shape the whole site, so only region admins and super admins make or approve
// those. Every edit has a reason and goes in the admin log with the change.
import { blockSlug, canApprove, contentDecision, slugify, type AdminUser } from '@browse-local/rules';
import { and, eq, inArray } from 'drizzle-orm';
import { loadAdminUser } from './actions.ts';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import {
  categories,
  collectionCategories,
  collections,
  contentProposals,
  districts,
  hiddenBlocks,
  instanceSettings,
  neighborhoods,
  RESERVED_SLUGS,
  shoppingBlocks,
  shops,
} from './schema.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ShopFixFields {
  name?: string;
  categoryId?: string;
  neighborhoodId?: string | null;
  streetNumber?: number | null;
  street?: string | null;
  place?: string | null;
  lat?: number | null;
  lon?: number | null;
  phone?: string | null;
  website?: string | null;
}

export interface CategoryFields {
  label: string;
  carries: string;
  color: string;
  examples: readonly string[];
  glyphs: readonly string[];
}

export type ContentEdit =
  | { kind: 'intro'; target: 'city' | 'district' | 'neighborhood'; id?: string; text: string }
  | { kind: 'district-add'; name: string }
  | { kind: 'district-rename'; id: string; name: string }
  | { kind: 'neighborhood-add'; name: string; districtId: string }
  | { kind: 'neighborhood-rename'; id: string; name: string }
  | { kind: 'neighborhood-move'; id: string; districtId: string }
  | { kind: 'category-add'; id: string; fields: CategoryFields }
  | { kind: 'category-update'; id: string; fields: CategoryFields }
  | { kind: 'shop-fix'; shopId: string; fields: ShopFixFields }
  | {
      kind: 'block-name';
      street: string;
      fromNumber: number;
      toNumber: number;
      name: string;
      shortName: string;
      blurb: string;
    }
  | { kind: 'block-unname'; slug: string }
  | { kind: 'block-hide'; slug: string }
  | { kind: 'block-unhide'; slug: string }
  | {
      kind: 'collection-save';
      id?: string;
      title: string;
      note: string;
      neighborhoodId: string | null;
      categoryIds: string[];
      live: boolean;
    }
  | { kind: 'collection-delete'; id: string };

const STRUCTURAL: ContentEdit['kind'][] = [
  'district-add',
  'district-rename',
  'neighborhood-add',
  'neighborhood-rename',
  'neighborhood-move',
  'category-add',
  'category-update',
];
const canStructure = (a: AdminUser) => a.role === 'Region admin' || a.role === 'Super admin';

export type ContentResult =
  | { status: 'applied'; summary: string }
  | { status: 'proposed'; summary: string; proposalId: string }
  | { status: 'invalid'; reason: 'reason' | 'not-admin' | 'role' | 'input' | 'missing' | 'taken' };

class InputError extends Error {
  constructor(public why: 'input' | 'missing' | 'taken') {
    super(why);
  }
}

const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);
const COLOR = /^#[0-9a-f]{6}$/i;

/** Plain words for the log and the proposals list. */
export function summarize(e: ContentEdit): { summary: string; target: string } {
  switch (e.kind) {
    case 'intro':
      return {
        summary: `Intro text for ${e.target === 'city' ? 'the city page' : `a ${e.target}`}`,
        target: e.id ?? 'city',
      };
    case 'district-add':
      return { summary: `Add district "${e.name}"`, target: slugify(e.name) };
    case 'district-rename':
      return { summary: `Rename district to "${e.name}"`, target: e.id };
    case 'neighborhood-add':
      return { summary: `Add neighborhood "${e.name}"`, target: slugify(e.name) };
    case 'neighborhood-rename':
      return { summary: `Rename neighborhood to "${e.name}"`, target: e.id };
    case 'neighborhood-move':
      return { summary: 'Move a neighborhood to another district', target: e.id };
    case 'category-add':
      return { summary: `Add category "${e.fields.label}"`, target: e.id };
    case 'category-update':
      return { summary: `Edit category "${e.fields.label}"`, target: e.id };
    case 'shop-fix':
      return { summary: `Fix shop details: ${Object.keys(e.fields).join(', ')}`, target: e.shopId };
    case 'block-name':
      return { summary: `Name shopping block "${e.name}"`, target: blockSlug(e.street, e.fromNumber) };
    case 'block-unname':
      return { summary: 'Remove a shopping block name', target: e.slug };
    case 'block-hide':
      return { summary: 'Hide a found shopping block', target: e.slug };
    case 'block-unhide':
      return { summary: 'Show a hidden shopping block', target: e.slug };
    case 'collection-save':
      return { summary: `${e.id ? 'Edit' : 'Add'} collection "${e.title}"`, target: e.id ?? slugify(e.title) };
    case 'collection-delete':
      return { summary: 'Delete a collection', target: e.id };
  }
}

async function apply(tx: Tx, e: ContentEdit): Promise<{ before: string; after: string }> {
  switch (e.kind) {
    case 'intro': {
      const text = e.text.trim().slice(0, 1200) || null;
      if (e.target === 'city') {
        const [s] = await tx.select({ intro: instanceSettings.intro }).from(instanceSettings);
        if (!s) throw new InputError('missing');
        await tx.update(instanceSettings).set({ intro: text });
        return { before: s.intro ?? '', after: text ?? '' };
      }
      const table = e.target === 'district' ? districts : neighborhoods;
      const [row] = await tx
        .select({ intro: table.intro })
        .from(table)
        .where(eq(table.id, e.id ?? ''));
      if (!row) throw new InputError('missing');
      await tx.update(table).set({ intro: text }).where(eq(table.id, e.id!));
      return { before: row.intro ?? '', after: text ?? '' };
    }
    case 'district-add': {
      const name = clean(e.name, 60);
      const slug = slugify(name);
      if (!slug || (RESERVED_SLUGS as readonly string[]).includes(slug)) throw new InputError('input');
      const [hit] = await tx.select({ id: districts.id }).from(districts).where(eq(districts.slug, slug));
      if (hit) throw new InputError('taken');
      await tx.insert(districts).values({ slug, name });
      return { before: '', after: name };
    }
    case 'district-rename': {
      // The page address stays the same, so links keep working; only the name shown changes.
      const name = clean(e.name, 60);
      if (!name) throw new InputError('input');
      const [d] = await tx.select().from(districts).where(eq(districts.id, e.id));
      if (!d) throw new InputError('missing');
      await tx.update(districts).set({ name }).where(eq(districts.id, e.id));
      return { before: d.name, after: name };
    }
    case 'neighborhood-add': {
      const name = clean(e.name, 60);
      const slug = slugify(name);
      if (!slug) throw new InputError('input');
      const [d] = await tx.select({ id: districts.id }).from(districts).where(eq(districts.id, e.districtId));
      if (!d) throw new InputError('missing');
      const [hit] = await tx.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.slug, slug));
      if (hit) throw new InputError('taken');
      await tx.insert(neighborhoods).values({ slug, name, districtId: d.id });
      return { before: '', after: name };
    }
    case 'neighborhood-rename': {
      // The old name is kept as an alias (decision 0018), so shops, seed files and links that use it still match.
      const name = clean(e.name, 60);
      if (!name) throw new InputError('input');
      const [h] = await tx.select().from(neighborhoods).where(eq(neighborhoods.id, e.id));
      if (!h) throw new InputError('missing');
      const aliases = [...new Set([...h.aliases, h.name])].filter((a) => a !== name);
      await tx.update(neighborhoods).set({ name, aliases }).where(eq(neighborhoods.id, e.id));
      return { before: h.name, after: name };
    }
    case 'neighborhood-move': {
      const [h] = await tx.select().from(neighborhoods).where(eq(neighborhoods.id, e.id));
      const [d] = await tx.select().from(districts).where(eq(districts.id, e.districtId));
      if (!h || !d) throw new InputError('missing');
      await tx.update(neighborhoods).set({ districtId: d.id }).where(eq(neighborhoods.id, e.id));
      return { before: h.districtId ?? '', after: d.name };
    }
    case 'category-add':
    case 'category-update': {
      const f = e.fields;
      const fields = {
        label: clean(f.label, 40),
        carries: clean(f.carries, 200),
        color: f.color,
        examples: f.examples
          .map((x) => clean(x, 40))
          .filter(Boolean)
          .slice(0, 30),
        glyphs: f.glyphs
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 4),
      };
      if (!fields.label || !fields.carries || !COLOR.test(fields.color)) throw new InputError('input');
      if (e.kind === 'category-add') {
        const id = slugify(e.id || fields.label);
        if (!id) throw new InputError('input');
        const [hit] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
        if (hit) throw new InputError('taken');
        await tx.insert(categories).values({ id, ...fields, addedByAdmins: true, sortOrder: 100 });
        return { before: '', after: fields.label };
      }
      const [c] = await tx.select().from(categories).where(eq(categories.id, e.id));
      if (!c) throw new InputError('missing');
      await tx.update(categories).set(fields).where(eq(categories.id, e.id));
      return { before: c.label, after: fields.label };
    }
    case 'shop-fix': {
      const [s] = await tx.select().from(shops).where(eq(shops.id, e.shopId));
      if (!s) throw new InputError('missing');
      const f = e.fields;
      const set: Partial<typeof shops.$inferInsert> = {};
      if (f.name !== undefined) {
        const name = clean(f.name, 100);
        if (name.length < 2) throw new InputError('input');
        set.name = name;
      }
      if (f.categoryId !== undefined) {
        const [c] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, f.categoryId));
        if (!c) throw new InputError('input');
        set.categoryId = c.id;
      }
      if (f.neighborhoodId !== undefined) {
        if (f.neighborhoodId) {
          const [h] = await tx
            .select({ id: neighborhoods.id })
            .from(neighborhoods)
            .where(eq(neighborhoods.id, f.neighborhoodId));
          if (!h) throw new InputError('input');
        }
        set.neighborhoodId = f.neighborhoodId;
      }
      if (f.streetNumber !== undefined) set.streetNumber = f.streetNumber;
      if (f.street !== undefined) set.street = f.street ? clean(f.street, 100) : null;
      if (f.place !== undefined) set.place = f.place ? clean(f.place, 200) : null;
      for (const k of ['lat', 'lon'] as const)
        if (f[k] !== undefined) {
          const v = f[k];
          if (v !== null && (!Number.isFinite(v) || Math.abs(v) > (k === 'lat' ? 90 : 180)))
            throw new InputError('input');
          set[k] = v;
        }
      if (f.phone !== undefined) set.phone = f.phone ? clean(f.phone, 30) : null;
      if (f.website !== undefined) {
        if (f.website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(f.website)) throw new InputError('input');
        set.website = f.website || null;
      }
      if (!Object.keys(set).length) throw new InputError('input');
      // Corrected facts are the admins' now; owners' own edits and later imports know where each came from.
      const sources = { ...s.factSources };
      for (const k of Object.keys(set)) sources[k] = 'admin';
      await tx
        .update(shops)
        .set({ ...set, factSources: sources })
        .where(eq(shops.id, s.id));
      const before = Object.keys(set)
        .map((k) => `${k}: ${String(s[k as keyof typeof s] ?? '')}`)
        .join('; ');
      const after = Object.entries(set)
        .map(([k, v]) => `${k}: ${String(v ?? '')}`)
        .join('; ');
      return { before, after };
    }
    case 'block-name': {
      const name = clean(e.name, 80);
      const shortName = clean(e.shortName, 40) || name;
      const street = clean(e.street, 100);
      if (!name || !street || !(e.toNumber > e.fromNumber)) throw new InputError('input');
      const slug = blockSlug(street, e.fromNumber);
      const row = {
        street,
        fromNumber: e.fromNumber,
        toNumber: e.toNumber,
        name,
        shortName,
        blurb: clean(e.blurb, 400),
      };
      await tx
        .insert(shoppingBlocks)
        .values({ slug, ...row })
        .onConflictDoUpdate({ target: shoppingBlocks.slug, set: row });
      return { before: '', after: `${name} (${street} ${e.fromNumber}–${e.toNumber})` };
    }
    case 'block-unname': {
      const r = await tx.delete(shoppingBlocks).where(eq(shoppingBlocks.slug, e.slug)).returning();
      if (!r.length) throw new InputError('missing');
      return { before: r[0]!.name, after: 'Found in the shop data again' };
    }
    case 'block-hide':
      await tx.insert(hiddenBlocks).values({ slug: e.slug }).onConflictDoNothing();
      return { before: 'Shown', after: 'Hidden' };
    case 'block-unhide': {
      const r = await tx.delete(hiddenBlocks).where(eq(hiddenBlocks.slug, e.slug)).returning();
      if (!r.length) throw new InputError('missing');
      return { before: 'Hidden', after: 'Shown' };
    }
    case 'collection-save': {
      const title = clean(e.title, 80);
      if (!title) throw new InputError('input');
      const cats = e.categoryIds.length
        ? await tx.select({ id: categories.id }).from(categories).where(inArray(categories.id, e.categoryIds))
        : [];
      if (!cats.length) throw new InputError('input');
      const row = { title, note: clean(e.note, 300) || null, neighborhoodId: e.neighborhoodId || null, live: e.live };
      let id = e.id;
      if (id) {
        const r = await tx.update(collections).set(row).where(eq(collections.id, id)).returning({ id: collections.id });
        if (!r.length) throw new InputError('missing');
      } else {
        let slug = slugify(title);
        for (
          let n = 2;
          (await tx.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug))).length;
          n++
        )
          slug = `${slugify(title)}-${n}`;
        const [c] = await tx
          .insert(collections)
          .values({ slug, ...row })
          .returning({ id: collections.id });
        id = c!.id;
      }
      await tx.delete(collectionCategories).where(eq(collectionCategories.collectionId, id));
      await tx.insert(collectionCategories).values(cats.map((c) => ({ collectionId: id!, categoryId: c.id })));
      return { before: '', after: `${title}: ${cats.map((c) => c.id).join(', ')}${row.live ? '' : ' (not shown)'}` };
    }
    case 'collection-delete': {
      const r = await tx.delete(collections).where(eq(collections.id, e.id)).returning();
      if (!r.length) throw new InputError('missing');
      return { before: r[0]!.title, after: 'Deleted' };
    }
  }
}

async function applyLogged(db: Db, admin: AdminUser, e: ContentEdit, reason: string, proposedBy?: string) {
  const { summary, target } = summarize(e);
  await db.transaction(async (tx) => {
    const r = await apply(tx, e);
    await appendLog(tx, {
      actorId: admin.id,
      actorName: admin.name,
      role: admin.role,
      region: admin.homeLabel,
      action: proposedBy ? `Approved: ${summary}` : summary,
      target,
      targetName: summary,
      before: r.before,
      after: r.after,
      reason,
    });
  });
  return summary;
}

const fail = (err: unknown): ContentResult => {
  if (err instanceof InputError) return { status: 'invalid', reason: err.why };
  throw err;
};

/** Makes an edit, or for a steward, proposes it. */
export async function editContent(
  db: Db,
  adminUserId: string,
  edit: ContentEdit,
  reasonIn: string,
): Promise<ContentResult> {
  const reason = reasonIn.trim();
  if (reason.length < 3) return { status: 'invalid', reason: 'reason' };
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const structural = STRUCTURAL.includes(edit.kind);
  if (contentDecision(admin).propose) {
    const { summary, target } = summarize(edit);
    const id = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(contentProposals)
        .values({ edit: edit as unknown as Record<string, unknown>, summary, reason, proposedBy: admin.id })
        .returning({ id: contentProposals.id });
      await appendLog(tx, {
        actorId: admin.id,
        actorName: admin.name,
        role: admin.role,
        region: admin.homeLabel,
        action: `Proposed: ${summary}`,
        target,
        targetName: summary,
        after: structural ? 'Waiting for a region admin' : 'Waiting for another admin',
        reason,
        kind: 'notice',
      });
      return p!.id;
    });
    return { status: 'proposed', summary, proposalId: id };
  }
  if (structural && !canStructure(admin)) return { status: 'invalid', reason: 'role' };
  try {
    return { status: 'applied', summary: await applyLogged(db, admin, edit, reason) };
  } catch (err) {
    return fail(err);
  }
}

export async function decideProposal(
  db: Db,
  adminUserId: string,
  proposalId: string,
  decision: 'approve' | 'reject',
  reasonIn: string,
): Promise<ContentResult> {
  const reason = reasonIn.trim();
  if (reason.length < 3) return { status: 'invalid', reason: 'reason' };
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const [p] = await db.select().from(contentProposals).where(eq(contentProposals.id, proposalId));
  if (!p || p.status !== 'pending') return { status: 'invalid', reason: 'missing' };
  if (!canApprove(admin, p.proposedBy ?? '').ok) return { status: 'invalid', reason: 'role' };
  const edit = p.edit as unknown as ContentEdit;
  if (STRUCTURAL.includes(edit.kind) && !canStructure(admin)) return { status: 'invalid', reason: 'role' };
  const done = () =>
    db
      .update(contentProposals)
      .set({ status: decision === 'approve' ? 'approved' : 'rejected', decidedBy: admin.id, decidedAt: new Date() })
      .where(and(eq(contentProposals.id, p.id), eq(contentProposals.status, 'pending')));
  if (decision === 'reject') {
    await db.transaction(async (tx) => {
      await appendLog(tx, {
        actorId: admin.id,
        actorName: admin.name,
        role: admin.role,
        region: admin.homeLabel,
        action: `Rejected: ${p.summary}`,
        target: summarize(edit).target,
        targetName: p.summary,
        after: 'Not made',
        reason,
        kind: 'notice',
      });
    });
    await done();
    return { status: 'applied', summary: p.summary };
  }
  try {
    const summary = await applyLogged(db, admin, edit, `${reason} (proposed: ${p.reason})`, p.proposedBy ?? '');
    await done();
    return { status: 'applied', summary };
  } catch (err) {
    return fail(err);
  }
}
