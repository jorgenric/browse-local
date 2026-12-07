// Instance settings against a real database. Needs DATABASE_URL (CI provides one); skipped otherwise.
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './client.ts';
import {
  checkConfigValue,
  configHistory,
  loadConfig,
  previousConfig,
  refreshConfig,
  restoreConfig,
  setConfig,
  setting,
  settingSource,
  useConfigSnapshot,
} from './config.ts';
import { runMigrations } from './migrate.ts';
import { adminLog, configValues } from './schema.ts';

const url = process.env.DATABASE_URL;
const SUPER = { id: null, name: 'Config Tester', role: 'Super admin' };

describe('checkConfigValue', () => {
  it('accepts empty, and checks the shape of what it knows', () => {
    expect(checkConfigValue('SITE_URL', '')).toBeNull();
    expect(checkConfigValue('SITE_URL', 'https://example.org')).toBeNull();
    expect(checkConfigValue('SITE_URL', 'example.org')).toBe('settings.error.url');
    expect(checkConfigValue('MAIL_FROM', 'Browse Local <hi@example.org>')).toBeNull();
    expect(checkConfigValue('MAIL_FROM', 'hi@example.org')).toBeNull();
    expect(checkConfigValue('MAIL_FROM', 'nobody')).toBe('settings.error.from');
    expect(checkConfigValue('TWILIO_ACCOUNT_SID', `AC${'a'.repeat(32)}`)).toBeNull();
    expect(checkConfigValue('TWILIO_ACCOUNT_SID', 'VA123')).toBe('settings.error.twilioAccount');
    expect(checkConfigValue('POSTMARK_TOKEN', 'two\nlines')).toBe('settings.error.format');
    expect(checkConfigValue('DATABASE_URL', 'postgres://x')).toBe('settings.error.unknown');
  });
});

describe('setting', () => {
  it('prefers the page, then the server, and says where a value comes from', () => {
    process.env.GEOCODER_URL = 'https://server.example.org/search';
    useConfigSnapshot({});
    expect(setting('GEOCODER_URL')).toBe('https://server.example.org/search');
    expect(settingSource('GEOCODER_URL')).toBe('server');
    useConfigSnapshot({ GEOCODER_URL: 'https://page.example.org/search' });
    expect(setting('GEOCODER_URL')).toBe('https://page.example.org/search');
    expect(settingSource('GEOCODER_URL')).toBe('page');
    delete process.env.GEOCODER_URL;
    useConfigSnapshot({});
    expect(setting('GEOCODER_URL')).toBeUndefined();
    expect(settingSource('GEOCODER_URL')).toBe('none');
  });
});

describe.skipIf(!url)('instance settings', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    await runMigrations(url);
    ({ db, close } = createDb(url));
    await db.delete(configValues).where(inArray(configValues.key, ['MAPILLARY_TOKEN', 'MAIL_FROM']));
  });
  afterAll(async () => {
    await db.delete(configValues).where(inArray(configValues.key, ['MAPILLARY_TOKEN', 'MAIL_FROM']));
    useConfigSnapshot({});
    await close();
  });

  it('stores values encrypted, logs the change without the value, and reads the newest', async () => {
    expect((await setConfig(db, SUPER, 'MAPILLARY_TOKEN', 'MLY|first|secretvalue1', 'Setting up')).ok).toBe(true);
    expect((await setConfig(db, SUPER, 'MAPILLARY_TOKEN', 'MLY|second|secretvalue2', 'New app')).ok).toBe(true);
    const rows = await db.select().from(configValues).where(eq(configValues.key, 'MAPILLARY_TOKEN'));
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.valueEnc).not.toContain('secretvalue');
    expect((await loadConfig(db)).MAPILLARY_TOKEN).toBe('MLY|second|secretvalue2');
    await refreshConfig(db, 0);
    expect(setting('MAPILLARY_TOKEN')).toBe('MLY|second|secretvalue2');

    const logged = await db.select().from(adminLog).where(eq(adminLog.target, 'setting:MAPILLARY_TOKEN'));
    expect(logged.length).toBeGreaterThanOrEqual(2);
    for (const e of logged) expect(JSON.stringify(e)).not.toContain('secretvalue');
  });

  it('shows secrets masked in the history, and anyone super can put an earlier value back', async () => {
    const history = await configHistory(db, 'MAPILLARY_TOKEN');
    expect(history.map((h) => h.shown)).toEqual(['••••••••lue2', '••••••••lue1']);
    const r = await restoreConfig(db, { id: null, name: 'Another Super', role: 'Super admin' }, history[1]!.id, '');
    expect(r.ok).toBe(true);
    expect((await loadConfig(db)).MAPILLARY_TOKEN).toBe('MLY|first|secretvalue1');
    const after = await configHistory(db, 'MAPILLARY_TOKEN');
    expect(after[0]!.restoredFrom).toBe(history[1]!.id);
    expect(after[0]!.setByName).toBe('Another Super');
  });

  it('lets the server command undo the last change and clear a value, so the environment is used', async () => {
    const server = { id: null, name: 'Server command', role: 'Server' };
    const before = await previousConfig(db, 'MAPILLARY_TOKEN');
    expect((await restoreConfig(db, server, before!, 'Fixed from the server')).ok).toBe(true);
    expect((await loadConfig(db)).MAPILLARY_TOKEN).toBe('MLY|second|secretvalue2');
    expect((await setConfig(db, server, 'MAPILLARY_TOKEN', '', 'Fixed from the server')).ok).toBe(true);
    expect((await loadConfig(db)).MAPILLARY_TOKEN).toBeUndefined();
    expect((await configHistory(db, 'MAPILLARY_TOKEN'))[0]!.cleared).toBe(true);
  });

  it('refuses other admins and bad values', async () => {
    expect(await setConfig(db, { id: null, name: 'Mod', role: 'Moderator' }, 'MAIL_FROM', 'a@b.org', 'x')).toEqual({
      ok: false,
      error: 'settings.error.notAllowed',
    });
    expect(await setConfig(db, SUPER, 'MAIL_FROM', 'not an address', 'x')).toEqual({
      ok: false,
      error: 'settings.error.from',
    });
    expect(await setConfig(db, SUPER, 'DATABASE_URL', 'postgres://x', 'x')).toEqual({
      ok: false,
      error: 'settings.error.unknown',
    });
  });
});
