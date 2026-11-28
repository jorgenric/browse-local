// Turns the seed data into the shapes the prototype needs: shops, a region tree
// (Oregon › Portland › neighborhoods › corridors), and lookups between them.
// The seed data is copied from poc/parkrose-seed-data (see README) so this PoC stays self-contained.
import seed from '../data/shops.json';
import hoodsGeo from '../data/neighborhoods.geojson?raw';
import photoData from '../data/photos.json';
import sceneData from '../data/street-scenes.json';
import frontageData from '../data/frontage.json';
import corridorData from '../data/corridors.json';
import fixData from '../data/shop-fixes.json';

// Point on each shop's own street in front of it (scripts/fetch-frontage.mjs), used to aim Street View.
export const FRONTAGE = ((frontageData as any).frontage ?? {}) as Record<string, { point: [number, number]; metres: number; street: string }>;
import { SAMPLE_CONTENT, type SampleContent } from './sample-content';
import { CHIPS, type ChipKey } from './chips';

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
}

// Featured streets (optional): a stretch of street an admin or owner chose to highlight
// (src/data/corridors.json). Neighborhood street views don't depend on these.
export interface Corridor {
  slug: string;
  name: string;
  short: string;
  street: string;
  hoodSlug: string;          // neighborhood with most of its shops (worked out from the shops)
  alsoIn: string[];          // other neighborhoods its shops are in
  district?: string;         // community area it belongs to, if any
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
  shops: Shop[];
  corridors: Corridor[];     // featured streets that include this neighborhood
  walk: WalkGroup[];         // the neighborhood street view, grouped by street
  hasPage: boolean;          // decision 0003: own page at five or more published shops
  geometry: { type: string; coordinates: any };
}

// Areas: the level between city and neighborhood (decision 0009), shown to shoppers as "sections". Portland's seven district coalitions
// each contain whole neighborhoods; the boundary data records each neighborhood's coalition. Shoppers
// see plain names; the official coalition name is shown as the source.
export interface Area {
  slug: string;
  name: string;
  official: string;          // the coalition's own name
  hoods: Hood[];             // busiest first
  shops: Shop[];
  corridors: Corridor[];
  walk: WalkGroup[];         // neighborhood by neighborhood, then street by street
}
const AREA_NAMES: Record<string, { slug: string; name: string; official: string }> = {
  EPCO: { slug: 'east-portland', name: 'East Portland', official: 'East Portland Community Office' },
  CNN:  { slug: 'central-northeast', name: 'Central Northeast', official: 'Central Northeast Neighbors' },
  SEUL: { slug: 'southeast', name: 'Southeast', official: 'Southeast Uplift' },
  NECN: { slug: 'northeast', name: 'Northeast', official: 'Northeast Coalition of Neighborhoods' },
  NPNS: { slug: 'north', name: 'North', official: 'North Portland Neighborhood Services' },
  NWNW: { slug: 'northwest-downtown', name: 'Northwest & Downtown', official: 'Neighbors West-Northwest' },
  SWNI: { slug: 'southwest', name: 'Southwest', official: 'Southwest Neighborhoods, Inc.' },
};

export const MIN_SHOPS_FOR_PAGE = 5;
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
export interface ShopFix { category?: string; number?: number; street?: string; lat?: number; lon?: number; mergeInto?: string; hidden?: boolean; notFit?: boolean }
export const SHOP_FIXES = ((fixData as any).fixes ?? {}) as Record<string, ShopFix>;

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
      chip: (af?.category && af.category in CHIPS ? af.category : s.chip && s.chip in CHIPS ? s.chip : 'home') as ChipKey,
      neighborhood: s.neighborhood,
      hoodSlug: slugify(s.neighborhood),
      sharedArea: s.sharedArea,
      address: fix ? `${fix.number} ${fix.street}` : s.address,
      number: fix ? fix.number : m ? Number(m[1]) : null,
      street: fix ? fix.street : m ? m[2] : null,
      lat: af?.lat ?? s.lat,
      lon: af?.lon ?? s.lon,
      openingHours: s.openingHours,
      hoursText: s.hoursText,
      phone: s.phone,
      website: s.website,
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
  .filter((s) => { const f = SHOP_FIXES[s.slug]; return !(f?.hidden || f?.notFit || f?.mergeInto); });

export const shopBySlug = new Map(shops.map((s) => [s.slug, s]));

// ---- Corridors ---------------------------------------------------------------
const mostCommon = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([x]) => x);

export const corridors: Corridor[] = (corridorData as any).corridors.map((d: any) => {
  const on = shops
    .filter((s) => s.street === d.street && s.number != null && s.number >= d.from && s.number <= d.to)
    .sort((a, b) => a.number! - b.number!);
  const hoodsOn = mostCommon(on.map((s) => s.hoodSlug));
  return { slug: d.slug, name: d.name, short: d.short, street: d.street, hoodSlug: hoodsOn[0] ?? '', alsoIn: hoodsOn.slice(1), district: d.district ?? undefined, blurb: d.blurb, shops: on };
});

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
const shortStreetName = (n: string) => n
  .replace(/^Northeast /, 'NE ').replace(/^Southeast /, 'SE ').replace(/^Northwest /, 'NW ').replace(/^Southwest /, 'SW ').replace(/^North /, 'N ')
  .replace(/ Avenue$/, ' Ave').replace(/ Street$/, ' St').replace(/ Boulevard$/, ' Blvd').replace(/ Drive$/, ' Dr').replace(/ Way$/, ' Way').replace(/ Circle$/, ' Cir');

// ---- Neighborhoods -----------------------------------------------------------
const geo = JSON.parse(hoodsGeo);
const geoBySlug = new Map<string, any>();
for (const f of geo.features) if (!f.properties.sharedArea) geoBySlug.set(f.properties.slug, f.geometry);
const areaOf = (coalition: string) => AREA_NAMES[coalition] ?? { slug: coalition.toLowerCase(), name: coalition, official: coalition };

export const hoods: Hood[] = [...geoBySlug.entries()].map(([slug, geometry]) => {
  const feature = geo.features.find((f: any) => f.properties.slug === slug);
  const hoodShops = shops.filter((s) => s.hoodSlug === slug).sort((a, b) => a.name.localeCompare(b.name));
  return {
    slug,
    name: feature.properties.name,
    areaSlug: areaOf(feature.properties.coalition).slug,
    shops: hoodShops,
    corridors: corridors.filter((c) => c.hoodSlug === slug || c.alsoIn.includes(slug)),
    walk: walkGroups(hoodShops, `Elsewhere in ${feature.properties.name}`),
    hasPage: hoodShops.length >= MIN_SHOPS_FOR_PAGE,
    geometry,
  };
}).sort((a, b) => b.shops.length - a.shops.length || a.name.localeCompare(b.name));

export const hoodBySlug = new Map(hoods.map((h) => [h.slug, h]));

// ---- Areas ----------------------------------------------------------------------
export const areas: Area[] = [...new Set(geo.features.filter((f: any) => !f.properties.sharedArea).map((f: any) => f.properties.coalition as string))]
  .map((code) => {
    const a = areaOf(code);
    const inArea = hoods.filter((h) => h.areaSlug === a.slug);
    const areaShops = inArea.flatMap((h) => h.shops).sort((x, y) => x.name.localeCompare(y.name));
    return {
      ...a,
      hoods: inArea,
      shops: areaShops,
      corridors: corridors.filter((c) => [c.hoodSlug, ...c.alsoIn].some((h) => inArea.some((x) => x.slug === h))),
      walk: inArea.filter((h) => h.shops.length).flatMap((h) => h.walk.map((g) => ({ ...g, section: h.name }))),
    };
  })
  .sort((a, b) => b.shops.length - a.shops.length);
export const areaBySlug = new Map(areas.map((a) => [a.slug, a]));

// ---- URLs and breadcrumbs ----------------------------------------------------
export const url = {
  state: () => '/or/',
  city: () => '/or/portland/',
  area: (a: string) => `/or/portland/${a}/`,
  // Neighborhoods nest under their area. Small ones without a page show as a section of the area page.
  hood: (h: string) => { const x = hoodBySlug.get(h); if (!x) return '/or/portland/'; return x.hasPage ? `/or/portland/${x.areaSlug}/${h}/` : `/or/portland/${x.areaSlug}/#${h}`; },
  corridor: (c: Corridor) => `/or/portland/streets/${c.slug}/`, // featured streets sit beside neighborhoods, not under one
  shop: (s: Shop) => `/shop/${s.slug}/`,
};

export interface Crumb { label: string; href?: string; level: string }

export function crumbsFor(level: 'state' | 'city' | 'area' | 'hood' | 'corridor' | 'shop', opts: { area?: Area; hood?: Hood; corridor?: Corridor; shop?: Shop } = {}): Crumb[] {
  const c: Crumb[] = [{ label: 'Oregon', href: url.state(), level: 'State' }];
  if (level === 'state') return c;
  c.push({ label: 'Portland', href: url.city(), level: 'City' });
  if (level === 'city') return c;
  const hood = opts.hood ?? (opts.shop ? hoodBySlug.get(opts.shop.hoodSlug) : undefined);
  const area = opts.area ?? (hood ? areaBySlug.get(hood.areaSlug) : undefined);
  if (area) c.push({ label: area.name, href: url.area(area.slug), level: 'Section' });
  if (hood) c.push({ label: hood.name, href: url.hood(hood.slug), level: 'Neighborhood' });
  if (opts.corridor) c.push({ label: opts.corridor.short, href: url.corridor(opts.corridor), level: 'Featured street' });
  if (level === 'shop' && opts.shop) c.push({ label: opts.shop.name, level: 'Shop' });
  return c;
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
