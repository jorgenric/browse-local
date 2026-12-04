// "Something wrong on this page?" (B-22): a private report to the admins. Works as a plain form post, so it needs no
// JavaScript. Never public; the reporter is stored only as a salted hash.
import type { APIRoute } from 'astro';
import { reports, shops } from '@browse-local/db';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../lib/db.ts';
import { saltedHash } from '../../lib/hashing.ts';
import { reportPhoto } from '../../lib/photos.ts';
import { allow } from '../../lib/rate-limit.ts';

export const REPORT_KINDS = ['closed', 'moved', 'wrong-info', 'not-independent', 'photo', 'other'] as const;

export const POST: APIRoute = async ({ request, clientAddress, redirect }) => {
  const form = await request.formData();
  const slug = String(form.get('slug') ?? '');
  const kind = String(form.get('kind') ?? '');
  const note = String(form.get('note') ?? '')
    .trim()
    .slice(0, 500);
  const db = getDb();
  if (!db || !(REPORT_KINDS as readonly string[]).includes(kind)) return new Response('Bad request', { status: 400 });
  if (!(await allow('reportsPerNetwork', clientAddress)))
    return new Response('Too many reports for now. Try again later.', { status: 429 });
  const [shop] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(and(eq(shops.slug, slug), eq(shops.reviewStatus, 'listed')))
    .limit(1);
  if (!shop) return new Response('Not found', { status: 404 });
  const reporterHash = saltedHash(`${clientAddress}|${request.headers.get('user-agent') ?? ''}`);
  const photoId = String(form.get('photoId') ?? '');
  if (kind === 'photo' && photoId) {
    if (!/^[0-9a-f-]{36}$/.test(photoId) || !(await reportPhoto(shop.id, photoId, reporterHash)))
      return new Response('Not found', { status: 404 });
    return redirect(`/shop/${encodeURIComponent(slug)}/?reported=photo#photos-h`, 303);
  }
  await db.insert(reports).values({ shopId: shop.id, kind, note: note || null, reporterHash });
  return redirect(`/shop/${encodeURIComponent(slug)}/?reported=1#report`, 303);
};
