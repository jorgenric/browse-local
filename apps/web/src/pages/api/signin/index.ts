// Sends a sign-in link (B-28). Rate-limited per email and per network; the reply never says whether an account exists.
import type { APIRoute } from 'astro';
import { t } from '../../../i18n/index.ts';
import { createSignInLink, normalizeEmail, safeNext, validEmail } from '../../../lib/auth.ts';
import { sendMail } from '../../../lib/mail.ts';
import { allow } from '../../../lib/rate-limit.ts';
import { getSettings } from '../../../lib/settings.ts';
import { siteOrigin } from '../../../lib/site.ts';

export const POST: APIRoute = async ({ request, url, clientAddress, redirect }) => {
  const form = await request.formData();
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const next = safeNext(String(form.get('next') ?? '/'));
  const back = (q: string) => redirect(`/signin/?next=${encodeURIComponent(next)}&${q}`, 303);
  if (!validEmail(email)) return back('error=email');
  if (!(await allow('signinPerNetwork', clientAddress)) || !(await allow('signinPerEmail', email)))
    return back('error=limit');
  const token = await createSignInLink(email, next);
  const site = (await getSettings()).siteName;
  await sendMail({
    to: email,
    subject: t('signin.mailSubject', { site }),
    text: t('signin.mailText', { site, link: `${siteOrigin(url)}/signin/verify/?token=${token}` }),
  });
  return back('sent=1');
};
