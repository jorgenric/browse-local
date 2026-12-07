import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, hotp, newTotpSecret, otpauthUrl, totp, verifyTotp } from './totp.ts';

// RFC 4226 and RFC 6238 test secret: ASCII "12345678901234567890".
const SECRET = new TextEncoder().encode('12345678901234567890');
const SECRET_B32 = base32Encode(SECRET);

describe('HOTP (RFC 4226 appendix D)', () => {
  it('matches the published values', async () => {
    const want = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    for (const [i, code] of want.entries()) expect(await hotp(SECRET, i)).toBe(code);
  });
});

describe('TOTP (RFC 6238 appendix B, SHA-1, 8 digits trimmed to the last 6)', () => {
  it('matches the published values', async () => {
    // The RFC lists 8-digit codes; six-digit codes are their last six digits.
    const cases: [number, string][] = [
      [59, '287082'],
      [1111111109, '081804'],
      [1111111111, '050471'],
      [1234567890, '005924'],
      [2000000000, '279037'],
    ];
    for (const [seconds, code] of cases) expect(await totp(SECRET_B32, seconds * 1000)).toBe(code);
  });
  it('accepts a step of drift either side, and nothing else', async () => {
    const now = 1_700_000_000_000;
    const code = await totp(SECRET_B32, now);
    expect(await verifyTotp(SECRET_B32, code, now + 30_000)).toBe(true);
    expect(await verifyTotp(SECRET_B32, code, now + 95_000)).toBe(false);
    expect(await verifyTotp(SECRET_B32, '12345', now)).toBe(false);
  });
});

describe('secrets', () => {
  it('round-trips base32 and makes 160-bit secrets', () => {
    expect(base32Decode(base32Encode(SECRET))).toEqual(SECRET);
    expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(otpauthUrl('ABC', 'admin@example.org', 'Browse Local')).toBe(
      'otpauth://totp/Browse%20Local%3Aadmin%40example.org?secret=ABC&issuer=Browse%20Local&algorithm=SHA1&digits=6&period=30',
    );
  });
});
