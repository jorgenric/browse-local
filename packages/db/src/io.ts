// Moving data in and out of an instance (decision 0034): the setup file, boundary files, seed files and a full export of
// the public data. Files are for setup, imports and exports; after that, admins edit everything on the admin pages.
import { slugify, parseSeed, screenShops, isAnotherLocation, normAddress, type SeedFile } from '@browse-local/rules';
import { eq, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import {
  categories,
  districts,
  instanceSettings,
  neighborhoods,
  shops,
  shoppingBlocks,
  hiddenBlocks,
  collections,
  collectionCategories,
  shopContent,
  users,
  adminRoles,
} from './schema.ts';

export const SETUP_FORMAT = 'browse-local-setup/1';
export const EXPORT_FORMAT = 'browse-local-export/1';

export interface SetupFile {
  format: typeof SETUP_FORMAT;
  settings: {
    communityName: string;
    communitySlug?: string;
    region: string;
    regionCode?: string;
    country?: string;
    /** The site's language, e.g. "es"; English when missing or not translated yet (B-49). */
    locale?: string;
    timeZone: string;
    registryName?: string;
    registryUrl?: string;
    boundarySource?: string;
    otherCommunities?: { name: string; url: string }[];
  };
  /** Districts in order, each with its neighborhoods. A community without districts lists one with "named": false. */
  districts: Array<{
    name: string;
    slug?: string;
    officialName?: string;
    named?: boolean;
    coverageNote?: string;
    neighborhoods: Array<string | { name: string; aliases?: string[] }>;
  }>;
  categories: Array<{
    id: string;
    label: string;
    carries: string;
    color: string;
    examples?: string[];
    aliases?: string[];
    glyphs?: string[];
  }>;
  /** The first super admins (decision 0026): they sign in with these emails. */
  superAdmins?: Array<{ email: string; name?: string }>;
  /**
   * The first other admins, before governance can add them (decision 0004): a role and, optionally, a home area, as
   * a district or neighborhood name. Later changes go through governance proposals.
   */
  admins?: Array<{ email: string; name?: string; role: 'Region admin' | 'Moderator' | 'Steward'; home?: string }>;
}

/** Problems with a setup file, in plain words; empty when it's usable. */
export function checkSetup(file: unknown): string[] {
  const f = file as Partial<SetupFile> | null;
  const errors: string[] = [];
  if (f?.format !== SETUP_FORMAT) errors.push(`"format" should be "${SETUP_FORMAT}".`);
  if (!f?.settings?.communityName) errors.push('"settings.communityName" is missing.');
  if (!f?.settings?.region) errors.push('"settings.region" is missing (the state or province, for addresses).');
  if (!f?.settings?.timeZone) errors.push('"settings.timeZone" is missing, e.g. "America/Los_Angeles".');
  if (!Array.isArray(f?.districts) || !f.districts.length)
    errors.push('"districts" should list at least one district (or one unnamed group).');
  if (!Array.isArray(f?.categories) || !f.categories.length)
    errors.push('"categories" should list at least one category.');
  const hoodSlugs = (f?.districts ?? []).flatMap((d) =>
    d.neighborhoods.map((n) => slugify(typeof n === 'string' ? n : n.name)),
  );
  const dup = hoodSlugs.find((s, i) => hoodSlugs.indexOf(s) !== i);
  if (dup) errors.push(`Neighborhood "${dup}" is listed twice.`);
  return errors;
}

/** Imports a setup file in one transaction: settings, districts, neighborhoods and categories (added or updated). */
export async function importSetup(
  db: Db,
  file: SetupFile,
): Promise<{ districts: number; neighborhoods: number; categories: number }> {
  const errors = checkSetup(file);
  if (errors.length) throw new Error(errors.join(' '));
  return db.transaction(async (tx) => {
    const st = file.settings;
    const values = {
      communityName: st.communityName,
      communitySlug: st.communitySlug ?? slugify(st.communityName),
      region: st.region,
      regionCode: st.regionCode ?? null,
      country: st.country ?? 'us',
      locale: st.locale ?? 'en',
      timeZone: st.timeZone,
      registryName: st.registryName ?? null,
      registryUrl: st.registryUrl ?? null,
      boundarySource: st.boundarySource ?? null,
      otherCommunities: st.otherCommunities ?? [],
    };
    await tx
      .insert(instanceSettings)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: instanceSettings.id, set: values });
    let hoodCount = 0;
    for (const [i, d] of file.districts.entries()) {
      const slug = d.slug ?? slugify(d.name);
      const row = {
        name: d.name,
        officialName: d.officialName ?? null,
        named: d.named ?? true,
        coverageNote: d.coverageNote ?? null,
        sortOrder: i,
      };
      const [district] = await tx
        .insert(districts)
        .values({ slug, ...row })
        .onConflictDoUpdate({ target: districts.slug, set: row })
        .returning();
      for (const [j, n] of d.neighborhoods.entries()) {
        const name = typeof n === 'string' ? n : n.name;
        const nrow = {
          name,
          districtId: district!.id,
          aliases: typeof n === 'string' ? [] : (n.aliases ?? []),
          sortOrder: j,
        };
        await tx
          .insert(neighborhoods)
          .values({ slug: slugify(name), ...nrow })
          .onConflictDoUpdate({ target: neighborhoods.slug, set: nrow });
        hoodCount++;
      }
    }
    for (const [i, c] of file.categories.entries()) {
      const row = {
        label: c.label,
        carries: c.carries,
        color: c.color,
        examples: c.examples ?? [],
        aliases: c.aliases ?? [],
        glyphs: c.glyphs ?? [],
        sortOrder: i,
      };
      await tx
        .insert(categories)
        .values({ id: c.id, ...row })
        .onConflictDoUpdate({ target: categories.id, set: row });
    }
    for (const sa of file.superAdmins ?? []) {
      const email = sa.email.trim().toLowerCase();
      const [user] = await tx
        .insert(users)
        .values({ email, name: sa.name ?? null })
        .onConflictDoUpdate({ target: users.email, set: { name: sa.name ?? null } })
        .returning();
      const existing = await tx
        .select({ id: adminRoles.id })
        .from(adminRoles)
        .where(sql`${adminRoles.userId} = ${user!.id} AND ${adminRoles.role} = 'Super admin'`);
      if (!existing.length) await tx.insert(adminRoles).values({ userId: user!.id, role: 'Super admin' });
    }
    for (const a of file.admins ?? []) {
      const email = a.email.trim().toLowerCase();
      const [user] = await tx
        .insert(users)
        .values({ email, name: a.name ?? null })
        .onConflictDoUpdate({ target: users.email, set: { name: a.name ?? null } })
        .returning();
      const existing = await tx.select({ id: adminRoles.id }).from(adminRoles).where(eq(adminRoles.userId, user!.id));
      if (existing.length) continue;
      const homeSlug = a.home ? slugify(a.home) : null;
      const [district] = homeSlug
        ? await tx.select({ id: districts.id }).from(districts).where(eq(districts.slug, homeSlug))
        : [];
      const [hood] =
        homeSlug && !district
          ? await tx.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.slug, homeSlug))
          : [];
      await tx.insert(adminRoles).values({
        userId: user!.id,
        role: a.role,
        homeDistrictId: district?.id ?? null,
        homeNeighborhoodId: hood?.id ?? null,
      });
    }
    return { districts: file.districts.length, neighborhoods: hoodCount, categories: file.categories.length };
  });
}

/** Neighborhood slug for a name or alias, from the instance's neighborhoods. */
async function hoodLookup(db: Db): Promise<Map<string, { id: string; slug: string }>> {
  const rows = await db
    .select({
      id: neighborhoods.id,
      slug: neighborhoods.slug,
      name: neighborhoods.name,
      aliases: neighborhoods.aliases,
    })
    .from(neighborhoods);
  const map = new Map<string, { id: string; slug: string }>();
  for (const r of rows) for (const n of [r.name, ...r.aliases]) map.set(slugify(n), { id: r.id, slug: r.slug });
  return map;
}

/**
 * Sets neighborhood boundaries from a GeoJSON FeatureCollection (decision 0018), matching each feature's name (or
 * alias) to a neighborhood. Features with no matching neighborhood are reported, not imported.
 */
export async function importBoundaries(
  db: Db,
  geojson: { features: Array<{ properties: Record<string, unknown>; geometry: { type: string } }> },
  nameProperty = 'name',
): Promise<{ matched: string[]; unmatched: string[] }> {
  const lookup = await hoodLookup(db);
  const matched: string[] = [];
  const unmatched: string[] = [];
  for (const f of geojson.features) {
    const name = String(f.properties[nameProperty] ?? '');
    if (!['Polygon', 'MultiPolygon'].includes(f.geometry.type)) continue;
    const hood = lookup.get(slugify(name));
    if (!hood) {
      unmatched.push(name);
      continue;
    }
    await db
      .update(neighborhoods)
      .set({ boundary: JSON.stringify(f.geometry) })
      .where(eq(neighborhoods.id, hood.id));
    matched.push(hood.slug);
  }
  return { matched, unmatched };
}

export interface SeedImportSummary {
  listed: number;
  unconfirmed: number;
  skipped: { duplicate: number; notFit: number; incomplete: number };
}

/**
 * Imports a seed file (decision 0020). Shops screened "ready" with two or more sources are listed; other ready shops
 * arrive unconfirmed, waiting for an admin to check them. With otherLocations, possible duplicates that only share a name
 * with a listed shop and sit at a different address are imported too.
 */
export async function importSeed(db: Db, text: string, { otherLocations = false } = {}): Promise<SeedImportSummary> {
  const { file, errors } = parseSeed(text);
  if (!file) throw new Error(errors.join(' '));
  return importSeedFile(db, file, { otherLocations });
}

/**
 * Imports screened shops. The setup command lists shops with two or more sources at once (decision 0002); the admin
 * page's "Seed with an LLM" brings every shop in unconfirmed for an admin to check (decision 0020).
 */
export async function importSeedFile(
  db: Db,
  file: SeedFile,
  { otherLocations = false, listWithTwoSources = true } = {},
): Promise<SeedImportSummary> {
  const lookup = await hoodLookup(db);
  const cats = (await db.select({ id: categories.id }).from(categories)).map((c) => c.id);
  const existingRows = await db
    .select({
      name: shops.name,
      slug: shops.slug,
      number: shops.streetNumber,
      street: shops.street,
      website: shops.website,
    })
    .from(shops);
  const existing = existingRows.map((r) => ({
    name: r.name,
    address: r.number && r.street ? `${r.number} ${r.street}` : null,
    website: r.website,
  }));
  const known = [...lookup.keys()];
  const screened = screenShops(file, known, cats, existing);
  const addresses = existing.map((e) => e.address).filter((a): a is string => !!a);
  const taken = new Set(existingRows.map((r) => r.slug));
  const summary: SeedImportSummary = { listed: 0, unconfirmed: 0, skipped: { duplicate: 0, notFit: 0, incomplete: 0 } };
  const toInsert: (typeof shops.$inferInsert)[] = [];
  for (const s of screened) {
    const take = s.status === 'ready' || (otherLocations && isAnotherLocation(s, addresses));
    if (!take) {
      if (s.status === 'duplicate') summary.skipped.duplicate++;
      else if (s.status === 'not-fit') summary.skipped.notFit++;
      else summary.skipped.incomplete++;
      continue;
    }
    const shop = s.shop;
    const hood = lookup.get(slugify(shop.neighborhood));
    const m = shop.address?.match(/^(\d+)[A-Z]?\s+(.+)$/);
    let slug = slugify(shop.name);
    if (taken.has(slug)) slug = `${slug}-${hood?.slug ?? 'shop'}`;
    for (let n = 2; taken.has(slug); n++) slug = `${slugify(shop.name)}-${n}`;
    taken.add(slug);
    const listed = listWithTwoSources && (shop.sources?.length ?? 0) >= 2;
    if (listed) summary.listed++;
    else summary.unconfirmed++;
    if (shop.address) addresses.push(normAddress(shop.address));
    toInsert.push({
      slug,
      name: shop.name,
      source: 'import',
      reviewStatus: listed ? 'listed' : 'unconfirmed',
      presence: shop.presence ?? 'storefront',
      categoryId: shop.category,
      kind: shop.kind ?? null,
      neighborhoodId: hood?.id ?? null,
      streetNumber: m ? Number(m[1]) : null,
      street: m ? m[2]! : null,
      place: m ? null : (shop.address ?? shop.place ?? null),
      city: shop.city ?? null,
      postcode: shop.postcode ?? null,
      lat: shop.lat ?? null,
      lon: shop.lon ?? null,
      phone: shop.phone ?? null,
      website: shop.website ?? null,
      hours: shop.hours ?? null,
      independent: shop.independent ?? null,
      fitReason: shop.fit_reason ?? null,
      seedSources: shop.sources,
      osmUrl: shop.sources.find((u) => /openstreetmap\.org\/(node|way|relation)\/\d+/.test(u)) ?? null,
      seedConfidence: shop.confidence ?? null,
      confirmedAt: listed ? new Date() : null,
    });
  }
  if (toInsert.length) await db.insert(shops).values(toInsert);
  return summary;
}

/** The instance's public data, for moving hosts, backups or sharing under its open license. No accounts or admin log. */
export async function exportPublic(db: Db) {
  const [settings] = await db.select().from(instanceSettings);
  const hoodRows = await db
    .select({
      id: neighborhoods.id,
      slug: neighborhoods.slug,
      name: neighborhoods.name,
      districtId: neighborhoods.districtId,
      aliases: neighborhoods.aliases,
      intro: neighborhoods.intro,
      boundary: sql<string | null>`ST_AsGeoJSON(${neighborhoods.boundary})`,
    })
    .from(neighborhoods)
    .orderBy(neighborhoods.sortOrder);
  const shopRows = await db
    .select({ shop: shops, content: shopContent })
    .from(shops)
    .leftJoin(shopContent, eq(shopContent.shopId, shops.id))
    .where(sql`${shops.reviewStatus} = 'listed' AND ${shops.pageStatus} <> 'hidden'`)
    .orderBy(shops.slug);
  const collectionRows = await db.select().from(collections);
  const collectionCats = await db.select().from(collectionCategories);
  return {
    format: EXPORT_FORMAT,
    exportedAt: new Date().toISOString(),
    settings: settings ? { ...settings, id: undefined } : null,
    districts: await db.select().from(districts).orderBy(districts.sortOrder),
    neighborhoods: hoodRows.map((h) => ({ ...h, boundary: h.boundary ? JSON.parse(h.boundary) : null })),
    categories: await db.select().from(categories).orderBy(categories.sortOrder),
    shops: shopRows.map(({ shop, content }) => {
      // Strip internal fields: review status, hashes and seed notes stay in the instance.
      const { location: _location, seedConfidence: _confidence, ...facts } = shop;
      return { ...facts, content: content ?? null };
    }),
    shoppingBlocks: await db.select().from(shoppingBlocks),
    hiddenBlocks: (await db.select().from(hiddenBlocks)).map((h) => h.slug),
    collections: collectionRows.map((c) => ({
      ...c,
      categories: collectionCats.filter((x) => x.collectionId === c.id).map((x) => x.categoryId),
    })),
  };
}
