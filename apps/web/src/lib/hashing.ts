// Salted hashes for reporters and likes (decision 0028): the database never stores who someone is, only a hash that
// lets it count one like per device or notice repeated reports. HASH_SALT is set per instance; without it, a random
// salt is made at start-up, so hashes only match within one run.
import { createHash, randomBytes } from 'node:crypto';

const salt = process.env.HASH_SALT || randomBytes(32).toString('hex');
export const saltedHash = (value: string): string => createHash('sha256').update(`${salt}:${value}`).digest('hex');
