// Instance settings that super admins enter on /admin/settings/, so running an instance doesn't mean editing server
// environment variables. They cover the outside services an instance uses: email, phone codes, photo storage, street
// photos, address lookup, the CDN and the log export. A value on the page always counts; an empty one falls back to the
// server's environment variable of the same name, so existing setups keep working.
//
// Any super admin can change a setting at once, and any super admin can restore any earlier value: rows are only ever
// added (config_values), every change goes in the admin log (never the value) and is emailed to all super admins by the
// caller. On the server, `config restore <KEY>` puts the previous value back without signing in.
//
// The web app and the worker both read values through setting(), from a snapshot refreshed every 30 seconds.
import { desc, eq, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { configValues } from './schema.ts';
import { decryptSecret, encryptSecret } from './secrets.ts';

export type ConfigGroup = 'site' | 'mail' | 'phone' | 'streetPhotos' | 'storage' | 'address' | 'cdn' | 'logExport';
export type ConfigCheck = 'url' | 'from' | 'twilioAccount' | 'twilioService' | 'region';

export interface ConfigKey {
  key: string;
  group: ConfigGroup;
  /** Shown masked and never sent back to the browser. */
  secret: boolean;
  placeholder: string;
  check?: ConfigCheck;
}

/** The settings the page can change. Database, encryption key and server paths stay on the server. */
export const CONFIG_KEYS: readonly ConfigKey[] = [
  { key: 'SITE_URL', group: 'site', secret: false, placeholder: 'https://browselocal.example.org', check: 'url' },
  { key: 'POSTMARK_TOKEN', group: 'mail', secret: true, placeholder: '1a2b3c4d-…' },
  { key: 'MAIL_FROM', group: 'mail', secret: false, placeholder: 'Browse Local <hello@example.org>', check: 'from' },
  { key: 'TWILIO_ACCOUNT_SID', group: 'phone', secret: false, placeholder: 'AC0123…', check: 'twilioAccount' },
  { key: 'TWILIO_AUTH_TOKEN', group: 'phone', secret: true, placeholder: '32 letters and numbers' },
  { key: 'TWILIO_VERIFY_SERVICE_SID', group: 'phone', secret: false, placeholder: 'VA0123…', check: 'twilioService' },
  { key: 'MAPILLARY_TOKEN', group: 'streetPhotos', secret: true, placeholder: 'MLY|1234…|abcd…' },
  {
    key: 'S3_ENDPOINT',
    group: 'storage',
    secret: false,
    placeholder: 'https://<account>.r2.cloudflarestorage.com',
    check: 'url',
  },
  { key: 'S3_BUCKET', group: 'storage', secret: false, placeholder: 'browse-local-photos' },
  { key: 'S3_ACCESS_KEY_ID', group: 'storage', secret: false, placeholder: 'AKIA…' },
  { key: 'S3_SECRET_ACCESS_KEY', group: 'storage', secret: true, placeholder: '40 letters, numbers and symbols' },
  { key: 'S3_REGION', group: 'storage', secret: false, placeholder: 'auto', check: 'region' },
  {
    key: 'GEOCODER_URL',
    group: 'address',
    secret: false,
    placeholder: 'https://nominatim.example.org/search',
    check: 'url',
  },
  { key: 'CDN_PURGE_URL', group: 'cdn', secret: false, placeholder: 'https://purge.example.org/hook', check: 'url' },
  { key: 'CDN_PURGE_TOKEN', group: 'cdn', secret: true, placeholder: 'the token your CDN gave you' },
  {
    key: 'LOG_EXPORT_ENDPOINT',
    group: 'logExport',
    secret: false,
    placeholder: 'https://s3.us-west-2.amazonaws.com',
    check: 'url',
  },
  { key: 'LOG_EXPORT_BUCKET', group: 'logExport', secret: false, placeholder: 'home-org-browse-local-log' },
  { key: 'LOG_EXPORT_ACCESS_KEY_ID', group: 'logExport', secret: false, placeholder: 'AKIA…' },
  {
    key: 'LOG_EXPORT_SECRET_ACCESS_KEY',
    group: 'logExport',
    secret: true,
    placeholder: '40 letters, numbers and symbols',
  },
  { key: 'LOG_EXPORT_REGION', group: 'logExport', secret: false, placeholder: 'auto', check: 'region' },
];

export const CONFIG_GROUPS: readonly ConfigGroup[] = [
  'site',
  'mail',
  'phone',
  'streetPhotos',
  'storage',
  'address',
  'cdn',
  'logExport',
];

const BY_KEY = new Map(CONFIG_KEYS.map((k) => [k.key, k]));
export const configKey = (key: string): ConfigKey | undefined => BY_KEY.get(key);

/** Why a value can't be saved (a message key), or null. Empty is always allowed: it means "use the server's value". */
export function checkConfigValue(key: string, value: string): string | null {
  const def = BY_KEY.get(key);
  if (!def) return 'settings.error.unknown';
  if (!value) return null;
  if (value.length > 2000 || /[\r\n]/.test(value)) return 'settings.error.format';
  switch (def.check) {
    case 'url':
      try {
        const u = new URL(value);
        return u.protocol === 'https:' || u.protocol === 'http:' ? null : 'settings.error.url';
      } catch {
        return 'settings.error.url';
      }
    case 'from':
      return /^[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+$|<[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+>$/.test(value)
        ? null
        : 'settings.error.from';
    case 'twilioAccount':
      return /^AC[0-9a-f]{32}$/i.test(value) ? null : 'settings.error.twilioAccount';
    case 'twilioService':
      return /^VA[0-9a-f]{32}$/i.test(value) ? null : 'settings.error.twilioService';
    case 'region':
      return /^[a-z0-9-]{2,30}$/.test(value) ? null : 'settings.error.region';
    default:
      return null;
  }
}

// ---- Reading ---------------------------------------------------------------------------------------------------------

const MAX_AGE_MS = 30_000;
let snapshot: Record<string, string> = {};
let loadedAt = 0;
let loading: Promise<void> | null = null;

/** The newest value per key, decrypted; keys cleared on the page (or unreadable) are left out. */
export async function loadConfig(db: Pick<Db, 'execute'>): Promise<Record<string, string>> {
  const rows = (await db.execute(
    sql`SELECT DISTINCT ON (key) key, value_enc FROM config_values ORDER BY key, set_at DESC, id DESC`,
  )) as unknown as Array<{ key: string; value_enc: string | null }>;
  const out: Record<string, string> = {};
  for (const r of rows) {
    if (!r.value_enc || !BY_KEY.has(r.key)) continue;
    try {
      out[r.key] = decryptSecret(r.value_enc).secret;
    } catch {
      // Saved under a different SECRET_KEY: the server's value is used until someone saves it again.
      console.error(`config: ${r.key} can't be read with this server's SECRET_KEY; using the server's value`);
    }
  }
  return out;
}

/** Reloads the snapshot when it's older than 30 seconds (or always, with maxAgeMs 0). A failure keeps the last one. */
export async function refreshConfig(db: Pick<Db, 'execute'> | null, maxAgeMs = MAX_AGE_MS): Promise<void> {
  if (!db || Date.now() - loadedAt < maxAgeMs) return;
  loading ??= loadConfig(db)
    .then((s) => {
      snapshot = s;
      loadedAt = Date.now();
    })
    .catch((e) => console.error('config: could not load settings:', e))
    .finally(() => {
      loading = null;
    });
  await loading;
}

/** A setting: the page's value, else the server's environment variable, else undefined. */
export function setting(key: string): string | undefined {
  return snapshot[key] || process.env[key] || undefined;
}

/** The value saved on the settings page, ignoring the environment. */
export function pageSetting(key: string): string | undefined {
  return snapshot[key] || undefined;
}

/** Where a setting's value comes from, for the settings page. */
export function settingSource(key: string): 'page' | 'server' | 'none' {
  return snapshot[key] ? 'page' : process.env[key] ? 'server' : 'none';
}

/** The environment with the page's values on top, for code that takes an env object. */
export function settingsEnv(): NodeJS.ProcessEnv {
  return { ...process.env, ...snapshot };
}

/** Sets the snapshot directly (tests, and right after a change in this process). */
export function useConfigSnapshot(values: Record<string, string>): void {
  snapshot = { ...values };
  loadedAt = Date.now();
}

// ---- Changing --------------------------------------------------------------------------------------------------------

export interface ConfigActor {
  id: string | null;
  name: string;
  /** "Super admin", or "Server" for the command line. */
  role: string;
}

export type ConfigResult = { ok: true; id: string } | { ok: false; error: string };

/** "••••••••3f9a": enough to tell two values apart, not to use one. */
export const maskSecret = (v: string): string => (v.length >= 12 ? `••••••••${v.slice(-4)}` : '••••••••');

async function write(
  db: Db,
  actor: ConfigActor,
  key: string,
  value: string,
  reason: string,
  restoredFrom: string | null,
): Promise<ConfigResult> {
  if (actor.role !== 'Super admin' && actor.role !== 'Server') return { ok: false, error: 'settings.error.notAllowed' };
  const clean = value.trim();
  const problem = checkConfigValue(key, clean);
  if (problem) return { ok: false, error: problem };
  const def = BY_KEY.get(key)!;
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(configValues)
      .values({
        key,
        valueEnc: clean ? encryptSecret(clean) : null,
        setById: actor.id,
        setByName: actor.name,
        reason: reason.trim().slice(0, 500),
        restoredFrom,
      })
      .returning({ id: configValues.id });
    await appendLog(tx, {
      actorId: actor.id,
      actorName: actor.name,
      role: actor.role,
      action: restoredFrom
        ? 'Restored an instance setting'
        : clean
          ? 'Changed an instance setting'
          : 'Cleared an instance setting',
      target: `setting:${key}`,
      targetName: key,
      // Never the value: the log is public in summary and exported off the instance.
      after: clean ? (def.secret ? 'New secret value' : 'New value') : "Empty: the server's value is used",
      reason: reason.trim() || (restoredFrom ? 'Restored an earlier value' : 'Instance settings'),
      kind: 'action',
    });
    return row!.id;
  });
  loadedAt = 0; // this process reads the change on its next request
  return { ok: true, id };
}

/** Saves a setting (empty clears it, so the server's value is used). Super admins and the server command only. */
export function setConfig(
  db: Db,
  actor: ConfigActor,
  key: string,
  value: string,
  reason: string,
): Promise<ConfigResult> {
  return write(db, actor, key, value, reason, null);
}

export interface ConfigHistoryRow {
  id: string;
  key: string;
  setAt: Date;
  setByName: string;
  reason: string;
  restoredFrom: string | null;
  cleared: boolean;
  /** The value, masked for secrets; null when it can't be read with this server's key. */
  shown: string | null;
}

/** A setting's past values, newest first; the first row is the current one. */
export async function configHistory(db: Db, key: string, limit = 20): Promise<ConfigHistoryRow[]> {
  const def = BY_KEY.get(key);
  if (!def) return [];
  const rows = await db
    .select()
    .from(configValues)
    .where(eq(configValues.key, key))
    .orderBy(desc(configValues.setAt), desc(configValues.id))
    .limit(limit);
  return rows.map((r) => {
    let shown: string | null = '';
    if (r.valueEnc) {
      try {
        const v = decryptSecret(r.valueEnc).secret;
        shown = def.secret ? maskSecret(v) : v;
      } catch {
        shown = null;
      }
    }
    return {
      id: r.id,
      key: r.key,
      setAt: r.setAt,
      setByName: r.setByName,
      reason: r.reason,
      restoredFrom: r.restoredFrom,
      cleared: !r.valueEnc,
      shown,
    };
  });
}

/** Puts an earlier value back, as a new change (so it can itself be undone). */
export async function restoreConfig(
  db: Db,
  actor: ConfigActor,
  historyId: string,
  reason: string,
): Promise<ConfigResult> {
  if (!/^[0-9a-f-]{36}$/i.test(historyId)) return { ok: false, error: 'settings.error.missing' };
  const [row] = await db.select().from(configValues).where(eq(configValues.id, historyId));
  if (!row) return { ok: false, error: 'settings.error.missing' };
  let value = '';
  if (row.valueEnc) {
    try {
      value = decryptSecret(row.valueEnc).secret;
    } catch {
      return { ok: false, error: 'settings.error.unreadable' };
    }
  }
  return write(db, actor, row.key, value, reason, row.id);
}

/** The value before the current one, for the server command: the row to restore, or null when there's none. */
export async function previousConfig(db: Db, key: string): Promise<string | null> {
  const [, before] = await db
    .select({ id: configValues.id })
    .from(configValues)
    .where(eq(configValues.key, key))
    .orderBy(desc(configValues.setAt), desc(configValues.id))
    .limit(2);
  return before?.id ?? null;
}
