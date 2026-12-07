// The log export against a real database, with a fake bucket. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { appendLog, createDb, runMigrations, type Db } from '@browse-local/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportLog } from './export.ts';
import { JOBS } from './jobs.ts';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('worker', () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url!));
  });
  afterAll(async () => close?.());

  it('exports new log entries and the latest hash, then only what is new', async () => {
    const bucket = new Map<string, string>();
    const fake = (async (req: Request) => {
      const key = new URL(req.url).pathname.replace(/^\/b\//, '');
      if (req.method === 'PUT') {
        bucket.set(key, await req.text());
        return new Response(null, { status: 200 });
      }
      return bucket.has(key) ? new Response(bucket.get(key)) : new Response('missing', { status: 404 });
    }) as unknown as typeof fetch;
    const target = { endpoint: 'https://bucket.example', bucket: 'b', accessKeyId: 'x', secretAccessKey: 'y' };
    await db.transaction((tx) =>
      appendLog(tx, {
        actorId: null,
        actorName: 'Test',
        role: 'System',
        action: 'Export test',
        target: 't',
        targetName: 'T',
        after: 'x',
        reason: 'test',
      }),
    );
    expect(await exportLog(db, target, fake)).toMatch(/^export-log: entries #1–#\d+/);
    const latest = JSON.parse(bucket.get('log/latest.json')!) as { seq: number; hash: string };
    expect(latest.hash).toHaveLength(64);
    const files = [...bucket.keys()].filter((k) => k.endsWith('.jsonl'));
    expect(files).toHaveLength(1);
    expect(bucket.get(files[0]!)!.trim().split('\n').at(-1)).toContain('"action":"Export test"');
    expect(await exportLog(db, target, fake)).toBe(`export-log: nothing new after #${latest.seq}`);
  });

  it('runs every job once without error', async () => {
    // The website check reaches out to real sites; it has its own test with a fake fetch in packages/db.
    for (const job of JOBS.filter((j) => j.name !== 'website-checks'))
      expect(await job.run(db)).toMatch(new RegExp(`^${job.name}:`));
  });
});
