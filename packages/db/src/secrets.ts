// Secrets kept in the database, encrypted at rest: super admins' authenticator secrets (B-28 follow-up) and the
// instance settings entered on the admin pages (config.ts). AES-256-GCM with a key from SECRET_KEY (any long random
// string), or HASH_SALT when that's all an instance has. A value written before encryption is read as it is and
// re-encrypted on its next use. Shared by the web app and the worker, so both read the same values.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'v1:';
function key(): Buffer {
  const source = process.env.SECRET_KEY || process.env.HASH_SALT;
  if (source) return createHash('sha256').update(`browse-local-secrets:${source}`).digest();
  // A fixed key would protect nothing on a real instance, so production refuses; development uses one so the web app,
  // the worker and restarts all read the same values.
  if (process.env.NODE_ENV === 'production') throw new Error('Set SECRET_KEY (or HASH_SALT) to store secrets.');
  return createHash('sha256').update('browse-local-secrets:development only').digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

/** The secret, and whether it was stored before encryption (so the caller can re-save it encrypted). */
export function decryptSecret(stored: string): { secret: string; legacy: boolean } {
  if (!stored.startsWith(PREFIX)) return { secret: stored, legacy: true };
  const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return {
    secret: Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'),
    legacy: false,
  };
}
