import { afterEach, describe, expect, it, vi } from 'vitest';
import { maskPhone, toE164 } from './phone.ts';

describe('phone numbers', () => {
  it('formats numbers for the provider', () => {
    expect(toE164('(541) 555-0120')).toBe('+15415550120');
    expect(toE164('1-541-555-0120')).toBe('+15415550120');
    expect(toE164('+44 20 7946 0958')).toBe('+442079460958');
    expect(toE164('555-0120')).toBeNull();
    expect(toE164('(541) 555-0120', 'fr')).toBeNull();
  });
  it('masks all but the area code and last two digits', () => {
    expect(maskPhone('(541) 555-0120')).toBe('(541) •••-••20');
  });
});

describe('Twilio Verify', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const withTwilio = async (answer: (url: string, body: URLSearchParams) => { status: number; json: object }) => {
    vi.stubEnv('TWILIO_ACCOUNT_SID', 'AC123');
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'secret');
    vi.stubEnv('TWILIO_VERIFY_SERVICE_SID', 'VA456');
    vi.stubEnv('MAIL_DRIVER', '');
    const calls: Array<{ url: string; body: URLSearchParams; auth: string }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const body = init.body as URLSearchParams;
      calls.push({ url, body, auth: (init.headers as Record<string, string>).authorization! });
      const a = answer(url, body);
      return new Response(JSON.stringify(a.json), { status: a.status });
    });
    return { calls, phone: await import('./phone.ts') };
  };

  it('starts a verification by text or call, and Twilio makes the code', async () => {
    const { calls, phone } = await withTwilio(() => ({ status: 201, json: { status: 'pending' } }));
    expect(phone.providerChecksCodes()).toBe(true);
    expect(await phone.sendPhoneCode('(541) 555-0120', { channel: 'call', text: 'ignored 123456' })).toBe('provider');
    expect(calls[0]!.url).toBe('https://verify.twilio.com/v2/Services/VA456/Verifications');
    expect(Object.fromEntries(calls[0]!.body)).toEqual({ To: '+15415550120', Channel: 'call' });
    expect(calls[0]!.auth).toBe(`Basic ${Buffer.from('AC123:secret').toString('base64')}`);
  });

  it('accepts a code only when Twilio approves it', async () => {
    const { phone } = await withTwilio((_u, body) => ({
      status: 200,
      json: { status: body.get('Code') === '123456' ? 'approved' : 'pending' },
    }));
    expect(await phone.checkPhoneCode('(541) 555-0120', '123456')).toBe(true);
    expect(await phone.checkPhoneCode('(541) 555-0120', '000000')).toBe(false);
    expect(await phone.checkPhoneCode('(541) 555-0120', 'drop table')).toBe(false);
  });

  it('never accepts a code when Twilio is down', async () => {
    const { phone } = await withTwilio(() => ({ status: 500, json: {} }));
    expect(await phone.checkPhoneCode('(541) 555-0120', '123456')).toBe(false);
    await expect(phone.sendPhoneCode('(541) 555-0120', { channel: 'sms', text: '' })).rejects.toThrow(/500/);
  });
});
