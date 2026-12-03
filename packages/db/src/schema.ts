// The database for one Browse Local instance (decisions 0029, 0034 and 0036): places, shops and the content admins and
// owners edit. Accounts and roles (B-08), the admin log (B-09) and activity (B-10) are added in their own items.
import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// Neighborhood boundaries: written as GeoJSON (a Polygon or MultiPolygon), stored as a WGS 84 MultiPolygon. Read them
// back with ST_AsGeoJSON in queries; the raw column value is PostGIS's binary form.
const multiPolygon = customType<{ data: string; driverData: string }>({
  dataType: () => 'geometry(MultiPolygon, 4326)',
  toDriver: (geojson: string): SQL => sql`ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326))`,
});

// Shop locations: plain latitude and longitude columns, with a WGS 84 point computed from them by the database, so
// points and boundaries always share a coordinate system (point-in-polygon placement, decision 0022).
const point = customType<{ data: string; driverData: string }>({ dataType: () => 'geometry(Point, 4326)' });

// ---- Instance settings ----------------------------------------------------------------------------------------------

export interface OtherCommunity {
  name: string;
  url: string;
}
export interface GeocoderSetting {
  kind: 'nominatim' | 'custom';
  url: string;
}

// One row: the community this instance serves (decision 0029). The state is address context only.
export const instanceSettings = pgTable(
  'instance_settings',
  {
    id: integer('id').primaryKey().default(1),
    siteName: text('site_name').notNull().default('Browse Local'),
    communityName: text('community_name').notNull(),
    communitySlug: text('community_slug').notNull(),
    region: text('region').notNull(), // state or province, for addresses and geocoding
    regionCode: text('region_code'),
    country: text('country').notNull().default('us'),
    timeZone: text('time_zone').notNull(),
    registryName: text('registry_name'), // business registry used to confirm independence
    registryUrl: text('registry_url'),
    boundarySource: text('boundary_source'),
    geocoder: jsonb('geocoder').$type<GeocoderSetting>(),
    otherCommunities: jsonb('other_communities').$type<OtherCommunity[]>().notNull().default([]),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [check('instance_settings_single_row', sql`${t.id} = 1`)],
);

// ---- Places (decisions 0018, 0019, 0030) ----------------------------------------------------------------------------

// Names that pages use can't be district slugs (decision 0035).
export const RESERVED_SLUGS = [
  'shop',
  'streets',
  'search',
  'admin',
  'add',
  'suggest',
  'signin',
  'activity',
  'terms',
  'credits',
  'health',
] as const;

// Districts are optional. A community without them has one unnamed district holding every neighborhood.
export const districts = pgTable(
  'districts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    officialName: text('official_name'), // e.g. the coalition's own name
    named: boolean('named').notNull().default(true),
    intro: text('intro'),
    coverageNote: text('coverage_note'), // e.g. "three of the coalition's neighborhoods"
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  () => [
    check('districts_slug_not_reserved', sql.raw(`slug NOT IN (${RESERVED_SLUGS.map((x) => `'${x}'`).join(', ')})`)),
  ],
);

export const neighborhoods = pgTable(
  'neighborhoods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    aliases: text('aliases').array().notNull().default([]), // old names, so shops and links follow a rename
    boundary: multiPolygon('boundary'), // optional (decision 0018)
    intro: text('intro'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index('neighborhoods_district_idx').on(t.districtId),
    index('neighborhoods_boundary_idx').using('gist', t.boundary),
  ],
);

// ---- Categories (decision 0027) ---------------------------------------------------------------------------------------

// Stable ids; renames keep old ids and labels as aliases.
export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  carries: text('carries').notNull(), // "Likely carries …" wording
  examples: text('examples').array().notNull().default([]),
  aliases: text('aliases').array().notNull().default([]),
  color: text('color').notNull(),
  glyphs: text('glyphs').array().notNull().default([]),
  addedByAdmins: boolean('added_by_admins').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: created(),
  updatedAt: updated(),
});

// ---- Shops ----------------------------------------------------------------------------------------------------------

export const presence = pgEnum('presence', ['storefront', 'market', 'studio', 'online']);
// Where a shop came from (decision 0013) and whether it's listed yet (decision 0020).
export const shopSource = pgEnum('shop_source', ['seed', 'import', 'owner', 'suggestion', 'admin']);
export const reviewStatus = pgEnum('review_status', ['unconfirmed', 'listed', 'dismissed']);
// Page state: a stub until claimed (decision 0002); hidden by an admin; or set by the owner (decision 0012).
export const pageStatus = pgEnum('page_status', ['stub', 'claimed', 'hidden']);
export const fitTier = pgEnum('fit_tier', ['core', 'review', 'out']);

export type FactSource = 'osm' | 'website' | 'search' | 'owner' | 'admin' | 'seed';

export const shops = pgTable(
  'shops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    source: shopSource('source').notNull(),
    reviewStatus: reviewStatus('review_status').notNull().default('unconfirmed'),
    pageStatus: pageStatus('page_status').notNull().default('stub'),
    presence: presence('presence').notNull().default('storefront'),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    kind: text('kind'), // plain words: "hardware store"
    neighborhoodId: uuid('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
    // Storefront address; studios and home-based sellers use `place` and never a street address.
    streetNumber: integer('street_number'),
    street: text('street'),
    place: text('place'),
    city: text('city'),
    postcode: text('postcode'),
    lat: doublePrecision('lat'),
    lon: doublePrecision('lon'),
    location: point('location').generatedAlwaysAs(
      sql`CASE WHEN lon IS NOT NULL AND lat IS NOT NULL THEN ST_SetSRID(ST_MakePoint(lon, lat), 4326) END`,
    ),
    phone: text('phone'),
    website: text('website'),
    social: text('social').array().notNull().default([]),
    hours: text('hours'), // OpenStreetMap opening_hours syntax, e.g. "Mo-Fr 09:00-17:30; Sa 10:00-16:00"
    wheelchair: text('wheelchair'),
    independent: boolean('independent'),
    fit: fitTier('fit'),
    fitReason: text('fit_reason'),
    osmUrl: text('osm_url'),
    // Where each fact came from, e.g. { "address": "osm", "phone": "website" }, plus seed sources and confidence.
    factSources: jsonb('fact_sources').$type<Partial<Record<string, FactSource>>>().notNull().default({}),
    seedSources: text('seed_sources').array().notNull().default([]),
    seedConfidence: text('seed_confidence'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index('shops_neighborhood_idx').on(t.neighborhoodId),
    index('shops_category_idx').on(t.categoryId),
    index('shops_street_idx').on(t.street, t.streetNumber),
    index('shops_location_idx').using('gist', t.location),
    index('shops_listed_idx').on(t.reviewStatus, t.pageStatus),
  ],
);

// What an owner writes about their shop. Kept apart from the facts so their licenses never mix (decisions 0006, 0036).
export interface VisitDetails {
  parking?: string;
  transit?: string;
  access?: string;
  calls?: string;
}
export const shopContent = pgTable('shop_content', {
  shopId: uuid('shop_id')
    .primaryKey()
    .references(() => shops.id, { onDelete: 'cascade' }),
  tagline: text('tagline'),
  story: text('story').array().notNull().default([]),
  ownerLine: text('owner_line'),
  knownFor: text('known_for').array().notNull().default([]),
  unexpected: text('unexpected').array().notNull().default([]),
  moreItems: text('more_items').array().notNull().default([]),
  visit: jsonb('visit').$type<VisitDetails>().notNull().default({}),
  theme: jsonb('theme').$type<Record<string, string>>().notNull().default({}),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: created(),
  updatedAt: updated(),
});

export const photoKind = pgEnum('photo_kind', ['storefront', 'interior', 'owner', 'item', 'logo']);
export const photoStatus = pgEnum('photo_status', ['live', 'hidden']);
export interface PhotoCredit {
  author: string;
  license: string;
  sourceUrl: string;
}
export const photos = pgTable(
  'photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    kind: photoKind('kind').notNull(),
    storageKey: text('storage_key').notNull(), // object key in the instance's bucket (decision 0033)
    width: integer('width'),
    height: integer('height'),
    caption: text('caption'),
    credit: jsonb('credit').$type<PhotoCredit>(), // openly licensed photos; owner photos have none
    status: photoStatus('status').notNull().default('live'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: created(),
  },
  (t) => [index('photos_shop_idx').on(t.shopId, t.kind)],
);

export const itemTag = pgEnum('item_tag', ['New', 'Staff pick', 'Local maker', 'Seasonal', 'Just back in']);
export const featuredItems = pgTable(
  'featured_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    caption: text('caption'),
    tag: itemTag('tag'), // "New" drops off after 21 days
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('featured_items_shop_idx').on(t.shopId)],
);

// ---- Shopping blocks (decision 0028) ----------------------------------------------------------------------------------

// Blocks are found in the shop data. Rows here are the admins' edits: a named block (which replaces any found block it
// overlaps, or adds one the data misses), or a found block they hid.
export const shoppingBlocks = pgTable(
  'shopping_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    street: text('street').notNull(),
    fromNumber: integer('from_number').notNull(),
    toNumber: integer('to_number').notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    businessArea: text('business_area'),
    blurb: text('blurb').notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [check('shopping_blocks_range', sql`${t.toNumber} > ${t.fromNumber}`)],
);

export const hiddenBlocks = pgTable('hidden_blocks', {
  slug: text('slug').primaryKey(), // slug of a block found in the shop data
  hiddenAt: timestamp('hidden_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---- Collections ----------------------------------------------------------------------------------------------------

// Curated themes. With no neighborhood, a collection can appear anywhere in the city.
export const collections = pgTable('collections', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  note: text('note'),
  neighborhoodId: uuid('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'cascade' }),
  live: boolean('live').notNull().default(true),
  createdAt: created(),
  updatedAt: updated(),
});

export const collectionCategories = pgTable(
  'collection_categories',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.categoryId] })],
);
