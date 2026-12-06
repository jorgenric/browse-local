import { afterEach, describe, expect, it, vi } from 'vitest';

describe('secrets', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('encrypts so the stored value never contains the secret, and reads it back', async () => {
    vi.stubEnv('SECRET_KEY', 'a long random test key');
    const { decryptSecret, encryptSecret } = await import('./secrets.ts');
    const stored = encryptSecret('JBSWY3DPEHPK3PXP');
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(encryptSecret('JBSWY3DPEHPK3PXP')).not.toBe(stored); // a fresh IV each time
    expect(decryptSecret(stored)).toEqual({ secret: 'JBSWY3DPEHPK3PXP', legacy: false });
  });

  it('reads a secret stored before encryption, and says so', async () => {
    vi.stubEnv('SECRET_KEY', 'k');
    const { decryptSecret } = await import('./secrets.ts');
    expect(decryptSecret('JBSWY3DPEHPK3PXP')).toEqual({ secret: 'JBSWY3DPEHPK3PXP', legacy: true });
  });

  it('refuses to read with the wrong key', async () => {
    vi.stubEnv('SECRET_KEY', 'first key');
    const a = await import('./secrets.ts');
    const stored = a.encryptSecret('secret');
    vi.resetModules();
    vi.stubEnv('SECRET_KEY', 'second key');
    const b = await import('./secrets.ts');
    expect(() => b.decryptSecret(stored)).toThrow();
  });

  it('refuses to store secrets in production without a key', async () => {
    vi.stubEnv('SECRET_KEY', '');
    vi.stubEnv('HASH_SALT', '');
    vi.stubEnv('NODE_ENV', 'production');
    const { encryptSecret } = await import('./secrets.ts');
    expect(() => encryptSecret('x')).toThrow(/SECRET_KEY/);
  });
});
