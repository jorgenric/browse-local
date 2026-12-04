// The community's places and listed shops, read from the database and cached briefly (pages are also cached at the
// CDN, decision 0031). Shopping blocks combine the admins' named blocks with blocks found in the shop data, minus any
// they hid (decision 0028). Where shoppers start comes from the rules package (decision 0029).
import {
  categories,
  districts,
  getSettingsRow,
  hiddenBlocks,
  neighborhoods,
  shoppingBlocks,
  shops,
} from '@browse-local/db';
import {
  browseRoot,
  effectiveStatus,
  findShoppingBlocks,
  leavesListings,
  levelShown,
  todayIn,
  type EffectiveStatus,
  type Root,
  type RootLevel,
} from '@browse-local/rules';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { getDb } from './db.ts';

export interface ShopView {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryLabel: string;
  color: string;
  glyphs: string[];
  claimed: boolean;
  /** Today's owner-set status (decision 0012); shops closed for good aren't in the lists. */
  status: EffectiveStatus;
  kind: string | null;
  number: number | null;
  street: string | null;
  place: string | null;
  lat: number | null;
  lon: number | null;
  hoodSlug: string | null;
  /** The owner's published one-liner and storefront photo (B-30a), for cards and the street walk. */
  tagline: string | null;
  photoKey: string | null;
}

export interface Boundary {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

export interface HoodView {
  id: string;
  slug: string;
  name: string;
  districtSlug: string;
  aliases: string[];
  intro: string | null;
  boundary: Boundary | null;
  shops: ShopView[];
}

export interface DistrictView {
  slug: string;
  name: string;
  named: boolean;
  officialName: string | null;
  intro: string | null;
  coverageNote: string | null;
  hoods: HoodView[];
  shops: ShopView[];
}

export interface BlockView {
  slug: string;
  name: string;
  short: string;
  street: string;
  from: number;
  to: number;
  blurb: string;
  named: boolean;
  shops: ShopView[];
  hoodSlugs: string[];
}

export interface Places {
  communityName: string;
  root: Root;
  districts: DistrictView[];
  hoods: HoodView[];
  blocks: BlockView[];
  shops: ShopView[];
  shows: (level: RootLevel) => boolean;
}

const TTL_MS = 30_000;
let cached: { at: number; value: Places | null } | null = null;

export async function getPlaces(): Promise<Places | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const value = await loadPlaces().catch(() => null);
  cached = { at: Date.now(), value };
  return value;
}

async function loadPlaces(): Promise<Places | null> {
  const db = getDb();
  if (!db) return null;
  const settings = await getSettingsRow(db);
  if (!settings) return null;
  const districtRows = await db.select().from(districts).orderBy(asc(districts.sortOrder));
  const hoodRows = await db
    .select({
      id: neighborhoods.id,
      slug: neighborhoods.slug,
      name: neighborhoods.name,
      districtId: neighborhoods.districtId,
      aliases: neighborhoods.aliases,
      intro: neighborhoods.intro,
      // Simplified for drawing: small maps don't need survey-grade detail.
      boundary: sql<string | null>`ST_AsGeoJSON(ST_SimplifyPreserveTopology(${neighborhoods.boundary}, 0.00005), 6)`,
    })
    .from(neighborhoods)
    .orderBy(asc(neighborhoods.sortOrder), asc(neighborhoods.name));
  const shopRows = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      categoryId: shops.categoryId,
      categoryLabel: categories.label,
      color: categories.color,
      glyphs: categories.glyphs,
      claimed: sql<boolean>`${shops.pageStatus} = 'claimed'`,
      kind: shops.kind,
      number: shops.streetNumber,
      street: shops.street,
      place: shops.place,
      lat: shops.lat,
      lon: shops.lon,
      neighborhoodId: shops.neighborhoodId,
      storedStatus: shops.status,
      statusUntil: shops.statusUntil,
      tagline: sql<
        string | null
      >`(SELECT c.tagline FROM shop_content c WHERE c.shop_id = ${shops.id} AND c.published_at IS NOT NULL AND (c.review IS NULL OR c.review = 'approved'))`,
      photoKey: sql<
        string | null
      >`(SELECT p.storage_key FROM photos p WHERE p.shop_id = ${shops.id} AND p.kind = 'storefront' AND p.status = 'live' ORDER BY p.created_at DESC LIMIT 1)`,
    })
    .from(shops)
    .innerJoin(categories, eq(categories.id, shops.categoryId))
    .where(and(eq(shops.reviewStatus, 'listed'), ne(shops.pageStatus, 'hidden')))
    .orderBy(asc(shops.name));
  const named = await db.select().from(shoppingBlocks);
  const hidden = (await db.select().from(hiddenBlocks)).map((h) => h.slug);

  const hoodSlugById = new Map(hoodRows.map((h) => [h.id, h.slug]));
  const districtSlugById = new Map(districtRows.map((d) => [d.id, d.slug]));
  const today = todayIn(settings.timeZone);
  const shopViews: ShopView[] = shopRows
    .map(({ neighborhoodId, storedStatus, statusUntil, ...s }) => ({
      ...s,
      status: effectiveStatus(storedStatus, statusUntil, today),
      hoodSlug: neighborhoodId ? (hoodSlugById.get(neighborhoodId) ?? null) : null,
    }))
    .filter((s) => !leavesListings(s.status));
  const hoodViews: HoodView[] = hoodRows.map((h) => ({
    id: h.id,
    slug: h.slug,
    name: h.name,
    districtSlug: h.districtId ? (districtSlugById.get(h.districtId) ?? '') : '',
    aliases: h.aliases,
    intro: h.intro,
    boundary: h.boundary ? (JSON.parse(h.boundary) as Boundary) : null,
    shops: shopViews.filter((s) => s.hoodSlug === h.slug),
  }));
  const districtViews: DistrictView[] = districtRows.map((d) => {
    const hs = hoodViews.filter((h) => h.districtSlug === d.slug);
    return {
      slug: d.slug,
      name: d.name,
      named: d.named,
      officialName: d.officialName,
      intro: d.intro,
      coverageNote: d.coverageNote,
      hoods: hs,
      shops: hs.flatMap((h) => h.shops),
    };
  });

  const namedBlocks: BlockView[] = named.map((b) => {
    const on = shopViews
      .filter((s) => s.street === b.street && s.number != null && s.number >= b.fromNumber && s.number <= b.toNumber)
      .sort((x, y) => x.number! - y.number!);
    return {
      slug: b.slug,
      name: b.name,
      short: b.shortName,
      street: b.street,
      from: b.fromNumber,
      to: b.toNumber,
      blurb: b.blurb,
      named: true,
      shops: on,
      hoodSlugs: [...new Set(on.map((s) => s.hoodSlug).filter((x): x is string => !!x))],
    };
  });
  const byId = new Map(shopViews.map((s) => [s.id, s]));
  const found = findShoppingBlocks(
    shopViews.map((s) => ({
      id: s.id,
      street: s.street,
      number: s.number,
      neighborhood: s.hoodSlug,
      categoryLabel: s.categoryLabel,
    })),
    named.map((b) => ({ street: b.street, from: b.fromNumber, to: b.toNumber })),
    hidden,
  ).map((b) => {
    const on = b.shopIds.map((id) => byId.get(id)!).sort((x, y) => x.number! - y.number!);
    return {
      slug: b.slug,
      name: b.name,
      short: b.short,
      street: b.street,
      from: b.from,
      to: b.to,
      blurb: b.blurb,
      named: false,
      shops: on,
      hoodSlugs: b.neighborhoods,
    };
  });
  const blocks = [...namedBlocks.filter((b) => b.shops.length > 0), ...found];

  const root = browseRoot({
    city: settings.communitySlug,
    districts: districtViews.map((d) => ({
      slug: d.slug,
      named: d.named,
      hoods: d.hoods.filter((h) => h.shops.length).map((h) => h.slug),
    })),
    streets: blocks.map((b) => b.slug),
  });
  return {
    communityName: settings.communityName,
    root,
    districts: districtViews,
    hoods: hoodViews,
    blocks,
    shops: shopViews,
    shows: (level) => levelShown(root, level),
  };
}

/** Clears the cache, for tests and after admin changes (B-27 replaces this with targeted clearing). */
export function clearPlacesCache(): void {
  cached = null;
}
