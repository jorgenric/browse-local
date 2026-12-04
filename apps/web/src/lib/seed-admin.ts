// "Seed with an LLM" on the admin pages (B-37, decision 0020): the prompt, checking a returned file, importing its
// ready shops as unconfirmed, and listing those with two or more sources together. Importing and listing need a
// moderator or region admin; every step is logged.
import { appendLog, categories, importSeedFile, neighborhoods, shops, takeAction } from '@browse-local/db';
import { checkRole, parseSeed, screenShops, slugify, type AdminUser, type ScreenedShop } from '@browse-local/rules';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { purge } from './cache.ts';
import { getDb } from './db.ts';
import { clearPlacesCache } from './places.ts';
import { clearSearchIndex } from './search-index.ts';

export const canImport = (a: AdminUser) => checkRole(a, 'hide-listing').ok; // moderators, region admins, super admins

export async function promptCategories() {
  return getDb()!
    .select({ id: categories.id, label: categories.label, carries: categories.carries })
    .from(categories)
    .orderBy(asc(categories.sortOrder));
}

export interface SeedCheck {
  errors: string[];
  screened: ScreenedShop[];
  newHoods: string[];
  counts: Record<'ready' | 'duplicate' | 'notFit' | 'incomplete', number>;
}

export async function checkSeed(text: string): Promise<SeedCheck> {
  const db = getDb()!;
  const { file, errors } = parseSeed(text);
  const empty = { ready: 0, duplicate: 0, notFit: 0, incomplete: 0 };
  if (!file) return { errors, screened: [], newHoods: [], counts: empty };
  const hoods = await db.select({ name: neighborhoods.name, aliases: neighborhoods.aliases }).from(neighborhoods);
  const known = hoods.flatMap((h) => [h.name, ...h.aliases]).map(slugify);
  const fileHoods = file.neighborhoods.map((n) => n.name);
  const cats = (await db.select({ id: categories.id }).from(categories)).map((c) => c.id);
  const existing = (
    await db
      .select({ name: shops.name, number: shops.streetNumber, street: shops.street, website: shops.website })
      .from(shops)
  ).map((r) => ({
    name: r.name,
    address: r.number && r.street ? `${r.number} ${r.street}` : null,
    website: r.website,
  }));
  // Shops in the file's own new neighborhoods still screen as ready; they arrive without a neighborhood until added.
  const screened = screenShops(file, [...known, ...fileHoods.map(slugify)], cats, existing);
  const counts = { ...empty };
  for (const s of screened) counts[s.status === 'not-fit' ? 'notFit' : s.status]++;
  return { errors, screened, newHoods: fileHoods.filter((n) => !known.includes(slugify(n))), counts };
}

export async function importChecked(admin: AdminUser, text: string): Promise<number | 'role' | 'file'> {
  if (!canImport(admin)) return 'role';
  const { file } = parseSeed(text);
  if (!file) return 'file';
  const db = getDb()!;
  const summary = await importSeedFile(db, file, { listWithTwoSources: false });
  await db.transaction((tx) =>
    appendLog(tx, {
      actorId: admin.id,
      actorName: admin.name,
      role: admin.role,
      region: admin.homeLabel,
      action: 'Seed import',
      target: 'seed',
      targetName: file.community.name,
      after: `${summary.unconfirmed} shops unconfirmed; skipped ${summary.skipped.duplicate} duplicates, ${summary.skipped.notFit} not a fit, ${summary.skipped.incomplete} missing details`,
      reason: 'Seed with an LLM (decision 0020)',
    }),
  );
  return summary.unconfirmed;
}

/** Lists every unconfirmed imported shop with two or more sources, each through the action service. */
export async function listWithTwoSources(admin: AdminUser, reason: string): Promise<number | 'role'> {
  if (!canImport(admin)) return 'role';
  const db = getDb()!;
  const rows = await db
    .select({ slug: shops.slug })
    .from(shops)
    .where(
      and(
        eq(shops.reviewStatus, 'unconfirmed'),
        inArray(shops.source, ['import', 'seed']),
        sql`cardinality(${shops.seedSources}) >= 2`,
      ),
    );
  let n = 0;
  for (const r of rows) {
    const out = await takeAction(db, {
      adminUserId: admin.id,
      action: 'add-stub',
      shopSlug: r.slug,
      reason: reason.trim() || 'Two independent sources (decision 0002)',
    });
    if (out.status === 'done') n++;
  }
  if (n) await purge(['/*'], [clearPlacesCache, clearSearchIndex]);
  return n;
}
