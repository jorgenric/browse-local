// One-time codes by text or voice call (claim-flow.md; T-27), behind a small interface like email. With Twilio Verify
// configured (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID, on the admin settings page or the
// server), Twilio makes, sends and checks the
// code: by text, or by a call that reads it aloud, which reaches landlines. It sends from its own carrier-approved
// numbers. Without it, our own code is written to the log, or kept in the test outbox with MAIL_DRIVER=outbox.

import { setting } from '@browse-local/db';

export type PhoneChannel = 'sms' | 'call';

const sent: Array<{ to: string; text: string }> = [];
export const testTexts = () => (process.env.MAIL_DRIVER === 'outbox' ? sent : null);

/** "(541) 555-0120" → "(541) •••-••20": enough for the claimant to recognize the number, not to learn it. */
export const maskPhone = (phone: string): string =>
  phone.replace(/\d(?=(?:\D*\d){2})/g, (d, offset: number) => (offset < 5 ? d : '•'));

/** A phone number as E.164 ("+15415550120"), for the provider. North American numbers without a country code get +1. */
export function toE164(phone: string, country = 'us'): string | null {
  const plus = phone.trim().startsWith('+');
  const digits = phone.replace(/\D/g, '');
  if (plus) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (['us', 'ca'].includes(country.toLowerCase())) {
    if (digits.length === 10) return `+1${digits}`;
    if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  }
  return null;
}

function twilio() {
  if (process.env.MAIL_DRIVER === 'outbox') return null;
  return twilioWith({
    sid: setting('TWILIO_ACCOUNT_SID'),
    token: setting('TWILIO_AUTH_TOKEN'),
    service: setting('TWILIO_VERIFY_SERVICE_SID'),
  });
}

/** A Twilio Verify client for the given settings, or null when one is missing. */
export function twilioWith(s: { sid?: string; token?: string; service?: string }) {
  const { sid, token, service } = s;
  if (!sid || !token || !service) return null;
  const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`;
  const call = async (path: string, form: Record<string, string>) => {
    const res = await fetch(`https://verify.twilio.com/v2/Services/${service}/${path}`, {
      method: 'POST',
      headers: { authorization: auth, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(15_000),
    });
    return { ok: res.ok, status: res.status, body: (await res.json().catch(() => ({}))) as { status?: string } };
  };
  return { call, auth };
}

/** Whether codes are made and checked by the provider (so we don't store our own). */
export const providerChecksCodes = (): boolean => twilio() !== null;

/**
 * Sends a one-time code. With the provider, it makes the code and `code`/`text` are unused; otherwise the text (with our
 * code in it) is logged or kept for the tests. Returns 'provider' or 'local' so the caller knows who checks it.
 */
export async function sendPhoneCode(
  to: string,
  opts: { channel: PhoneChannel; text: string; country?: string },
): Promise<'provider' | 'local'> {
  const provider = twilio();
  if (provider) {
    const number = toE164(to, opts.country);
    if (!number) throw new Error('phone: not a number the provider can reach');
    const r = await provider.call('Verifications', { To: number, Channel: opts.channel });
    if (!r.ok) throw new Error(`phone: Twilio Verify answered ${r.status}`);
    return 'provider';
  }
  if (process.env.MAIL_DRIVER === 'outbox') sent.push({ to, text: opts.text });
  else console.log(`text (not sent: no SMS provider configured; would go by ${opts.channel}) to ${to}: ${opts.text}`);
  return 'local';
}

/** Asks the provider whether a code it sent is right. False on any problem: the code is never accepted by default. */
export async function checkPhoneCode(to: string, code: string, country?: string): Promise<boolean> {
  const provider = twilio();
  const number = toE164(to, country);
  if (!provider || !number || !/^\d{4,10}$/.test(code.trim())) return false;
  try {
    const r = await provider.call('VerificationCheck', { To: number, Code: code.trim() });
    return r.ok && r.body.status === 'approved';
  } catch {
    return false;
  }
}

/** The marker stored in place of a code hash when the provider checks the code. */
export const PROVIDER_CODE = 'provider';
