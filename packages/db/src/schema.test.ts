// Runs the migrations against a real Postgres with PostGIS and checks the schema's rules. Needs DATABASE_URL (CI
// provides one); skipped otherwise.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import { runMigrations } from './migrate.ts';
import { appendLog } from './log.ts';
import { verifyChain } from '@browse-local/rules';
import { asc } from 'drizzle-orm';
import {
  adminLog,
  categories,
  districts,
  instanceSettings,
  neighborhoods,
  shopMembers,
  shoppingBlocks,
  shops,
  users,
} from './schema.ts';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('database schema', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    await runMigrations(url);
    await runMigrations(url); // a second run is a no-op
    ({ db, close } = createDb(url));
  });
  afterAll(async () => close?.());

  it('keeps one settings row', async () => {
    // Another test file may have made the row already; either way there's one.
    await db
      .insert(instanceSettings)
      .values({
        communityName: 'Testville',
        communitySlug: 'testville',
        region: 'Oregon',
        timeZone: 'America/Los_Angeles',
      })
      .onConflictDoNothing();
    await expect(
      db
        .insert(instanceSettings)
        .values({ id: 2, communityName: 'Other', communitySlug: 'other', region: 'Oregon', timeZone: 'UTC' }),
    ).rejects.toThrow();
  });

  it('refuses reserved page names as district slugs', async () => {
    await expect(db.insert(districts).values({ slug: 'shop', name: 'Shop' })).rejects.toThrow();
  });

  it('places a shop in the neighborhood whose boundary contains it', async () => {
    const [d] = await db.insert(districts).values({ slug: 'east', name: 'East' }).returning();
    const square = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [-122.6, 45.5],
          [-122.5, 45.5],
          [-122.5, 45.6],
          [-122.6, 45.6],
          [-122.6, 45.5],
        ],
      ],
    });
    await db.insert(neighborhoods).values({ slug: 'inside', name: 'Inside', districtId: d!.id, boundary: square });
    await db
      .insert(categories)
      .values({ id: 'tools', label: 'Tools', carries: 'tools and hardware', color: '#c0562e' });
    const [s] = await db
      .insert(shops)
      .values({
        slug: 'test-hardware',
        name: 'Test Hardware',
        source: 'seed',
        categoryId: 'tools',
        lat: 45.55,
        lon: -122.55,
      })
      .returning();
    const rows = await db.execute<{ slug: string }>(
      sql`SELECT n.slug FROM neighborhoods n JOIN shops s ON ST_Contains(n.boundary, s.location) WHERE s.id = ${s!.id}`,
    );
    expect([...rows].map((r) => r.slug)).toEqual(['inside']);
  });

  it('leaves the point empty when a shop has no coordinates', async () => {
    const [s] = await db
      .insert(shops)
      .values({
        slug: 'studio-only',
        name: 'Studio Only',
        source: 'owner',
        categoryId: 'tools',
        presence: 'studio',
        place: 'By appointment',
      })
      .returning();
    const rows = await db.execute<{ empty: boolean }>(
      sql`SELECT location IS NULL AS empty FROM shops WHERE id = ${s!.id}`,
    );
    expect([...rows][0]?.empty).toBe(true);
  });

  it('requires shopping block ranges to run forwards', async () => {
    await expect(
      db.insert(shoppingBlocks).values({
        slug: 'backwards',
        street: 'SE Stark St',
        fromNumber: 8000,
        toNumber: 7000,
        name: 'Backwards',
        shortName: 'Back',
        blurb: 'x',
      }),
    ).rejects.toThrow();
  });

  it('keeps the admin log append-only', async () => {
    const [row] = await db
      .insert(adminLog)
      .values({
        actorName: 'Dana',
        role: 'Region admin',
        action: 'Test',
        target: 't',
        targetName: 'T',
        after: 'Done',
        reason: 'test',
        prevHash: '0'.repeat(64),
        hash: 'a'.repeat(64),
      })
      .returning();
    await expect(db.execute(sql`UPDATE admin_log SET reason = 'changed' WHERE seq = ${row!.seq}`)).rejects.toThrow();
    await expect(db.execute(sql`DELETE FROM admin_log WHERE seq = ${row!.seq}`)).rejects.toThrow();
    await expect(db.execute(sql`TRUNCATE admin_log`)).rejects.toThrow();
  });

  it('allows several owners per shop, each person once (decision 0037)', async () => {
    const [s] = await db
      .insert(shops)
      .values({ slug: 'owned-shop', name: 'Owned Shop', source: 'seed', categoryId: 'tools' })
      .returning();
    const [a, b] = await db
      .insert(users)
      .values([{ email: 'a@example.com' }, { email: 'b@example.com' }])
      .returning();
    await db.insert(shopMembers).values({ shopId: s!.id, userId: a!.id, role: 'owner' });
    await db.insert(shopMembers).values({ shopId: s!.id, userId: b!.id, role: 'owner' });
    await expect(db.insert(shopMembers).values({ shopId: s!.id, userId: b!.id, role: 'editor' })).rejects.toThrow();
  });

  it('appends log entries in an unbroken hash chain', async () => {
    await db.transaction(async (tx) => {
      await appendLog(tx, {
        actorId: null,
        actorName: 'System',
        role: 'System',
        action: 'Test one',
        target: 'x',
        targetName: 'X',
        after: 'Done',
        reason: 'test',
      });
    });
    await Promise.all(
      [2, 3, 4].map((n) =>
        db.transaction((tx) =>
          appendLog(tx, {
            actorId: null,
            actorName: 'System',
            role: 'System',
            action: `Test ${n}`,
            target: 'x',
            targetName: 'X',
            after: 'Done',
            reason: 'test',
          }),
        ),
      ),
    );
    // The append-only test above inserted a hand-made row first; check the chain from the entries appendLog wrote.
    const rows = await db.select().from(adminLog).orderBy(asc(adminLog.seq));
    const written = rows.filter((r) => r.action.startsWith('Test '));
    const start = rows[rows.indexOf(written[0]!) - 1]?.hash;
    const result = await verifyChain(
      written.map((r) => ({ ...r, at: r.at.toISOString() })),
      start,
    );
    expect(result).toEqual({ ok: true });
  });
});
