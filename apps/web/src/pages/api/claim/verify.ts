// Checks a claim code (B-29) and applies the claim: live at once, a 14-day change of hands, or a dispute.
import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../lib/auth.ts';
import { purge, pagesFor } from '../../../lib/cache.ts';
import { verifyClaim } from '../../../lib/claims.ts';
import { clearPlacesCache, getPlaces } from '../../../lib/places.ts';
import { clearSearchIndex } from '../../../lib/search-index.ts';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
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
  if (r.added) return redirect(r.listed ? `/shop/${slug}/build/?done=added` : '/add/?done=review', 303);
  const q =
    r.intent === 'transfer'
      ? `claimed=transfer&until=${r.transferEndsAt!.toISOString().slice(0, 10)}`
      : `claimed=${r.intent}`;
  return redirect(`/shop/${slug}/?${q}`, 303);
};
