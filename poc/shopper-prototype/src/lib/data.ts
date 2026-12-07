// Turns the seed data into the shapes the prototype needs: shops, a region tree
// (city › districts › neighborhoods, plus shopping blocks) within this instance's state, and lookups between them.
// The seed data is copied from poc/parkrose-seed-data (see README) so this PoC stays self-contained.
import seed from '../data/shops.json';
import hoodsGeo from '../data/neighborhoods.geojson?raw';
import photoData from '../data/photos.json';
import sceneData from '../data/street-scenes.json';
import frontageData from '../data/frontage.json';
import corridorData from '../data/corridors.json';
import fixData from '../data/shop-fixes.json';
import introData from '../data/intros.json';
import regionData from '../data/neighborhoods.json';
import addedData from '../data/added-shops.json';
import instanceData from '../data/instance.json';
import websiteAudit from '../data/website-audit.json';
import { KIND } from './search';
import { browseRoot, levelShown, type Root } from './nav';

// Point on each shop's own street in front of it (scripts/fetch-frontage.mjs), used to aim Street View.
export const FRONTAGE = ((frontageData as any).frontage ?? {}) as Record<string, { point: [number, number]; metres: number; street: string }>;
import { SAMPLE_CONTENT, type SampleContent } from './sample-content';
import { CHIPS, CHIP_KEYS, resolveCategory, type ChipKey } from './chips';

// An openly licensed photo (Wikimedia Commons), stored in public/photos/ with its attribution.
export interface Photo {
  file: string;
  title: string;
  width: number;
  height: number;
  author: string;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string;
  date: string | null;
}

const PHOTOS = ((photoData as any).photos ?? {}) as Record<string, Photo[]>;
export const STREET_SCENES = ((sceneData as any).scenes ?? {}) as Record<string, Photo[]>;
export const photoSrc = (p: Photo) => `/photos/${p.file}`;

// Google Street View Static API (optional; key in .env). Looked up and loaded in the browser at
// view time and never saved, per Google's terms. See ShopVisual.astro.
export const STREETVIEW_KEY: string | undefined = import.meta.env.PUBLIC_STREETVIEW_KEY || undefined;
export const photoCredit = (p: Photo) => `${p.author}, ${p.license}, via Wikimedia Commons`;

export interface Shop {
  id: string;
  photos: Photo[];
  name: string;
  slug: string;
  fit: 'core' | 'review';
  fitReason: string | null;      // why the seed rules flagged it for review
  websiteWarning: string | null; // e.g. the website no longer answers
  category: string;
  chip: ChipKey;
  neighborhood: string;
  hoodSlug: string;
  sharedArea: string | null;
  address: string | null;
  number: number | null;
  street: string | null;
  lat: number;
  lon: number;
  openingHours: string | null;
  hoursText: string | null;
  phone: string | null;
  website: string | null;
  claimed: boolean;
  sample?: SampleContent;
  osmUrl: string;
  osmValue: string;          // e.g. "hardware" from shop=hardware
  wheelchair: string | null; // OSM wheelchair=yes|limited|no, if mapped
  social: string[];          // links to the shop's own social accounts, found on its website
  carries: string[];         // product-category labels from the shop's website menus (rough)
  updated: string | null;    // last known check of the shop's details (ISO date), for "recently updated"
  ownerDetails?: { tagline: string; knownFor: string; story: string; access: string; gettingThere: string }; // from Add your shop, once an admin confirmed them (decision 0023)
}

// Shopping blocks: stretches of street with shops close together, found in the data or named by an admin
// (src/data/corridors.json). Neighborhood street views don't depend on these.
export interface Corridor {
  slug: string;
  name: string;
  short: string;
  street: string;
  hoodSlug: string;          // neighborhood with most of its shops (worked out from the shops)
  alsoIn: string[];          // other neighborhoods its shops are in
  district?: string;         // community area it belongs to, if any
  auto?: boolean;            // found in the shop data rather than set by admins (decision 0028)
  blurb: string;
  shops: Shop[];             // in walking order
}

// A neighborhood street view groups shops by street, then house number. Area street views add
// "section" (the neighborhood), so the picker can choose a neighborhood, then a street.
export interface WalkGroup { street: string | null; short: string; shops: Shop[]; section?: string }

export interface Hood {
  slug: string;
  name: string;
  areaSlug: string;          // the area (district coalition) it belongs to
  intro: string;             // admin-written intro (src/data/intros.json), or ''
  shops: Shop[];
  corridors: Corridor[];     // shopping blocks that include this neighborhood
  walk: WalkGroup[];         // the neighborhood street view, grouped by street
  hasPage: boolean;          // decision 0030: own page with at least one shop
  geometry: { type: string; coordinates: any } | null; // optional boundary (decision 0018)
}

// Areas: the level between city and neighborhood (decision 0009), shown to shoppers as "sections". Portland's seven district coalitions
// each contain whole neighborhoods; the boundary data records each neighborhood's coalition. Shoppers
// see plain names; the official coalition name is shown as the source.
export interface Area {
  slug: string;
  name: string;
  official: string;          // the coalition's own name
  intro: string;
  hoods: Hood[];             // busiest first
  shops: Shop[];
  corridors: Corridor[];
  walk: WalkGroup[];         // neighborhood by neighborhood, then street by street
  named: boolean;            // false for the unnamed group a community without districts has
}
// The community's neighborhoods and sections (decision 0018): src/data/neighborhoods.json, maintained by
// admins as a newline-separated list. Each neighborhood can carry aliases (old names), so shops stay attached
// when it's renamed. Boundaries are optional (src/data/neighborhoods.geojson, matched by name).
type RegionHood = string | { name: string; aliases?: string[] };
const REGION = ((regionData as any).sections ?? []) as { name: string; official?: string; neighborhoods: RegionHood[] }[];
// The community's place name, used when looking up shop addresses (src/lib/geocode.ts).
export const COMMUNITY = ((regionData as any).community ?? { name: 'Portland', region: 'Oregon', country: 'us' }) as { name: string; region: string; country: string };
// This instance (decision 0025): one state, never shown to shoppers as a choice.
// state: part of the community's address (geocoding, the business registry), never a level of the site.
export const INSTANCE = instanceData as { state: { name: string; code: string }; timeZone: string; registry: { name: string; url: string }; boundarySource: string; scope: string | null };
export const STATE = INSTANCE.state;
export const CITY = { name: COMMUNITY.name, slug: slugifyName(COMMUNITY.name) };
// Optional scope, to try smaller setups with the same data: "district:<slug>", "hood:<slug>" or "street:<slug>".
// BL_SCOPE in the environment overrides instance.json.
const SCOPE_RAW: string | null = (typeof process !== 'undefined' && process.env?.BL_SCOPE) || INSTANCE.scope || null;
export const SCOPE = SCOPE_RAW ? { kind: SCOPE_RAW.split(':')[0] as 'district' | 'hood' | 'street', slug: SCOPE_RAW.split(':')[1] ?? '' } : null;
const hoodName = (h: RegionHood) => (typeof h === 'string' ? h : h.name);
// Any name a shop's data might use (current or old) → the neighborhood's slug.
const HOOD_ALIAS = new Map<string, string>();
for (const sec of REGION) for (const h of sec.neighborhoods) {
  const slug = slugifyName(hoodName(h));
  HOOD_ALIAS.set(slug, slug);
  if (typeof h !== 'string') for (const a of h.aliases ?? []) HOOD_ALIAS.set(slugifyName(a), slug);
}
const HOOD_NAMES = new Map(REGION.flatMap((sec) => sec.neighborhoods.map((h) => [slugifyName(hoodName(h)), hoodName(h)] as [string, string])));
function slugifyName(x: string) { return x.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-'); }

// Sections the prototype covers only partly, for now (shown on the section page).
// Empty since the inner east was added (2026-11-28); kept for the next partial expansion.
export const PARTIAL_SECTIONS: Record<string, string> = {
  // Downtown isn't a coalition of its own: it's three of Neighbors West/Northwest's neighborhoods (seed ring 5).
  downtown: 'Downtown is the city center: three of the neighborhoods in Neighbors West/Northwest, the coalition that also covers Goose Hollow and the rest of Northwest.',
  // Northwest is that coalition outside downtown (seed ring 6).
  northwest: 'Northwest is the rest of Neighbors West/Northwest: its three central neighborhoods are in Downtown.',
};

// Decision 0030: every neighborhood with a shop gets its own page (was five, decision 0003).
export const MIN_SHOPS_FOR_PAGE = 1;
export const ATTRIBUTION: string = (seed as any).attribution;

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

// Prototype display filter. "Review" shops are shown, except categories a person would most
// likely leave out (convenience stores, tobacco, alcohol and similar), so the browsing feels right.
const HIDE_CATEGORIES = /shop=(convenience|tobacco|e-cigarette|alcohol|erotic|tyres|mall|optician|mobile_industrial_equipment)\b/;

// Addresses OSM files under a cross street, but which face the corridor.
const ADDRESS_FIXES: Record<string, { number: number; street: string }> = {
  'osm-way-368982319': { number: 8048, street: 'Southeast Stark Street' }, // Milwaukie Lumber's Stark St yard
  'osm-node-4048612606': { number: 5335, street: 'Northeast Sandy Boulevard' }, // Cosmic Monkey Comics: no address in OSM; from its website
};

// Admin fixes (src/data/shop-fixes.json), exported from the admin page's Shop fixes: category, address,
// map position, merges and removals.
export interface ShopFix { neighborhood?: string; category?: string; number?: number; street?: string; lat?: number; lon?: number; mergeInto?: string; hidden?: boolean; notFit?: boolean }
export const SHOP_FIXES = ((fixData as any).fixes ?? {}) as Record<string, ShopFix>;

// Website audit (src/data/website-audit.json): links unlikely to belong to the shop are dropped, or replaced
// where the shop's own page moved. Keyed by seed id, or "added:<slug>". A function declaration, so it's ready
// while the shop list is built during module setup.
function auditedWebsite(key: string, website: string | null | undefined): string | null {
  const a = ((websiteAudit as any).websites ?? {})[key] as { action: 'remove' | 'replace'; replaceWith?: string } | undefined;
  if (!a) return website || null;
  return a.action === 'replace' ? a.replaceWith ?? null : null;
}

const raw = (seed as any).shops as any[];
const usedSlugs = new Set<string>();

export const shops: Shop[] = raw
  .filter((s) => s.fit !== 'out' && s.name && !HIDE_CATEGORIES.test(s.category))
  .map((s) => {
    let slug = slugify(s.name);
    if (usedSlugs.has(slug)) slug = `${slug}-${slugify(s.neighborhood)}`;
    if (usedSlugs.has(slug)) slug = `${slug}-${s.id.split('-').pop()}`;
    usedSlugs.add(slug);
    const m = s.address?.match(/^(\d+)[A-Z]?\s+(.*)$/);
    const af = SHOP_FIXES[slug];
    const fix = af?.number != null && af.street ? { number: af.number, street: af.street } : ADDRESS_FIXES[s.id];
    const sample = SAMPLE_CONTENT[s.id];
    return {
      id: s.id,
      photos: PHOTOS[s.id] ?? [],
      name: s.name,
      slug,
      fit: s.fit,
      fitReason: s.fitReason ?? null,
      websiteWarning: s.websiteWarning ?? null,
      category: s.category,
      // Category ids are stable; old ids and labels resolve through aliases (decision 0027).
      chip: resolveCategory(af?.category) ?? resolveCategory(s.chip) ?? fallbackCategory(),
      // The neighborhood comes from the seed data (official boundaries), an admin fix, or an alias; shops whose
      // neighborhood isn't on the community's list are "unassigned" until an admin places them.
      neighborhood: HOOD_NAMES.get(HOOD_ALIAS.get(af?.neighborhood ?? slugify(s.neighborhood)) ?? '') ?? s.neighborhood,
      hoodSlug: HOOD_ALIAS.get(af?.neighborhood ?? slugify(s.neighborhood)) ?? 'unassigned',
      sharedArea: s.sharedArea,
      address: fix ? `${fix.number} ${fix.street}` : s.address,
      number: fix ? fix.number : m ? Number(m[1]) : null,
      street: fix ? fix.street : m ? m[2] : null,
      lat: af?.lat ?? s.lat,
      lon: af?.lon ?? s.lon,
      openingHours: s.openingHours,
      hoursText: s.hoursText,
      phone: s.phone,
      website: auditedWebsite(s.id, s.website),
      claimed: Boolean(sample),
      sample,
      osmUrl: s.osmUrl,
      osmValue: String(s.category).split('=')[1]?.split(';')[0] ?? '',
      wheelchair: s.wheelchair ?? null,
      social: Array.isArray(s.social) ? s.social : [],
      carries: Array.isArray(s.carries) ? s.carries : [],
      updated: sample ? new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10) : ((s.hoursCheckDate || s.websiteCheckedAt || '').slice(0, 10) || null),
    };
  })
  .concat(addedShops())
  .filter((s) => { const f = SHOP_FIXES[s.slug]; return !(f?.hidden || f?.notFit || f?.mergeInto); })
  .filter(inScope);

// Shops inside the scope, if one is set. Runs during module setup, so it only uses function declarations.
function inScope(s: Shop): boolean {
  if (!SCOPE) return true;
  if (SCOPE.kind === 'hood') return s.hoodSlug === SCOPE.slug;
  if (SCOPE.kind === 'district') return REGION.some((sec) => slugifyName(sec.name || 'Neighborhoods') === SCOPE.slug && sec.neighborhoods.some((h) => slugifyName(hoodName(h)) === s.hoodSlug));
  const d = ((corridorData as any).corridors as any[]).find((c) => c.slug === SCOPE.slug);
  return Boolean(d && s.street === d.street && s.number != null && s.number >= d.from && s.number <= d.to);
}

// A shop whose category no longer exists goes to Home, or the first category, until an admin re-sorts it.
function fallbackCategory(): ChipKey { return resolveCategory('home') ?? CHIP_KEYS[0]; }

// Shops added after seeding (decision 0013), from src/data/added-shops.json.
function isOsmHours(h: unknown) { return /^(Mo|Tu|We|Th|Fr|Sa|Su|PH|24\/7)\b/.test(String(h ?? '')); }
// "yarn shop" → wool, so search treats an added shop like a mapped one; else fall back to its category.
var kindToOsm: Map<string, string> | undefined; // var and function declarations (not const), so they are ready when addedShops() runs during module setup
function osmOf(a: any) { kindToOsm ??= new Map(Object.entries(KIND).map(([k, v]) => [v.toLowerCase(), k])); return kindToOsm.get(String(a.kind ?? '').toLowerCase()) ?? a.chip; }
function addedShops(): Shop[] {
  const names = new Map<string, string>((JSON.parse(hoodsGeo).features as any[]).map((f) => [f.properties.slug, f.properties.name]));
  return (((addedData as any).shops ?? []) as any[]).filter((a) => !usedSlugs.has(a.slug)).map((a) => {
    usedSlugs.add(a.slug);
    return {
      id: `added-${a.slug}`, photos: [], name: a.name, slug: a.slug, fit: 'core', fitReason: null, websiteWarning: null,
      category: `shop=${osmOf(a)}`, chip: resolveCategory(a.chip) ?? fallbackCategory(),
      neighborhood: HOOD_NAMES.get(HOOD_ALIAS.get(a.hoodSlug) ?? '') ?? names.get(a.hoodSlug) ?? a.hoodSlug, hoodSlug: HOOD_ALIAS.get(a.hoodSlug) ?? 'unassigned', sharedArea: false,
      address: a.number && a.street ? `${a.number} ${a.street}` : a.place || null, number: a.number ?? null, street: a.street ?? null,
      // Hours in OpenStreetMap's format ("Mo-Sa 10:00-18:00") drive the open-now badge; anything else is shown as text.
      lat: a.lat, lon: a.lon, openingHours: isOsmHours(a.hours) ? a.hours : null, hoursText: a.hours && !isOsmHours(a.hours) ? a.hours : null, phone: a.phone || null, website: auditedWebsite(`added:${a.slug}`, a.website),
      claimed: Boolean(a.claimed), sample: undefined, osmUrl: '', osmValue: osmOf(a), wheelchair: a.details?.stepFree === 'yes' ? 'yes' : a.details?.stepFree === 'no' ? 'no' : null,
      social: a.details?.links ?? [], carries: a.details?.carries ?? [],
      ownerDetails: a.details ? { tagline: a.details.tagline ?? '', knownFor: a.details.knownFor ?? '', story: a.details.story ?? '', access: [a.details.stepFree === 'yes' ? 'Step-free entrance' : a.details.stepFree === 'no' ? 'Not step-free' : '', a.details.access].filter(Boolean).join('. '), gettingThere: a.details.gettingThere ?? '' } : undefined,
      updated: null,
    } as unknown as Shop;
  });
}

export const shopBySlug = new Map(shops.map((s) => [s.slug, s]));

// ---- Corridors ---------------------------------------------------------------
const mostCommon = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([x]) => x);

export const corridors: Corridor[] = (corridorData as any).corridors.map((d: any) => {
  const on = shops
    .filter((s) => s.street === d.street && s.number != null && s.number >= d.from && s.number <= d.to)
    .sort((a, b) => a.number! - b.number!);
  const hoodsOn = mostCommon(on.map((s) => s.hoodSlug));
  return { slug: d.slug, name: d.name, short: d.short, street: d.street, hoodSlug: hoodsOn[0] ?? '', alsoIn: hoodsOn.slice(1), district: d.district ?? undefined, blurb: d.blurb, shops: on };
}).filter((c: Corridor) => !SCOPE || (SCOPE.kind === 'street' ? c.slug === SCOPE.slug : c.shops.length > 0))
  .concat(SCOPE?.kind === 'street' ? [] : autoStreets((corridorData as any).corridors, (corridorData as any).hidden ?? []));

// Shopping blocks found in the data (decision 0028): on each street, the stretch of about ten blocks with the most
// shops, when it has at least AUTO_STREET_MIN. Stretches that overlap an admin-named shopping block are left to it, so
// its name and blurb win. A function declaration, so it's ready while module setup runs.
// Every block found in the shop data, including ones admins hid (the admin page lists them so they can be unhidden).
export const foundBlocks = () => autoStreets((corridorData as any).corridors);
function autoStreets(made: any[], hidden: string[] = []): Corridor[] {
  const AUTO_STREET_MIN = 5, SPAN = 1000;
  const byStreet = new Map<string, Shop[]>();
  for (const s of shops) if (s.street && s.number != null) { if (!byStreet.has(s.street)) byStreet.set(s.street, []); byStreet.get(s.street)!.push(s); }
  const out: Corridor[] = [];
  for (const [street, list] of byStreet) {
    list.sort((a, b) => a.number! - b.number!);
    let best: Shop[] = [];
    for (let i = 0; i < list.length; i++) { const run = list.filter((x) => x.number! >= list[i].number! && x.number! <= list[i].number! + SPAN); if (run.length > best.length) best = run; }
    if (best.length < AUTO_STREET_MIN) continue;
    const from = Math.floor(best[0].number! / 100) * 100, to = Math.floor(best[best.length - 1].number! / 100) * 100 + 99;
    if (made.some((d) => d.street === street && d.from <= to && d.to >= from)) continue;
    const short = shortStreetName(street);
    const avenue = / Avenue$/.test(street);
    const name = avenue ? `${short}, ${from}–${to - 99} blocks` : `${short}, ${crossStreet(from, street).replace(/^(NE|SE) /, '')} to ${crossStreet(to, street).replace(/^(NE|SE) /, '')}`;
    const hoodsOn = mostCommon(best.map((s) => s.hoodSlug));
    const kinds = mostCommon(best.map((s) => CHIPS[s.chip]?.label ?? '')).filter(Boolean).slice(0, 3).map((x) => x.toLowerCase());
    if (hidden.includes(slugifyName(`${short}-${from}`))) continue; // hidden by an admin
    out.push({ slug: slugifyName(`${short}-${from}`), name, short, street, hoodSlug: hoodsOn[0] ?? '', alsoIn: hoodsOn.slice(1), blurb: `${best.length} independent shops within about ten blocks, mostly ${kinds.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, shops: best, auto: true });
  }
  return out.sort((a, b) => b.shops.length - a.shops.length);
}

// Group shops by street (busiest street first), then by house number; shops without an address last.
export function walkGroups(list: Shop[], elsewhereLabel: string): WalkGroup[] {
  const by = new Map<string, Shop[]>();
  const none: Shop[] = [];
  for (const s of list) {
    if (s.street && s.number != null) { if (!by.has(s.street)) by.set(s.street, []); by.get(s.street)!.push(s); }
    else none.push(s);
  }
  const groups = [...by].map(([street, ss]) => ({ street, short: shortStreetName(street), shops: ss.sort((a, b) => a.number! - b.number!) }))
    .sort((a, b) => b.shops.length - a.shops.length || a.short.localeCompare(b.short));
  if (none.length) groups.push({ street: null, short: elsewhereLabel, shops: none.sort((a, b) => a.name.localeCompare(b.name)) });
  return groups;
}
function shortStreetName(n: string) { return n
  .replace(/^Northeast /, 'NE ').replace(/^Southeast /, 'SE ').replace(/^Northwest /, 'NW ').replace(/^Southwest /, 'SW ').replace(/^North /, 'N ')
  .replace(/ Avenue$/, ' Ave').replace(/ Street$/, ' St').replace(/ Boulevard$/, ' Blvd').replace(/ Drive$/, ' Dr').replace(/ Way$/, ' Way').replace(/ Circle$/, ' Cir'); }

// ---- Neighborhoods -----------------------------------------------------------
const geo = JSON.parse(hoodsGeo);
const geoBySlug = new Map<string, any>();
for (const f of geo.features) if (!f.properties.sharedArea) geoBySlug.set(f.properties.slug, f.geometry);
const INTROS = ((introData as any).intros ?? {}) as Record<string, string>;
export const sectionSlug = (name: string) => slugifyName(name || 'Neighborhoods');

export const hoods: Hood[] = REGION.flatMap((sec) => sec.neighborhoods.map((h) => {
  const name = hoodName(h);
  const slug = slugifyName(name);
  const hoodShops = shops.filter((s) => s.hoodSlug === slug).sort((a, b) => a.name.localeCompare(b.name));
  return {
    slug,
    name,
    areaSlug: sectionSlug(sec.name),
    intro: INTROS[`hood:${slug}`] ?? '',
    shops: hoodShops,
    corridors: corridors.filter((c) => c.hoodSlug === slug || c.alsoIn.includes(slug)),
    walk: walkGroups(hoodShops, `Elsewhere in ${name}`),
    hasPage: hoodShops.length >= MIN_SHOPS_FOR_PAGE,
    // A boundary matched by the current name or any alias (old name), so renaming keeps the map.
    geometry: geoBySlug.get(slug) ?? (typeof h === 'string' ? [] : h.aliases ?? []).map((x) => geoBySlug.get(slugifyName(x))).find(Boolean) ?? null,
  };
})).filter((h) => !SCOPE || h.shops.length > 0).sort((a, b) => b.shops.length - a.shops.length || a.name.localeCompare(b.name));

// Shops whose neighborhood isn't on the list (for admins to place, in Shop fixes).
export const unassignedShops = shops.filter((s) => s.hoodSlug === 'unassigned');

export const hoodBySlug = new Map(hoods.map((h) => [h.slug, h]));
// Rough center of a neighborhood: its outline's points when there's a boundary, else its shops, else all
// shops. A new shop's map position until refined.
export function hoodCentroid(h: Hood): [number, number] {
  const avg = (pts: [number, number][]): [number, number] => [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
  if (h.geometry) { const ring: number[][] = h.geometry.type === 'Polygon' ? h.geometry.coordinates[0] : h.geometry.coordinates[0][0]; return avg(ring.map((p) => [p[1], p[0]])); }
  const pts = (h.shops.length ? h.shops : shops).map((s) => [s.lat, s.lon] as [number, number]);
  return avg(pts);
}

// ---- Areas ----------------------------------------------------------------------
export const areas: Area[] = REGION
  .map((sec) => {
    const slug = sectionSlug(sec.name);
    const inArea = hoods.filter((h) => h.areaSlug === slug);
    const areaShops = inArea.flatMap((h) => h.shops).sort((x, y) => x.name.localeCompare(y.name));
    return {
      slug, name: sec.name || 'Neighborhoods', official: sec.official ?? '',
      intro: INTROS[`area:${slug}`] ?? '',
      hoods: inArea,
      shops: areaShops,
      corridors: corridors.filter((c) => [c.hoodSlug, ...c.alsoIn].some((h) => inArea.some((x) => x.slug === h))),
      walk: inArea.filter((h) => h.shops.length).flatMap((h) => h.walk.map((g) => ({ ...g, section: h.name }))),
      named: Boolean(sec.name),
    };
  })
  .filter((a) => a.hoods.length > 0)
  .sort((a, b) => b.shops.length - a.shops.length);
export const areaBySlug = new Map(areas.map((a) => [a.slug, a]));

// ---- URLs and breadcrumbs ----------------------------------------------------
// Where shoppers start (decision 0029): the broadest page that offers a real choice. Levels with one entry
// are context only and get no page.
export const ROOT: Root = browseRoot({
  city: CITY.slug,
  districts: SCOPE?.kind === 'street' ? [] : areas.map((a) => ({ slug: a.slug, named: a.named, hoods: a.hoods.filter((h) => h.shops.length).map((h) => h.slug) })),
  streets: corridors.map((c) => c.slug),
});
export const shows = (level: 'city' | 'district' | 'neighborhood' | 'street') => levelShown(ROOT, level);

const cityPath = `/${CITY.slug}/`;
const rootUrl = (): string =>
  ROOT.level === 'street' ? `${cityPath}streets/${ROOT.street}/`
  : ROOT.level === 'neighborhood' ? `${cityPath}${ROOT.district}/${ROOT.hood}/`
  : ROOT.level === 'district' ? `${cityPath}${ROOT.district}/`
  : cityPath;
// Browse Local sites run by other communities (decision 0029): each city runs its own instance, and links to the
// others are listed in instance.json. Shown in the footer when there are any.
export const OTHER_COMMUNITIES: { name: string; url: string }[] = (instanceData as any).otherCommunities ?? [];
// Every page keeps its full path below the city, so links survive when the site widens. A link to a
// level that has no page goes to the starting page instead.
// District colors, shared by the city map and the district list so each district reads the same everywhere.
export const AREA_TINTS = ['#c98b4a', '#5f8fb0', '#8a6fb0', '#5f9b6a', '#b0605f', '#9b8f4a', '#4a9b94'];
export const areaTint = (slug: string) => AREA_TINTS[Math.max(0, areas.findIndex((a) => a.slug === slug)) % AREA_TINTS.length];

export const url = {
  root: rootUrl,
  city: () => (shows('city') ? cityPath : rootUrl()),
  area: (a: string) => (shows('district') || (ROOT.level === 'district' && ROOT.district === a) ? `${cityPath}${a}/` : rootUrl()),
  // Neighborhoods nest under their district. Small ones without a page show as a section of the district page.
  hood: (h: string) => {
    const x = hoodBySlug.get(h);
    if (!x || !shows('neighborhood')) return rootUrl();
    if (x.hasPage || ROOT.hood === h) return `${cityPath}${x.areaSlug}/${h}/`;
    return `${url.area(x.areaSlug)}#${h}`;
  },
  corridor: (c: Corridor) => `${cityPath}streets/${c.slug}/`, // shopping blocks sit beside neighborhoods, not under one
  shop: (s: Shop) => `/shop/${s.slug}/`,
};

// The starting page's name and level label, for headers, "back" links and "all of …" search wording.
export const ROOT_NAME: string =
  ROOT.level === 'street' ? (corridors.find((c) => c.slug === ROOT.street)?.name ?? CITY.name)
  : ROOT.level === 'neighborhood' ? (hoodBySlug.get(ROOT.hood!)?.name ?? CITY.name)
  : ROOT.level === 'district' ? (areaBySlug.get(ROOT.district!)?.name ?? CITY.name)
  : CITY.name;
const ROOT_LEVEL_LABEL = { instance: 'Home', city: 'City', district: 'District', neighborhood: 'Neighborhood', street: 'Shopping block' }[ROOT.level];

export interface Crumb { label: string; href?: string; level: string; c?: string } // c: content key for live renames

// Breadcrumbs start at the starting page; the state and skipped levels never appear (decision 0025).
export function crumbsFor(level: 'city' | 'area' | 'hood' | 'corridor' | 'shop', opts: { area?: Area; hood?: Hood; corridor?: Corridor; shop?: Shop } = {}): Crumb[] {
  const c: Crumb[] = [];
  if (shows('city')) c.push({ label: CITY.name, href: url.city(), level: 'City' });
  if (level !== 'city') {
    const hood = opts.hood ?? (opts.shop ? hoodBySlug.get(opts.shop.hoodSlug) : undefined);
    const area = opts.area ?? (hood ? areaBySlug.get(hood.areaSlug) : undefined);
    if (area && (shows('district') || ROOT.district === area.slug) && ROOT.level !== 'neighborhood' && ROOT.level !== 'street') c.push({ label: area.name, href: url.area(area.slug), level: 'District', c: `section.${area.slug}.name` });
    if (hood && shows('neighborhood')) c.push({ label: hood.name, href: url.hood(hood.slug), level: 'Neighborhood' });
    if (opts.corridor) c.push({ label: opts.corridor.short, href: url.corridor(opts.corridor), level: 'Shopping block' });
    if (level === 'shop' && opts.shop) c.push({ label: opts.shop.name, level: 'Shop' });
  }
  // Pages outside the place tree (search, add a shop) and a street-only site start from the starting page.
  if (!c.length || c[0].href !== rootUrl()) c.unshift({ label: ROOT_NAME, href: rootUrl(), level: ROOT_LEVEL_LABEL });
  return c.filter((x, i, l) => l.findIndex((y) => y.href === x.href && y.label === x.label) === i);
}

export const corridorFor = (s: Shop) => corridors.find((c) => c.shops.includes(s));

// A shop's neighbors in its neighborhood street view (walk order), for the shop page's walk bar.
export function walkNeighbors(s: Shop) {
  const h = hoodBySlug.get(s.hoodSlug);
  const order = h ? h.walk.flatMap((g) => g.shops) : [];
  const i = order.indexOf(s);
  return { hood: h, order, index: i, prev: i > 0 ? order[i - 1] : undefined, next: i >= 0 && i < order.length - 1 ? order[i + 1] : undefined };
}

// ---- Small helpers -------------------------------------------------------------
export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const shortAddress = (s: Shop) => s.address
  ?.replace('Northeast', 'NE').replace('Southeast', 'SE').replace('Northwest', 'NW').replace('Southwest', 'SW')
  .replace(/Street$/, 'St').replace(/Avenue$/, 'Ave').replace(/Boulevard$/, 'Blvd').replace(/Drive$/, 'Dr') ?? null;

// Portland cross street for a house number on an east-west street: 8040 → "80th".
export function crossStreet(n: number, street: string): string {
  const ave = Math.floor(n / 100);
  const suffix = ave % 100 >= 11 && ave % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[ave % 10] ?? 'th';
  const quadrant = street.startsWith('Northeast') ? 'NE' : street.startsWith('Southeast') ? 'SE' : '';
  return `${quadrant} ${ave}${suffix} Ave`.trim();
}

export const shopsForClient = (list: Shop[]) => list.map((s) => ({
  slug: s.slug, name: s.name, chip: s.chip, hood: s.neighborhood, href: url.shop(s), claimed: s.claimed,
}));
