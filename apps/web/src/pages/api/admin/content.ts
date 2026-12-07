// Content edits from the editors (B-35): builds the edit from the form and sends it through the content service,
// which applies it, or for a steward, turns it into a proposal. Proposals are approved or rejected here too.
import type { APIRoute } from 'astro';
import { contentProposals, shops, type ContentEdit, type ShopFixFields } from '@browse-local/db';
import { eq } from 'drizzle-orm';
import { currentAdmin } from '../../../lib/admin.ts';
import { decide, edit, shopForFix } from '../../../lib/content-admin.ts';
import { getDb } from '../../../lib/db.ts';

const lines = (s: string) =>
  s
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);
const num = (s: string) => (s.trim() === '' ? null : Number(s));

function build(form: FormData, f: (k: string) => string, shopId?: string): ContentEdit | null {
  switch (f('kind')) {
    case 'intro':
      return {
        kind: 'intro',
        target: f('target') as 'city' | 'district' | 'neighborhood',
        id: f('id') || undefined,
        text: f('text'),
      };
    case 'district-add':
      return { kind: 'district-add', name: f('name') };
    case 'district-rename':
      return { kind: 'district-rename', id: f('id'), name: f('name') };
    case 'neighborhood-add':
      return { kind: 'neighborhood-add', name: f('name'), districtId: f('districtId') };
    case 'neighborhood-rename':
      return { kind: 'neighborhood-rename', id: f('id'), name: f('name') };
    case 'neighborhood-move':
      return { kind: 'neighborhood-move', id: f('id'), districtId: f('districtId') };
    case 'category-add':
    case 'category-update': {
      const fields = {
        label: f('label'),
        carries: f('carries'),
        color: f('color'),
        examples: lines(f('examples')),
        glyphs: lines(f('glyphs')),
      };
      return f('kind') === 'category-add'
        ? { kind: 'category-add', id: f('id'), fields }
        : { kind: 'category-update', id: f('id'), fields };
    }
    case 'shop-fix': {
      if (!shopId) return null;
      const fields: ShopFixFields = {};
      for (const k of ['name', 'categoryId'] as const) if (form.has(k)) fields[k] = f(k);
      if (form.has('neighborhoodId')) fields.neighborhoodId = f('neighborhoodId') || null;
      for (const k of ['street', 'place', 'phone', 'website'] as const) if (form.has(k)) fields[k] = f(k) || null;
      for (const k of ['streetNumber', 'lat', 'lon'] as const) if (form.has(k)) fields[k] = num(f(k));
      return { kind: 'shop-fix', shopId, fields };
    }
    case 'block-name':
      return {
        kind: 'block-name',
        street: f('street'),
        fromNumber: Number(f('fromNumber')),
        toNumber: Number(f('toNumber')),
        name: f('name'),
        shortName: f('shortName'),
        blurb: f('blurb'),
      };
    case 'block-unname':
      return { kind: 'block-unname', slug: f('slug') };
    case 'block-hide':
      return { kind: 'block-hide', slug: f('slug') };
    case 'block-unhide':
      return { kind: 'block-unhide', slug: f('slug') };
    case 'collection-save':
      return {
        kind: 'collection-save',
        id: f('id') || undefined,
        title: f('title'),
        note: f('note'),
        neighborhoodId: f('neighborhoodId') || null,
        categoryIds: form.getAll('categoryIds').map(String),
        live: form.get('live') === 'on',
      };
    case 'collection-delete':
      return { kind: 'collection-delete', id: f('id') };
    default:
      return null;
  }
}

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const who = await currentAdmin(cookies);
  if (!who) return redirect(`/signin/?next=${encodeURIComponent('/admin/content/')}`, 303);
  const form = await request.formData();
  const f = (k: string) => String(form.get(k) ?? '');
  const back = f('back').startsWith('/admin/content/') ? f('back') : '/admin/content/';
  const go = (q: Record<string, string>) =>
    redirect(`${back}${back.includes('?') ? '&' : '?'}${new URLSearchParams(q)}`, 303);

  if (f('proposal')) {
    const [p] = await getDb()!
      .select()
      .from(contentProposals)
      .where(eq(contentProposals.id, f('proposal')));
    if (!p) return go({ error: 'missing' });
    const e = p.edit as unknown as ContentEdit;
    const slug =
      e.kind === 'shop-fix'
        ? (await getDb()!.select({ slug: shops.slug }).from(shops).where(eq(shops.id, e.shopId)))[0]?.slug
        : undefined;
    const r = await decide(who.admin.id, p.id, f('decision') === 'reject' ? 'reject' : 'approve', f('reason'), e, slug);
    return r.status === 'invalid'
      ? go({ error: r.reason })
      : go({ done: f('decision') === 'reject' ? 'rejected' : 'approved', what: r.summary });
  }

  const shop = f('kind') === 'shop-fix' ? await shopForFix(f('slug')) : null;
  const e = build(form, f, shop?.id);
  if (!e) return go({ error: 'input' });
  const r = await edit(who.admin.id, e, f('reason'), shop?.slug);
  if (r.status === 'invalid') return go({ error: r.reason });
  return go({ done: r.status, what: r.summary });
};
