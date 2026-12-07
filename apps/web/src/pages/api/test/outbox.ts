// The browser tests' outbox: the last mail sent to an address. Exists only with MAIL_DRIVER=outbox, which a real
// instance never sets; otherwise this is a 404.
import type { APIRoute } from 'astro';
import { testOutbox } from '../../../lib/mail.ts';
import { testTexts } from '../../../lib/phone.ts';

export const GET: APIRoute = ({ url }) => {
  const outbox = testOutbox();
  if (!outbox) return new Response('Not found', { status: 404 });
  const to = url.searchParams.get('to');
  const mail =
    [...outbox].reverse().find((m) => m.to === to) ?? [...(testTexts() ?? [])].reverse().find((m) => m.to === to);
  return new Response(JSON.stringify(mail ?? null), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
};
