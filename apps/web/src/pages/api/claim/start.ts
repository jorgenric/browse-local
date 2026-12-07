// Starts a claim (B-29): checks the agreement, then sends a code to the shop's own channel or records a request for
// another way.
import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../lib/auth.ts';
import { loadClaimShop, requestAnotherWay, startClaim, type Intent, type OtherMethod } from '../../../lib/claims.ts';

const OTHER = ['vouch', 'steward', 'postcard', 'registry'];

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const user = await getSessionUser(cookies);
  const shop = await loadClaimShop(String(form.get('slug') ?? ''), user?.id);
  if (!shop) return new Response('Not found', { status: 404 });
  const back = (q: string) => redirect(`/shop/${shop.slug}/claim/?${q}`, 303);
  if (!user?.complete) return redirect(`/signin/?next=${encodeURIComponent(`/shop/${shop.slug}/claim/`)}`, 303);
  if (![0, 1, 2, 3].every((i) => form.get(`agree${i}`))) return back('error=agree');
  const intent: Intent =
    shop.pageStatus === 'claimed' ? (form.get('intent') === 'dispute' ? 'dispute' : 'transfer') : 'new';
  const method = String(form.get('method') ?? '');
  if (method === 'other') {
    const other = String(form.get('other') ?? '');
    if (!OTHER.includes(other)) return back('error=method');
    const r = await requestAnotherWay(user, shop, other as OtherMethod, intent);
    return r.ok ? back('done=requested') : back(`error=${r.reason}`);
  }
  if (method !== 'phone' && method !== 'domain-email') return back('error=method');
  const channel = form.get('channel') === 'call' ? 'call' : 'sms';
  const r = await startClaim(user, shop, method, intent, String(form.get('localPart') ?? '').trim(), channel);
  return r.ok ? redirect(`/shop/${shop.slug}/claim/code/?claim=${r.claimId}`, 303) : back(`error=${r.reason}`);
};
