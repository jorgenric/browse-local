// The instance's settings (decision 0034), read from the database and cached briefly. Without a database, or before
// setup, pages still render with the plain site name.
import { instanceSettings, type OtherCommunity, type RegionSettings } from '@browse-local/db';
import { getDb } from './db.ts';

export interface SiteSettings {
  siteName: string;
  communityName: string | null;
  boundarySource: string | null;
  otherCommunities: OtherCommunity[];
  timeZone: string;
  region: string | null;
  country: string;
  /** The city page's intro, written by admins (B-35). */
  intro: string | null;
  regionSettings: RegionSettings;
  locale: string;
}

const FALLBACK: SiteSettings = {
  siteName: 'Browse Local',
  communityName: null,
  boundarySource: null,
  otherCommunities: [],
  timeZone: 'UTC',
  region: null,
  country: 'us',
  intro: null,
  regionSettings: {},
  locale: 'en',
};
const TTL_MS = 60_000;
let cached: { at: number; value: SiteSettings } | null = null;

export async function getSettings(): Promise<SiteSettings> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const db = getDb();
  let value = FALLBACK;
  if (db) {
    try {
      const [row] = await db.select().from(instanceSettings).limit(1);
      if (row)
        value = {
          siteName: row.siteName,
          communityName: row.communityName,
          boundarySource: row.boundarySource,
          otherCommunities: row.otherCommunities,
          timeZone: row.timeZone,
          region: row.regionCode ?? row.region,
          country: row.country,
          intro: row.intro,
          regionSettings: row.regionSettings,
          locale: row.locale,
        };
    } catch {
      // A database problem shows on /health; pages fall back to the plain site name.
    }
  }
  cached = { at: Date.now(), value };
  return value;
}

/** Forget the cached settings, after an admin edits them. */
export function clearSettingsCache(): void {
  cached = null;
}
