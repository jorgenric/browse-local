// The database for one Browse Local instance (decisions 0029, 0034 and 0036): places, shops and the content admins and
// owners edit (B-07), accounts and roles (B-08), the admin log (B-09) and activity (B-10).
import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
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
/** Region settings (decision 0004): changed only through governance. */
export interface RegionSettings {
  /** Whether unclaimed shops can appear in Collections (C-18); off by default: Collections show owners' pages. */
  collectionsIncludeUnclaimed?: boolean;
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
    locale: text('locale').notNull().default('en'), // the site's language (B-49); a file in packages/messages/src/locales
    timeZone: text('time_zone').notNull(),
    registryName: text('registry_name'), // business registry used to confirm independence
    registryUrl: text('registry_url'),
    boundarySource: text('boundary_source'),
    geocoder: jsonb('geocoder').$type<GeocoderSetting>(),
    otherCommunities: jsonb('other_communities').$type<OtherCommunity[]>().notNull().default([]),
    intro: text('intro'), // the city page's intro, edited by admins (B-35)
    // Settings changed through governance (B-36): 7 days' notice to all admins, or at once by a super admin.
    regionSettings: jsonb('region_settings').$type<RegionSettings>().notNull().default({}),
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
// Owner-set status (decision 0012): applies at once; "open" undoes any of the others.
export const shopStatus = pgEnum('shop_status', ['open', 'temporarily-closed', 'closing', 'moved']);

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
    // When this shop's corrections were last sent back to OpenStreetMap (B-48).
    osmExportedAt: timestamp('osm_exported_at', { withTimezone: true }),
    osmExported: jsonb('osm_exported').$type<Record<string, unknown>>(), // what was sent, so only new changes show
    // Where each fact came from, e.g. { "address": "osm", "phone": "website" }, plus seed sources and confidence.
    factSources: jsonb('fact_sources').$type<Partial<Record<string, FactSource>>>().notNull().default({}),
    seedSources: text('seed_sources').array().notNull().default([]),
    seedConfidence: text('seed_confidence'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    status: shopStatus('status').notNull().default('open'),
    // Closed for a while: the reopening date (none: until further notice). Closing: the last day open.
    statusUntil: date('status_until'),
    statusNote: text('status_note'),
    // Closing: where to find them next. Moved: the new address.
    statusNext: text('status_next'),
    // A permanent closure waits for a code sent through a second channel (decision 0012).
    closingCodeHash: text('closing_code_hash'),
    closingCodeExpiresAt: timestamp('closing_code_expires_at', { withTimezone: true }),
    // The weekly website check (B-40): when, what it found ('ok', 'dead', 'spam'), and failures in a row. A site taken
    // over by spam isn't linked from the page.
    websiteCheckedAt: timestamp('website_checked_at', { withTimezone: true }),
    websiteStatus: text('website_status'),
    websiteFailures: integer('website_failures').notNull().default(0),
    // When an owner last confirmed the page's details are current (decision 0005): reminders every 6 months, and
    // "may be out of date" after 12.
    detailsConfirmedAt: timestamp('details_confirmed_at', { withTimezone: true }),
    // When an admin confirmed a claimed shop is independent (decision 0024: claims go live first, then this check).
    independenceConfirmedAt: timestamp('independence_confirmed_at', { withTimezone: true }),
    // An emergency freeze (T-21): the page stays as it is and owners can't edit until it's lifted.
    editingFrozenAt: timestamp('editing_frozen_at', { withTimezone: true }),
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
export const contentReview = pgEnum('content_review', ['pending', 'approved', 'returned']);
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
  freeform: text('freeform'), // the owner's own section, rendered safely (B-30)
  // The storefront builder autosaves here; publishing copies it to the columns above (B-30).
  draft: jsonb('draft').$type<Record<string, unknown>>(),
  draftSavedAt: timestamp('draft_saved_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  // A shop its owner added: the first details they publish wait for a local admin (decision 0023). Null for claimed
  // shops, whose owners publish straight to the page. "Returned" carries the admin's reason for the owner.
  review: contentReview('review'),
  reviewNote: text('review_note'),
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

// ---- Accounts and roles (B-08; decisions 0024, 0026, 0036) ----------------------------------------------------------

// Sign-in is by emailed one-time link; there are no passwords. Shoppers never need an account.
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(), // stored lowercased
  name: text('name'),
  // Super admins' authenticator-app secret (decision 0026), encrypted at rest by the web app (lib/secrets.ts).
  totpSecret: text('totp_secret'),
  lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
  createdAt: created(),
});

// Super admins' recovery codes (T-25): one-time codes for when the authenticator app is lost. Only hashes are kept.
export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.codeHash] })],
);

// Sessions and sign-in links store only a hash of their token, so a database leak can't be used to sign in.
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    secondFactorAt: timestamp('second_factor_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: created(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const signInLinks = pgTable('sign_in_links', {
  tokenHash: text('token_hash').primaryKey(),
  email: text('email').notNull(),
  next: text('next').notNull().default('/'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: created(),
});

export const memberRole = pgEnum('member_role', ['owner', 'editor']);
export const claimMethod = pgEnum('claim_method', [
  'phone',
  'text',
  'domain-email',
  'vouch',
  'steward',
  'postcard',
  'registry',
]);
// Decision 0037: up to three equal owners. A newcomer on a claimed page is "pending" for 14 days; removing another owner
// is "removal-pending" for 14 days; an objection to either makes it "disputed" for admins. ("transfer-pending" is from
// the earlier single-owner design and is no longer set.)
export const memberStatus = pgEnum('member_status', [
  'active',
  'transfer-pending',
  'disputed',
  'revoked',
  'pending',
  'removal-pending',
]);

// Who can edit a shop's page: one primary owner and up to five editors (decision 0024).
export const shopMembers = pgTable(
  'shop_members',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRole('role').notNull(),
    status: memberStatus('status').notNull().default('active'),
    claimMethod: claimMethod('claim_method'),
    verifiedBy: text('verified_by'), // what or who verified: "phone code", a steward's name
    // When a pending owner joins, or a removal takes effect, unless someone objects first (decision 0037).
    pendingUntil: timestamp('pending_until', { withTimezone: true }),
    removalBy: uuid('removal_by').references(() => users.id, { onDelete: 'set null' }),
    // For a disputed membership: what was objected to, a newcomer joining or an owner's removal, and the objection.
    disputeKind: text('dispute_kind'), // 'join' | 'removal'
    disputeNote: text('dispute_note'),
    disputedAt: timestamp('disputed_at', { withTimezone: true }), // admins have 14 days, then the home organization
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.shopId, t.userId] }),
    index('shop_members_pending_idx').on(t.status, t.pendingUntil),
  ],
);

export const claimStatus = pgEnum('claim_status', ['awaiting', 'verified', 'failed', 'waiting-transfer', 'disputed']);
// A new claim on an unclaimed page; a change of hands (14-day wait); or a dispute (two admins decide), per claim-flow.md.
export const claimIntent = pgEnum('claim_intent', ['new', 'transfer', 'dispute']);
export const claims = pgTable(
  'claims',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    method: claimMethod('method').notNull(),
    intent: claimIntent('intent').notNull().default('new'),
    status: claimStatus('status').notNull().default('awaiting'),
    // Where the code went, as it was on record when the claim started: "(503) •••-••42" or "hello@shop.example".
    target: text('target'),
    codeHash: text('code_hash'),
    attempts: integer('attempts').notNull().default(0), // five allowed
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    transferEndsAt: timestamp('transfer_ends_at', { withTimezone: true }), // 14-day wait for the previous owner
    createdAt: created(),
  },
  (t) => [index('claims_shop_idx').on(t.shopId), check('claims_attempts', sql`${t.attempts} BETWEEN 0 AND 5`)],
);

export const adminRole = pgEnum('admin_role', ['Super admin', 'Region admin', 'Moderator', 'Steward']);
// A home area is the whole community (no district or neighborhood), a district or a neighborhood (decision 0011).
export const adminRoles = pgTable(
  'admin_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: adminRole('role').notNull(),
    homeDistrictId: uuid('home_district_id').references(() => districts.id, { onDelete: 'set null' }),
    homeNeighborhoodId: uuid('home_neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }), // roles last a year (architecture sketch)
  },
  (t) => [
    index('admin_roles_user_idx').on(t.userId),
    check('admin_roles_one_home', sql`home_district_id IS NULL OR home_neighborhood_id IS NULL`),
  ],
);

// Declared ties to shops or organizations, visible to all admins; they drive heads-ups and flags (decisions 0007, 0014).
export const affiliations = pgTable(
  'affiliations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
    orgName: text('org_name'),
    relationship: text('relationship').notNull(),
    declaredAt: timestamp('declared_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('affiliations_shop_or_org', sql`(${t.shopId} IS NULL) <> (${t.orgName} IS NULL)`)],
);

export const governanceStatus = pgEnum('governance_status', ['waiting', 'objected', 'applied', 'withdrawn']);
// Roster and region-setting changes wait 7 days, with every admin told; an objection sends them to the home organization.
export const governanceProposals = pgTable('governance_proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').notNull(), // add-admin, change-admin, remove-admin, region-setting, terms-update
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  reason: text('reason').notNull().default(''),
  summary: text('summary').notNull().default(''),
  proposedBy: uuid('proposed_by').references(() => users.id, { onDelete: 'set null' }),
  effectiveAt: timestamp('effective_at', { withTimezone: true }).notNull(),
  status: governanceStatus('status').notNull().default('waiting'),
  objections: jsonb('objections').$type<{ by: string; note: string; at: string }[]>().notNull().default([]),
  createdAt: created(),
});

// What an immediate action changed (decision 0026): emergency actions and super admins' actions can be reversed in one
// step, so the state before is kept here, and an owner's appeal of one waits here for someone else to decide.
export interface UndoSnapshot {
  shop: Record<string, unknown>;
  photos: Array<{ id: string; status: string }>;
  members: Array<{ userId: string; role: string; status: string }>;
}
export const actionUndos = pgTable(
  'action_undos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    logSeq: integer('log_seq').notNull(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    byUserId: uuid('by_user_id').references(() => users.id, { onDelete: 'set null' }),
    bySuperAdmin: boolean('by_super_admin').notNull().default(false),
    category: text('category'), // emergency reason category
    snapshot: jsonb('snapshot').$type<UndoSnapshot>().notNull(),
    reversedAt: timestamp('reversed_at', { withTimezone: true }),
    reversedBy: uuid('reversed_by').references(() => users.id, { onDelete: 'set null' }),
    appealNote: text('appeal_note'),
    appealedAt: timestamp('appealed_at', { withTimezone: true }),
    appealDecidedAt: timestamp('appeal_decided_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index('action_undos_shop_idx').on(t.shopId)],
);

// Content edits (B-35): a steward's edit waits here for a different admin who isn't a steward (packages/rules
// canApprove). `edit` is a ContentEdit from packages/db content.ts; the summary is how the queue shows it.
export const proposalStatus = pgEnum('proposal_status', ['pending', 'approved', 'rejected']);
export const contentProposals = pgTable(
  'content_proposals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    edit: jsonb('edit').$type<Record<string, unknown>>().notNull(),
    summary: text('summary').notNull(),
    reason: text('reason').notNull(),
    proposedBy: uuid('proposed_by').references(() => users.id, { onDelete: 'set null' }),
    status: proposalStatus('status').notNull().default('pending'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index('content_proposals_status_idx').on(t.status, t.createdAt)],
);

export const scheduledStatus = pgEnum('scheduled_status', ['waiting', 'countered', 'applied', 'withdrawn']);
// Drastic actions waiting 7 days for the owner or a shopper to counter (decision 0011). The worker applies them.
export const scheduledActions = pgTable(
  'scheduled_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    action: text('action').notNull(), // an ActionId from the rules package
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    byUserId: uuid('by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    params: jsonb('params').$type<Record<string, string>>().notNull().default({}), // e.g. which photo
    flags: text('flags').array().notNull().default([]),
    effectiveAt: timestamp('effective_at', { withTimezone: true }).notNull(),
    status: scheduledStatus('status').notNull().default('waiting'),
    counterNote: text('counter_note'),
    createdAt: created(),
  },
  (t) => [index('scheduled_actions_due_idx').on(t.status, t.effectiveAt)],
);

// ---- The admin log (B-09; architecture sketch, decision 0036) -------------------------------------------------------

// Append-only and tamper-evident: a trigger rejects updates and deletes, and each entry stores the previous entry's
// hash, so a missing or altered row breaks the chain. The app computes hashes with logEntryHash from the rules package.
export const adminLog = pgTable(
  'admin_log',
  {
    seq: integer('seq').primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
    actorId: uuid('actor_id'), // no foreign key: the log outlives deleted accounts
    actorName: text('actor_name').notNull(),
    role: text('role').notNull(),
    region: text('region').notNull().default(''),
    action: text('action').notNull(),
    target: text('target').notNull(),
    targetName: text('target_name').notNull(),
    before: text('before').notNull().default(''),
    after: text('after').notNull(),
    reason: text('reason').notNull(),
    kind: text('kind').notNull().default('action'), // action, blocked, routed, scheduled, notice
    flags: text('flags').array().notNull().default([]),
    prevHash: text('prev_hash').notNull(),
    hash: text('hash').notNull().unique(),
  },
  (t) => [index('admin_log_target_idx').on(t.target), index('admin_log_actor_idx').on(t.actorId)],
);

// ---- Activity (B-10) ------------------------------------------------------------------------------------------------

export const updateTag = pgEnum('update_tag', ['New stock', 'Event', 'Hours', 'Sale', 'Seasonal']);
// Short notes from owners, shown at the top of their page; recent ones count toward Featured places (decision 0028).
export const ownerUpdates = pgTable(
  'owner_updates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    tag: updateTag('tag'),
    hidden: boolean('hidden').notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    index('owner_updates_shop_idx').on(t.shopId, t.createdAt),
    check('owner_updates_length', sql`char_length(${t.text}) <= 200`),
  ],
);

// Likes are never confirmed and their counts are never shown (decision 0028). One per device per shop; the device is
// a salted hash, never an identity.
export const likes = pgTable(
  'likes',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    deviceHash: text('device_hash').notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.deviceHash] })],
);

export const reportStatus = pgEnum('report_status', ['open', 'routed', 'done', 'dismissed']);
// Private reports from shoppers ("Something wrong on this page?"). Never public; reporters are salted hashes.
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // closed, moved, wrong-info, not-independent, photo, other
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'cascade' }), // for "report this photo"
    note: text('note'),
    reporterHash: text('reporter_hash'),
    status: reportStatus('status').notNull().default('open'),
    routedTo: uuid('routed_to').references(() => users.id, { onDelete: 'set null' }),
    // Reports go to the owner first (decision 0005); this is when one reached the admin queue: at once for unclaimed
    // pages, eligibility reports and three alike within 30 days, after 10 days otherwise, or when the owner passes it on.
    escalatedAt: timestamp('escalated_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt)],
);

// "Know a shop we're missing?" (decision 0013): a shopper's suggestion waits here until a steward or admin confirms it
// with a second source or a visit; confirming creates an unclaimed shop. The suggester is stored only as a salted hash.
export const suggestionStatus = pgEnum('suggestion_status', ['open', 'listed', 'dismissed']);
export const suggestions = pgTable(
  'suggestions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    where: text('where').notNull(), // an address, cross streets or "the Saturday market"
    neighborhoodId: uuid('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
    lat: doublePrecision('lat'),
    lon: doublePrecision('lon'),
    sells: text('sells'),
    howKnown: text('how_known'),
    website: text('website'),
    reporterHash: text('reporter_hash'),
    status: suggestionStatus('status').notNull().default('open'),
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'set null' }), // once listed
    createdAt: created(),
  },
  (t) => [index('suggestions_status_idx').on(t.status, t.createdAt)],
);

// Nudges already sent (decision 0005), so each goes out once: a confirmation reminder, a holiday-hours prompt for a
// given holiday, a "3 days left" for a pending owner or removal. `key` says which one.
export const nudges = pgTable(
  'nudges',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    key: text('key').notNull(), // e.g. "confirm-2026-12", "holiday-us-thanksgiving-2026", "pending-<user>-<date>"
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.key] })],
);

// Region digest sign-ups (no account needed), double opt-in. Scope: the whole city, a district or a neighborhood.
export const digestSignups = pgTable(
  'digest_signups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'cascade' }),
    neighborhoodId: uuid('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'cascade' }),
    confirmTokenHash: text('confirm_token_hash'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    // A random token in every digest's unsubscribe link; it can only unsubscribe, so it's kept as it is.
    unsubscribeToken: text('unsubscribe_token')
      .notNull()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex('digest_signups_scope').on(t.email, t.districtId, t.neighborhoodId)],
);

// ---- Rate limits (B-28; decision 0036) ------------------------------------------------------------------------------

// Counters per key and fixed time window, for sign-in links, likes, reports and suggestions. Keys are salted hashes
// ("signin:email:<hash>"), never raw emails or addresses. Old windows are cleared by the worker (B-38).
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// Editor invites (claim-flow.md): the primary owner invites by email; the link lasts 7 days and needs a sign-in with
// that email. Stored as a token hash.
export const shopInvites = pgTable(
  'shop_invites',
  {
    tokenHash: text('token_hash').primaryKey(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index('shop_invites_shop_idx').on(t.shopId)],
);

// Instance settings entered by super admins on /admin/settings/ (config.ts): the outside services an instance uses,
// in place of server environment variables. Never changed, only added to: the newest row per key is the value, and
// every earlier one stays so any super admin can restore it. Values are encrypted (secrets.ts); an empty value means
// "not set here", so the server's environment variable is used.
export const configValues = pgTable(
  'config_values',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    key: text('key').notNull(),
    valueEnc: text('value_enc'),
    setById: uuid('set_by_id').references(() => users.id, { onDelete: 'set null' }),
    setByName: text('set_by_name').notNull(),
    reason: text('reason').notNull().default(''),
    restoredFrom: uuid('restored_from'),
    setAt: timestamp('set_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('config_values_key_idx').on(t.key, t.setAt)],
);
