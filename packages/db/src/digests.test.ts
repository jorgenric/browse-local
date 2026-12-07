// Region digests against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import {
  confirmDigest,
  digestOffered,
  dueDigests,
  markDigestSent,
  signUpForDigest,
  unsubscribeDigest,
} from './digests.ts';
import { runMigrations } from './migrate.ts';
import { categories, districts, neighborhoods, shops } from './schema.ts';

const url = process.env.DATABASE_URL;
const run = Date.now().toString(36);

describe.skipIf(!url)('region digests', () => {
  let db: Db;
  let close: () => Promise<void>;
  let hoodId = '';
  let smallHoodId = '';

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.insert(categories).values({ id: `dg-${run}`, label: 'Digest test', carries: 'things', color: '#445566' });
    const [d] = await db
      .insert(districts)
      .values({ slug: `dgd-${run}`, name: 'Digest District' })
      .returning();
    const [h] = await db
      .insert(neighborhoods)
      .values({ slug: `dgh-${run}`, name: 'Busy Hood', districtId: d!.id })
      .returning();
    const [h2] = await db
      .insert(neighborhoods)
      .values({ slug: `dgs-${run}`, name: 'Small Hood', districtId: d!.id })
      .returning();
    hoodId = h!.id;
    smallHoodId = h2!.id;
    await db.insert(shops).values(
      Array.from({ length: 5 }, (_, i) => ({
        slug: `dg-${i}-${run}`,
        name: `Digest Shop ${i}`,
        source: 'seed' as const,
        reviewStatus: 'listed' as const,
        categoryId: `dg-${run}`,
        neighborhoodId: hoodId,
        confirmedAt: new Date(),
      })),
    );
  });
  afterAll(async () => close?.());

  it('offers a digest for the city, and for places with five listed shops', async () => {
    expect(await digestOffered(db, { kind: 'city' })).toBe(true);
    expect(await digestOffered(db, { kind: 'hood', id: hoodId })).toBe(true);
    expect(await digestOffered(db, { kind: 'hood', id: smallHoodId })).toBe(false);
  });

  it('sends nothing until the address is confirmed, then a weekly digest of what is new, until unsubscribed', async () => {
    const email = `digest-${run}@example.org`;
    const r = await signUpForDigest(db, email, { kind: 'hood', id: hoodId });
    if (!('token' in r)) throw new Error('expected a token');
    const mine = async (now?: Date) =>
      (await dueDigests(db, { communityName: 'Riverton', now })).filter((d) => d.email === email);
    expect(await mine()).toEqual([]);
    expect(await confirmDigest(db, r.token)).toBe(true);
    expect(await confirmDigest(db, r.token)).toBe(false);
    expect(await signUpForDigest(db, email, { kind: 'hood', id: hoodId })).toEqual({ confirmed: true });
    const [d] = await mine();
    expect(d).toMatchObject({ scopeName: 'Busy Hood' });
    expect(d!.items.filter((i) => i.what === 'new-shop')).toHaveLength(5);
    await markDigestSent(db, d!.signupId);
    expect(await mine()).toEqual([]);
    // Next week it's due again, with nothing new to say.
    const next = await mine(new Date(Date.now() + 8 * 864e5));
    expect(next[0]!.items).toEqual([]);
    expect(await unsubscribeDigest(db, d!.unsubscribeToken)).toBe(true);
    expect(await mine(new Date(Date.now() + 8 * 864e5))).toEqual([]);
  });
});
