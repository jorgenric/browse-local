// Opening a sign-in link (B-28): uses it once and starts a session; super admins go on to their authenticator code.
import type { APIRoute } from 'astro';
import { setSessionCookie, useSignInLink } from '../../lib/auth.ts';

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const result = await useSignInLink(url.searchParams.get('token') ?? '');
  if (!result.ok) return redirect('/signin/?error=expired', 303);
  setSessionCookie(cookies, result.sessionToken, url.protocol === 'https:');
  return redirect(
    result.needsSecondFactor ? `/signin/code/?next=${encodeURIComponent(result.next)}` : result.next,
    303,
  );
};
