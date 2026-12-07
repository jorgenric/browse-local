// Email behind a small interface (decision 0006), shared by the web app and the worker: Postmark by default when
// POSTMARK_TOKEN is set. Without it, mail is written to the log, so an instance being set up still works.
// MAIL_DRIVER=outbox keeps sent mail in memory for the browser tests; never set it on a real instance.
// The token and sender come from the instance settings (the admin settings page, else the environment): the web app
// and the worker hand their setting() lookup to useMailSettings().
export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface MailSettings {
  token?: string;
  from?: string;
}

const outbox: Mail[] = [];
export const testOutbox = (): Mail[] | null => (process.env.MAIL_DRIVER === 'outbox' ? outbox : null);

let lookup: (key: string) => string | undefined = (key) => process.env[key] || undefined;
/** Where the token and sender come from: the instance settings in the apps, the environment by default. */
export function useMailSettings(fn: (key: string) => string | undefined): void {
  lookup = fn;
}

export const mailSettings = (): MailSettings => ({ token: lookup('POSTMARK_TOKEN'), from: lookup('MAIL_FROM') });

export function sendMail(mail: Mail): Promise<void> {
  return sendMailWith(mailSettings(), mail);
}

/** Sends with the given settings, e.g. to test new ones before they're saved. Throws when Postmark refuses. */
export async function sendMailWith(settings: MailSettings, mail: Mail): Promise<void> {
  if (process.env.MAIL_DRIVER === 'outbox') {
    outbox.push(mail);
    return;
  }
  if (!settings.token) {
    console.log(`mail (not sent: no POSTMARK_TOKEN) to ${mail.to}: ${mail.subject}\n${mail.text}`);
    return;
  }
  const res = await fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'x-postmark-server-token': settings.token,
    },
    body: JSON.stringify({
      From: settings.from || 'Browse Local <no-reply@example.org>',
      To: mail.to,
      Subject: mail.subject,
      TextBody: mail.text,
      MessageStream: 'outbound',
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { Message?: string };
    throw new Error(`mail not sent: Postmark answered ${res.status}${body.Message ? ` (${body.Message})` : ''}`);
  }
}
