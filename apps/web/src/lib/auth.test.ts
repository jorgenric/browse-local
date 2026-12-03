import { describe, expect, it } from 'vitest';
import { normalizeEmail, safeNext, tokenHash, validEmail } from './auth.ts';

describe('sign-in helpers', () => {
  it('only returns to same-site paths', () => {
    expect(safeNext('/shop/mill-hardware/')).toBe('/shop/mill-hardware/');
    expect(safeNext('//evil.example/')).toBe('/');
    expect(safeNext('https://evil.example/')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
  it('checks and normalizes emails', () => {
    expect(validEmail('maria@example.org')).toBe(true);
    expect(validEmail('not an email')).toBe(false);
    expect(normalizeEmail('  Maria@Example.ORG ')).toBe('maria@example.org');
  });
  it('stores tokens only as SHA-256 hashes', () => {
    expect(tokenHash('abc')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('abc')).not.toContain('abc');
  });
});
