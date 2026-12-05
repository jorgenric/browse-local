// Email behind a small interface (decision 0006), shared by the web app and the worker: Postmark by default when
// POSTMARK_TOKEN is set. Without it, mail is written to the log, so an instance being set up still works.
// MAIL_DRIVER=outbox keeps sent mail in memory for the browser tests; never set it on a real instance.
export interface Mail {
  to: string;
  subject: string;
  text: string;
}

const outbox: Mail[] = [];
export const testOutbox = (): Mail[] | null => (process.env.MAIL_DRIVER === 'outbox' ? outbox : null);

export async function sendMail(mail: Mail): Promise<void> {
  if (process.env.MAIL_DRIVER === 'outbox') {
    outbox.push(mail);
    return;
  }
  const token = process.env.POSTMARK_TOKEN;
  if (!token) {
    console.log(`mail (not sent: no POSTMARK_TOKEN) to ${mail.to}: ${mail.subject}\n${mail.text}`);
    return;
  }
  const res = await fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', 'x-postmark-server-token': token },
    body: JSON.stringify({
      From: process.env.MAIL_FROM ?? 'Browse Local <no-reply@example.org>',
      To: mail.to,
      Subject: mail.subject,
      TextBody: mail.text,
      MessageStream: 'outbound',
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`mail not sent: Postmark answered ${res.status}`);
}
