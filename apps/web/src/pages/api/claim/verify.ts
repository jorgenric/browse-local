// Checks a claim code (B-29) and applies the claim: live at once, a 14-day change of hands, or a dispute.
import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../lib/auth.ts';
import { purge, pagesFor } from '../../../lib/cache.ts';
import { loadClaimShop, ownersOf, verifyClaim } from '../../../lib/claims.ts';
import { sendMail } from '../../../lib/mail.ts';
import { siteOrigin } from '../../../lib/site.ts';
import { t } from '../../../i18n/index.ts';
import { clearPlacesCache, getPlaces } from '../../../lib/places.ts';
import { clearSearchIndex } from '../../../lib/search-index.ts';

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const form = await request.formData();
  const slug = String(form.get('slug') ?? '');
  const claimId = String(form.get('claim') ?? '');
  const user = await getSessionUser(cookies);
  if (!user?.complete) return redirect(`/signin/?next=${encodeURIComponent(`/shop/${slug}/claim/`)}`, 303);
  const r = await verifyClaim(user, claimId, String(form.get('code') ?? ''));
  if (!r.ok) {
    return redirect(
      r.reason === 'code'
        ? `/shop/${slug}/claim/code/?claim=${claimId}&error=code`
        : `/shop/${slug}/claim/?error=${r.reason}`,
      303,
    );
  }
  if (r.intent === 'new' && r.listed !== false) {
    // Read places afresh, so a shop that was just listed has its pages (and its neighborhood's) cleared too.
    clearPlacesCache();
    clearSearchIndex();
    const places = await getPlaces();
    if (places) await purge(pagesFor({ kind: 'shop', slug }, places));
  }
  // The page's owners and editors hear at once, and can approve or object in their owner tools (decision 0037).
  if (r.intent === 'transfer') {
    const shop = await loadClaimShop(slug);
    if (shop)
      for (const o of await ownersOf(shop.id))
        if (o.userId !== user.id)
          await sendMail({
            to: o.email,
            subject: t('owners.pendingSubject', { shop: shop.name }),
            text: t('owners.pendingText', {
              email: user.email,
              shop: shop.name,
              date: r.pendingUntil!.toISOString().slice(0, 10),
              link: `${siteOrigin(url)}/shop/${slug}/owner/#owners`,
            }),
          });
  }
  if (r.added) return redirect(r.listed ? `/shop/${slug}/build/?done=added` : '/add/?done=review', 303);
  const q =
    r.intent === 'transfer'
      ? `claimed=transfer&until=${r.pendingUntil!.toISOString().slice(0, 10)}`
      : `claimed=${r.intent}`;
  return redirect(`/shop/${slug}/?${q}`, 303);
};
