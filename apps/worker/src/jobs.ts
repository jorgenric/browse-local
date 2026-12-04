// The worker's jobs (B-38, decision 0036). Each runs on a schedule through pg-boss, or once with WORKER_ONCE=1. They
// call the same services the web app uses, so a scheduled change behaves exactly like one made on the admin pages.
import { applyDueActions, applyDueChanges, completeTransfers, lapseInactiveRoles, type Db } from '@browse-local/db';
import { exportLog, exportTarget } from './export.ts';

export interface Job {
  name: string;
  /** Cron, in UTC. */
  cron: string;
  run(db: Db): Promise<string>;
}

/** Asks the CDN to drop every cached page (decision 0031); pages' short lifetimes cover a missed call. */
export async function purgeAll(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (!env.CDN_PURGE_URL) return;
  try {
    await fetch(env.CDN_PURGE_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.CDN_PURGE_TOKEN ? { authorization: `Bearer ${env.CDN_PURGE_TOKEN}` } : {}),
      },
      body: JSON.stringify({ paths: ['/*'] }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Pages' own cache lifetimes correct this within minutes.
  }
}

export const JOBS: Job[] = [
  {
    // Drastic actions and governance changes after their 7 days (decision 0011), and changes of hands after 14 (0024).
    name: 'apply-due',
    cron: '*/15 * * * *',
    async run(db) {
      const actions = await applyDueActions(db);
      const changes = await applyDueChanges(db);
      const transfers = await completeTransfers(db);
      if (actions.length || changes.length || transfers.length) await purgeAll();
      return `apply-due: ${actions.length} actions, ${changes.length} governance changes, ${transfers.length} changes of hands`;
    },
  },
  {
    // Six months without an admin action ends a role (decision 0004).
    name: 'lapse-roles',
    cron: '0 4 * * *',
    async run(db) {
      const lapsed = await lapseInactiveRoles(db);
      return `lapse-roles: ${lapsed.length} lapsed`;
    },
  },
  {
    name: 'export-log',
    cron: '30 3 * * *',
    async run(db) {
      const target = exportTarget();
      return target ? exportLog(db, target) : 'export-log: skipped (LOG_EXPORT_* not set)';
    },
  },
];
