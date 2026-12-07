// Browse Local's background worker (B-38, decision 0036): a second process from the same image as the web app
// (decision 0033). Jobs are scheduled through pg-boss, which keeps its queue in the instance's own Postgres, so there's
// nothing more to host. WORKER_ONCE=1 runs every job once and exits (used by CI and for a manual catch-up).
import { createDb, refreshConfig, setting } from '@browse-local/db';
import { useMailSettings } from '@browse-local/mail';
import { PgBoss } from 'pg-boss';
import { getSettingsRow } from '@browse-local/db';
import { setLocale } from '@browse-local/messages';
import { JOBS } from './jobs.ts';

export function describeWorker(): string {
  return `worker: ${JOBS.length} job types (${JOBS.map((j) => j.name).join(', ')})`;
}

async function main() {
  console.log(describeWorker());
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('worker: DATABASE_URL is not set; nothing to do');
    if (process.env.WORKER_ONCE === '1') return;
  }
  const { db, close } = url ? createDb(url) : { db: null, close: async () => {} };
  // Emails go out in the instance's language (B-49).
  if (db) setLocale((await getSettingsRow(db).catch(() => null))?.locale);
  // Email, links and exports use the instance settings from the admin settings page, as the web app does.
  useMailSettings(setting);
  await refreshConfig(db, 0);

  if (process.env.WORKER_ONCE === '1') {
    for (const job of JOBS) {
      await refreshConfig(db);
      console.log(await job.run(db!));
    }
    await close();
    return;
  }
  if (!db) {
    // Stay up so hosts don't restart it in a loop; there's nothing to schedule without a database.
    setInterval(() => {}, 60_000);
    return;
  }

  const boss = new PgBoss({ connectionString: url!, schema: 'pgboss' });
  boss.on('error', (e) => console.error('worker:', e));
  await boss.start();
  for (const job of JOBS) {
    await boss.createQueue(job.name);
    await boss.schedule(job.name, job.cron);
    await boss.work(job.name, async () => {
      try {
        await refreshConfig(db);
        console.log(await job.run(db));
      } catch (e) {
        console.error(`worker: ${job.name} failed:`, e);
        throw e;
      }
    });
  }
  console.log('worker: scheduled');
  const stop = async (signal: string) => {
    console.log(`worker: stopping (${signal})`);
    await boss.stop({ graceful: true });
    await close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
}

await main();
