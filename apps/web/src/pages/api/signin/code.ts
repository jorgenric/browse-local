// Checks a super admin's authenticator code (decision 0026), rate-limited per account.
import type { APIRoute } from 'astro';
import { completeSecondFactor, getSessionUser, safeNext } from '../../../lib/auth.ts';
import { allow } from '../../../lib/rate-limit.ts';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const next = safeNext(String(form.get('next') ?? '/'));
  const key = String(form.get('key') ?? '') || undefined;
  const user = await getSessionUser(cookies);
  if (!user) return redirect(`/signin/?next=${encodeURIComponent(next)}`, 303);
  const again = (error: string) =>
    redirect(
      `/signin/code/?next=${encodeURIComponent(next)}&error=${error}${key ? `&key=${encodeURIComponent(key)}` : ''}`,
      303,
    );
  if (!(await allow('codesPerUser', user.id))) return again('limit');
  if (!(await completeSecondFactor(cookies, String(form.get('code') ?? '').trim(), key))) return again('code');
  // Just set up the app: make recovery codes before anything else (T-25).
  return redirect(key ? `/account/?setup=1&next=${encodeURIComponent(next)}` : next, 303);
};
