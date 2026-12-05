// Signing up for a region digest (B-39): sends a confirmation link; nothing else is sent until it's used.
import type { APIRoute } from 'astro';
import { signUpForDigest, type DigestScope } from '@browse-local/db';
import { t } from '../../i18n/index.ts';
import { normalizeEmail, validEmail } from '../../lib/auth.ts';
import { getDb } from '../../lib/db.ts';
import { sendMail } from '../../lib/mail.ts';
import { allow } from '../../lib/rate-limit.ts';
import { getSettings } from '../../lib/settings.ts';
import { siteOrigin } from '../../lib/site.ts';

export const POST: APIRoute = async ({ request, clientAddress, redirect, url }) => {
  const form = await request.formData();
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const kind = String(form.get('kind') ?? 'city');
  const id = String(form.get('id') ?? '');
  const back = (q: string) => redirect(`/digest/?${q}`, 303);
  if (!validEmail(email)) return back('error=email');
  if (!(await allow('signinPerNetwork', clientAddress)) || !(await allow('signinPerEmail', `digest:${email}`)))
    return back('error=limit');
  const scope: DigestScope =
    kind === 'district' && /^[0-9a-f-]{36}$/.test(id)
      ? { kind: 'district', id }
      : kind === 'hood' && /^[0-9a-f-]{36}$/.test(id)
        ? { kind: 'hood', id }
        : { kind: 'city' };
  const r = await signUpForDigest(getDb()!, email, scope);
  if ('token' in r)
    await sendMail({
      to: email,
      subject: t('digest.confirmSubject', { site: (await getSettings()).siteName }),
      text: t('digest.confirmText', { link: `${siteOrigin(url)}/digest/confirm/?token=${r.token}` }),
    });
  // The same answer either way, so the form can't show who's signed up.
  return back('sent=1');
};
