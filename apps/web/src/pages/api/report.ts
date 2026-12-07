// "Something wrong on this page?" (B-22): a private report to the admins. Works as a plain form post, so it needs no
// JavaScript. Never public; the reporter is stored only as a salted hash.
import type { APIRoute } from 'astro';
import { fileReport, shops } from '@browse-local/db';
import { t, type MessageKey } from '../../i18n/index.ts';
import { sendMail } from '../../lib/mail.ts';
import { siteOrigin } from '../../lib/site.ts';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../lib/db.ts';
import { saltedHash } from '../../lib/hashing.ts';
import { reportPhoto } from '../../lib/photos.ts';
import { allow } from '../../lib/rate-limit.ts';

export const REPORT_KINDS = ['closed', 'moved', 'wrong-info', 'not-independent', 'photo', 'other'] as const;

async function tellOwners(to: string[], shop: { name: string }, slug: string, kind: string, url: URL) {
  for (const email of to)
    await sendMail({
      to: email,
      subject: t('reports.ownerSubject', { shop: shop.name }),
      text: t('reports.ownerText', {
        shop: shop.name,
        kind: t(`shop.reportKinds.${kind}` as MessageKey),
        link: `${siteOrigin(url)}/shop/${slug}/owner/#reports`,
      }),
    });
}

export const POST: APIRoute = async ({ request, clientAddress, redirect, url }) => {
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
    .select({ id: shops.id, name: shops.name })
    .from(shops)
    .where(and(eq(shops.slug, slug), eq(shops.reviewStatus, 'listed')))
    .limit(1);
  if (!shop) return new Response('Not found', { status: 404 });
  const reporterHash = saltedHash(`${clientAddress}|${request.headers.get('user-agent') ?? ''}`);
  const photoId = String(form.get('photoId') ?? '');
  if (kind === 'photo' && photoId) {
    const filed = /^[0-9a-f-]{36}$/.test(photoId) ? await reportPhoto(shop.id, photoId, reporterHash) : null;
    if (!filed) return new Response('Not found', { status: 404 });
    await tellOwners(filed.ownerEmails, shop, slug, kind, url);
    return redirect(`/shop/${encodeURIComponent(slug)}/?reported=photo#photos-h`, 303);
  }
  // Owners see a report first (decision 0005); admins get it at once when the page is unclaimed or it's urgent.
  const filed = await fileReport(db, { shopId: shop.id, kind, note: note || null, reporterHash });
  await tellOwners(filed.ownerEmails, shop, slug, kind, url);
  return redirect(`/shop/${encodeURIComponent(slug)}/?reported=1#report`, 303);
};
