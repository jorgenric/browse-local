// An admin's action on a shop (B-34), from the queue or a shop's page: always through the action service (B-33),
// which checks, applies or schedules, and logs. The admin page shows what happened.
import type { APIRoute } from 'astro';
import { ACTIONS, type ActionId } from '@browse-local/rules';
import { act } from '../../../lib/admin-actions.ts';
import { currentAdmin } from '../../../lib/admin.ts';
import { siteOrigin } from '../../../lib/site.ts';

const PARAMS = ['photoId', 'updateId', 'reportId', 'claimId', 'scheduledId', 'undoId', 'category'] as const;

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const who = await currentAdmin(cookies);
  if (!who) return redirect(`/signin/?next=${encodeURIComponent('/admin/')}`, 303);
  const form = await request.formData();
  const f = (k: string) => String(form.get(k) ?? '');
  const back = f('back').startsWith('/admin/') ? f('back') : '/admin/';
  const join = (q: string) => `${back}${back.includes('?') ? '&' : '?'}${q}`;
  const action = f('action') as ActionId;
  if (!(action in ACTIONS)) return redirect(join('error=action'), 303);
  const params = Object.fromEntries(PARAMS.filter((k) => f(k)).map((k) => [k, f(k)]));
  const r = await act(
    { adminUserId: who.admin.id, action, shopSlug: f('slug'), reason: f('reason'), params },
    siteOrigin(url),
  );
  const q = new URLSearchParams({ shop: f('slug'), action });
  if (r.status === 'done') q.set('done', 'done');
  else if (r.status === 'scheduled') {
    q.set('done', 'scheduled');
    q.set('date', r.effectiveAt.toISOString().slice(0, 10));
  } else if (r.status === 'blocked') {
    q.set('done', 'blocked');
    q.set('why', r.reason);
    if (r.routedTo) q.set('to', r.routedTo.name);
  } else q.set('error', r.reason);
  return redirect(join(q.toString()), 303);
};
