// The worker's jobs (B-38, decision 0036). Each runs on a schedule through pg-boss, or once with WORKER_ONCE=1. They
// call the same services the web app uses, so a scheduled change behaves exactly like one made on the admin pages.
import {
  applyDueActions,
  applyDueChanges,
  claimNudge,
  dueDigests,
  dueNudges,
  markDigestSent,
  escalateDueReports,
  getSettingsRow,
  lapseInactiveRoles,
  openDisputes,
  runWebsiteChecks,
  superAdminEmails,
  settleDueMemberships,
  setting,
  settingsEnv,
  type Db,
  type Nudge,
} from '@browse-local/db';
import { sendMail } from '@browse-local/mail';
import { t } from '@browse-local/messages';
import { exportLog, exportTarget } from './export.ts';

export interface Job {
  name: string;
  /** Cron, in UTC. */
  cron: string;
  run(db: Db): Promise<string>;
}

/** Asks the CDN to drop every cached page (decision 0031); pages' short lifetimes cover a missed call. */
export async function purgeAll(env: NodeJS.ProcessEnv = settingsEnv()): Promise<void> {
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

/** The email for a nudge, in the same message files as the site. */
export function nudgeMail(n: Nudge, origin: string): { subject: string; text: string } {
  const link = origin ? `${origin}/shop/${n.shop.slug}/owner/` : `/shop/${n.shop.slug}/owner/`;
  const vars = { ...n.vars, shop: n.shop.name, link };
  switch (n.kind) {
    case 'confirm':
      return {
        subject: t('nudge.confirmSubject', vars),
        text: t(n.vars.date ? 'nudge.confirmText' : 'nudge.confirmTextNever', vars),
      };
    case 'holiday':
      return { subject: t('nudge.holidaySubject', vars), text: t('nudge.holidayText', vars) };
    case 'pending':
      return { subject: t('nudge.pendingSubject', vars), text: t('nudge.pendingText', vars) };
    case 'removal':
      return { subject: t('nudge.removalSubject', vars), text: t('nudge.removalText', vars) };
  }
}

export const JOBS: Job[] = [
  {
    // Drastic actions and governance changes after their 7 days (decision 0011), and pending owners and removals
    // after 14 (decision 0037).
    name: 'apply-due',
    cron: '*/15 * * * *',
    async run(db) {
      const actions = await applyDueActions(db);
      const changes = await applyDueChanges(db);
      const owners = await settleDueMemberships(db);
      const reports = await escalateDueReports(db);
      if (actions.length || changes.length || owners.length) await purgeAll();
      return `apply-due: ${actions.length} actions, ${changes.length} governance changes, ${owners.length} owner changes, ${reports} reports to admins`;
    },
  },
  {
    // Owner nudges (decision 0005): confirmation reminders, holiday-hours prompts, and "3 days left" (decision 0037).
    name: 'owner-nudges',
    cron: '0 16 * * *',
    async run(db) {
      const settings = await getSettingsRow(db);
      if (!settings) return 'owner-nudges: skipped (no settings yet)';
      const due = await dueNudges(db, { country: settings.country, timeZone: settings.timeZone });
      const origin = (setting('SITE_URL') ?? '').replace(/\/$/, '');
      let sent = 0;
      for (const n of due) {
        if (!(await claimNudge(db, n))) continue;
        const mail = nudgeMail(n, origin);
        for (const to of n.to) await sendMail({ to, ...mail });
        sent++;
      }
      return `owner-nudges: ${sent} sent`;
    },
  },
  {
    // A dispute undecided after 14 days goes to the home organization (decision 0024): its super admins hear once.
    name: 'dispute-escalations',
    cron: '0 15 * * *',
    async run(db) {
      const origin = (setting('SITE_URL') ?? '').replace(/\/$/, '');
      const to = await superAdminEmails(db);
      let sent = 0;
      for (const d of (await openDisputes(db)).filter((x) => x.overdue)) {
        if (!(await claimNudge(db, { shopId: d.shopId, key: `dispute-overdue-${d.key}` }))) continue;
        for (const email of to)
          await sendMail({
            to: email,
            subject: t('disputes.overdueSubject', { shop: d.name }),
            text: t('disputes.overdueText', { shop: d.name, link: `${origin}/admin/?tab=all` }),
          });
        sent++;
      }
      return `dispute-escalations: ${sent} sent to the home organization`;
    },
  },
  {
    // Shops' own websites, about once a week each (B-40): taken over by spam, or dead two weeks running, goes to admins.
    name: 'website-checks',
    cron: '0 5 * * *',
    async run(db) {
      const found = await runWebsiteChecks(db, { limit: 300 });
      return `website-checks: ${found.ok} ok, ${found.dead} not answering, ${found.spam} taken over`;
    },
  },
  {
    // Region digests (B-39): weekly, to confirmed sign-ups, only when there's something new in their area.
    name: 'region-digests',
    cron: '0 14 * * 4',
    async run(db) {
      const settings = await getSettingsRow(db);
      if (!settings) return 'region-digests: skipped (no settings yet)';
      const origin = (setting('SITE_URL') ?? '').replace(/\/$/, '');
      let sent = 0;
      for (const d of await dueDigests(db, { communityName: settings.communityName })) {
        if (d.items.length) {
          const lines = d.items.map(
            (i) =>
              `- ${t(i.what === 'new-shop' ? 'digest.newShop' : i.what === 'new-page' ? 'digest.newPage' : 'digest.update', { name: i.name, text: i.text ?? '' })}\n  ${origin}/shop/${i.slug}/`,
          );
          await sendMail({
            to: d.email,
            subject: t('digest.subject', { place: d.scopeName }),
            text: [
              t('digest.intro', { place: d.scopeName }),
              '',
              ...lines,
              '',
              t('digest.footer', { link: `${origin}/digest/unsubscribe/?token=${d.unsubscribeToken}` }),
            ].join('\n'),
          });
          sent++;
        }
        await markDigestSent(db, d.signupId);
      }
      return `region-digests: ${sent} sent`;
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
      const target = exportTarget(settingsEnv());
      return target ? exportLog(db, target) : 'export-log: skipped (LOG_EXPORT_* not set)';
    },
  },
];
