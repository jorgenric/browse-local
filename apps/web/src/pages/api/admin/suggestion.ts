// Confirming or dismissing a shopper's suggestion (B-34, decision 0013).
import type { APIRoute } from 'astro';
import { currentAdmin, decideSuggestion } from '../../../lib/admin.ts';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const who = await currentAdmin(cookies);
  if (!who) return redirect(`/signin/?next=${encodeURIComponent('/admin/')}`, 303);
  const form = await request.formData();
  const f = (k: string) => String(form.get(k) ?? '');
  const r = await decideSuggestion(who.admin, f('id'), f('decision') === 'dismiss' ? 'dismiss' : 'list', {
    reason: f('reason'),
    categoryId: f('categoryId'),
  });
  const ok = r === 'listed' || r === 'dismissed';
  return redirect(`/admin/?${ok ? `done=${r}` : `error=${r}`}&name=${encodeURIComponent(f('name'))}`, 303);
};
