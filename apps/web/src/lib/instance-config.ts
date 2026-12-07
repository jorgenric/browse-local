// The super admins' instance settings page (config.ts in the database package): saving a group of settings, testing
// them before they're saved, putting back an earlier value, and telling every super admin about each change.
import {
  adminRoles,
  recoveryCodesLeft,
  CONFIG_KEYS,
  checkConfigValue,
  pageSetting,
  refreshConfig,
  restoreConfig,
  setConfig,
  setting,
  superAdminEmails,
  type ConfigActor,
  type ConfigGroup,
} from '@browse-local/db';
import type { AdminUser } from '@browse-local/rules';
import { ne, sql } from 'drizzle-orm';
import { t, type MessageKey } from '../i18n/index.ts';
import { getDb } from './db.ts';
import { sendMail, sendMailWith } from './mail.ts';
import { twilioWith } from './phone.ts';
import { getSettings } from './settings.ts';
import { s3Storage } from './storage.ts';

export const isSuperAdmin = (admin: AdminUser): boolean => admin.role === 'Super admin';

const actorOf = (admin: AdminUser): ConfigActor => ({ id: admin.id, name: admin.name, role: admin.role });

export type Outcome =
  | { kind: 'saved'; keys: string[] }
  | { kind: 'nothing' }
  | { kind: 'restored'; key: string }
  | { kind: 'testOk'; detail: string }
  | { kind: 'testFailed'; detail: string }
  | { kind: 'error'; message: string };

/** The changes a group's form asks for: secrets left empty are kept, "remove" empties a value. */
export function changesFrom(form: FormData, group: ConfigGroup): Map<string, string> {
  const out = new Map<string, string>();
  for (const k of CONFIG_KEYS.filter((k) => k.group === group)) {
    const typed = String(form.get(k.key) ?? '').trim();
    const current = pageSetting(k.key) ?? '';
    if (form.get(`clear:${k.key}`)) {
      if (current) out.set(k.key, '');
    } else if (k.secret) {
      if (typed && typed !== current) out.set(k.key, typed);
    } else if (typed !== current) out.set(k.key, typed);
  }
  return out;
}

/** What a group would use with these changes: the change, else today's value (page or server). */
const effective = (group: ConfigGroup, changes: Map<string, string>) =>
  Object.fromEntries(
    CONFIG_KEYS.filter((k) => k.group === group).map((k) => [
      k.key,
      changes.has(k.key) ? changes.get(k.key) || process.env[k.key] || '' : (setting(k.key) ?? ''),
    ]),
  ) as Record<string, string>;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Tries a group's settings against the service. Email sends a real message to the admin. */
export async function testGroup(group: ConfigGroup, changes: Map<string, string>, email: string): Promise<Outcome> {
  const v = effective(group, changes);
  const fail = (detail: string): Outcome => ({ kind: 'testFailed', detail });
  try {
    switch (group) {
      case 'mail': {
        if (!v.POSTMARK_TOKEN && process.env.MAIL_DRIVER !== 'outbox') return fail(t('settings.test.missing'));
        const site = (await getSettings()).siteName;
        await sendMailWith(
          { token: v.POSTMARK_TOKEN, from: v.MAIL_FROM },
          { to: email, subject: t('settings.test.mailSubject', { site }), text: t('settings.test.mailText', { site }) },
        );
        return { kind: 'testOk', detail: t('settings.test.mailSent', { email }) };
      }
      case 'phone': {
        const client = twilioWith({
          sid: v.TWILIO_ACCOUNT_SID,
          token: v.TWILIO_AUTH_TOKEN,
          service: v.TWILIO_VERIFY_SERVICE_SID,
        });
        if (!client) return fail(t('settings.test.missing'));
        const res = await fetch(`https://verify.twilio.com/v2/Services/${v.TWILIO_VERIFY_SERVICE_SID}`, {
          headers: { authorization: client.auth },
          signal: AbortSignal.timeout(10_000),
        });
        return res.ok ? { kind: 'testOk', detail: t('settings.test.phoneOk') } : fail(`Twilio answered ${res.status}`);
      }
      case 'streetPhotos': {
        if (!v.MAPILLARY_TOKEN) return fail(t('settings.test.missing'));
        const url = new URL('https://graph.mapillary.com/images');
        url.search = new URLSearchParams({
          access_token: v.MAPILLARY_TOKEN,
          fields: 'id',
          bbox: '-122.68,45.51,-122.67,45.52',
          limit: '1',
        }).toString();
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        return res.ok
          ? { kind: 'testOk', detail: t('settings.test.streetOk') }
          : fail(`Mapillary answered ${res.status}`);
      }
      case 'storage': {
        if (!v.S3_ENDPOINT || !v.S3_BUCKET || !v.S3_ACCESS_KEY_ID || !v.S3_SECRET_ACCESS_KEY)
          return fail(t('settings.test.missing'));
        const store = s3Storage(v);
        const key = `settings-test/${Date.now()}.txt`;
        await store.put(key, new TextEncoder().encode('Browse Local settings test'), 'text/plain');
        const back = await store.get(key);
        await store.remove(key);
        return back
          ? { kind: 'testOk', detail: t('settings.test.storageOk') }
          : fail('the test file could not be read back');
      }
      case 'address': {
        if (!v.GEOCODER_URL) return fail(t('settings.test.missing'));
        const url = new URL(v.GEOCODER_URL);
        url.searchParams.set('q', (await getSettings()).communityName ?? 'city hall');
        url.searchParams.set('format', 'jsonv2');
        url.searchParams.set('limit', '1');
        const res = await fetch(url, {
          headers: { 'user-agent': 'browse-local (self-hosted directory)' },
          signal: AbortSignal.timeout(10_000),
        });
        return res.ok
          ? { kind: 'testOk', detail: t('settings.test.addressOk') }
          : fail(`the lookup answered ${res.status}`);
      }
      default:
        return fail(t('settings.test.none'));
    }
  } catch (e) {
    return fail(message(e));
  }
}

export const TESTABLE: readonly ConfigGroup[] = ['mail', 'phone', 'streetPhotos', 'storage', 'address'];

async function notify(admin: AdminUser, keys: string[], reason: string, origin: string): Promise<void> {
  const db = getDb()!;
  const site = (await getSettings()).siteName;
  const vars = { name: admin.name, site, keys: keys.join(', '), reason, link: `${origin}/admin/settings/` };
  for (const to of await superAdminEmails(db)) {
    try {
      await sendMail({ to, subject: t('settings.notifySubject', vars), text: t('settings.notifyText', vars) });
    } catch (e) {
      console.error('settings: could not email a super admin about a change:', e);
    }
  }
}

/** Saves a group. New email settings are saved only after a test message to this admin goes through. */
export async function saveGroup(
  admin: AdminUser,
  email: string,
  group: ConfigGroup,
  form: FormData,
  origin: string,
): Promise<Outcome> {
  if (!isSuperAdmin(admin)) return { kind: 'error', message: t('settings.error.notAllowed') };
  const reason = String(form.get('reason') ?? '').trim();
  if (reason.length < 3) return { kind: 'error', message: t('settings.error.reason') };
  const changes = changesFrom(form, group);
  if (!changes.size) return { kind: 'nothing' };
  for (const [key, value] of changes) {
    const problem = checkConfigValue(key, value);
    if (problem)
      return { kind: 'error', message: `${t(`settings.key.${key}.label` as MessageKey)}: ${t(problem as MessageKey)}` };
  }
  if (group === 'mail') {
    const test = await testGroup('mail', changes, email);
    if (test.kind !== 'testOk') return test;
  }
  const db = getDb()!;
  for (const [key, value] of changes) {
    const r = await setConfig(db, actorOf(admin), key, value, reason);
    if (!r.ok) return { kind: 'error', message: t(r.error as MessageKey) };
  }
  await refreshConfig(db, 0);
  await notify(admin, [...changes.keys()], reason, origin);
  return { kind: 'saved', keys: [...changes.keys()] };
}

export async function restoreValue(admin: AdminUser, form: FormData, origin: string): Promise<Outcome> {
  if (!isSuperAdmin(admin)) return { kind: 'error', message: t('settings.error.notAllowed') };
  const db = getDb()!;
  const reason = String(form.get('reason') ?? '').trim();
  const key = String(form.get('key') ?? '');
  const r = await restoreConfig(db, actorOf(admin), String(form.get('id') ?? ''), reason);
  if (!r.ok) return { kind: 'error', message: t(r.error as MessageKey) };
  await refreshConfig(db, 0);
  await notify(admin, [key], reason || t('settings.restoredNote'), origin);
  return { kind: 'restored', key };
}

export interface StartStep {
  id: 'mail' | 'site' | 'recovery' | 'phone' | 'storage' | 'admins' | 'intro';
  done: boolean;
  href: string;
}

/** A new instance's first steps, for super admins on the admin home page, in the order they matter. */
export async function gettingStarted(userId: string): Promise<StartStep[]> {
  const db = getDb()!;
  const [others] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(adminRoles)
    .where(ne(adminRoles.role, 'Super admin'));
  const has = (...keys: string[]) => keys.every((k) => !!setting(k));
  return [
    { id: 'mail', done: has('POSTMARK_TOKEN'), href: '/admin/settings/#mail' },
    { id: 'site', done: has('SITE_URL'), href: '/admin/settings/#site' },
    { id: 'recovery', done: (await recoveryCodesLeft(db, userId)) > 0, href: '/account/' },
    {
      id: 'phone',
      done: has('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID'),
      href: '/admin/settings/#phone',
    },
    { id: 'storage', done: has('S3_ENDPOINT', 'S3_BUCKET'), href: '/admin/settings/#storage' },
    { id: 'admins', done: (others?.n ?? 0) > 0, href: '/admin/governance/' },
    { id: 'intro', done: !!(await getSettings()).intro?.trim(), href: '/admin/content/?tab=intros' },
  ];
}
