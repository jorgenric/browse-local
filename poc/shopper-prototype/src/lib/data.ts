// Turns the seed data into the shapes the prototype needs: shops, a region tree
// (Oregon › Portland › neighborhoods › corridors), and lookups between them.
// The seed data is copied from poc/parkrose-seed-data (see README) so this PoC stays self-contained.
import seed from '../data/shops.json';
import hoodsGeo from '../data/neighborhoods.geojson?raw';
import photoData from '../data/photos.json';
import sceneData from '../data/street-scenes.json';
import frontageData from '../data/frontage.json';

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
  carries: string[];         // product-category labels from the shop's website menus (rough)
}

export interface Corridor {
  slug: string;
  name: string;
  short: string;
  street: string;
  hoodSlug: string;          // primary parent neighborhood
  alsoIn: string[];          // other neighborhoods the corridor crosses
  district?: string;         // community area it belongs to, if any
  blurb: string;
  shops: Shop[];             // in walking order
}

export interface Hood {
  slug: string;
  name: string;
  shops: Shop[];
  corridors: Corridor[];
  hasPage: boolean;          // decision 0003: own page at five or more published shops
  geometry: { type: string; coordinates: any };
}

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
    const fix = ADDRESS_FIXES[s.id];
    const sample = SAMPLE_CONTENT[s.id];
    return {
      id: s.id,
      photos: PHOTOS[s.id] ?? [],
      name: s.name,
      slug,
      fit: s.fit,
      category: s.category,
      chip: (s.chip && s.chip in CHIPS ? s.chip : 'home') as ChipKey,
      neighborhood: s.neighborhood,
      hoodSlug: slugify(s.neighborhood),
      sharedArea: s.sharedArea,
      address: fix ? `${fix.number} ${fix.street}` : s.address,
      number: fix ? fix.number : m ? Number(m[1]) : null,
      street: fix ? fix.street : m ? m[2] : null,
      lat: s.lat,
      lon: s.lon,
      openingHours: s.openingHours,
      hoursText: s.hoursText,
      phone: s.phone,
      website: s.website,
      claimed: Boolean(sample),
      sample,
      osmUrl: s.osmUrl,
      osmValue: String(s.category).split('=')[1]?.split(';')[0] ?? '',
      carries: Array.isArray(s.carries) ? s.carries : [],
    };
  });

export const shopBySlug = new Map(shops.map((s) => [s.slug, s]));

// ---- Corridors ---------------------------------------------------------------
const CORRIDOR_DEFS = [
  {
    slug: 'se-stark', name: 'SE Stark Street', short: 'SE Stark', street: 'Southeast Stark Street',
    from: 7600, to: 8399, hoodSlug: 'montavilla', alsoIn: [] as string[],
    blurb: "Montavilla's main street: vintage furniture, a game shop, a framer, a lumber yard and an international grocer within a few blocks.",
  },
  {
    slug: 'ne-sandy', name: 'NE Sandy Boulevard', short: 'NE Sandy', street: 'Northeast Sandy Boulevard',
    from: 5100, to: 7799, hoodSlug: 'roseway', alsoIn: ['rose-city-park'],
    blurb: 'The diagonal boulevard from Rose City Park into Roseway: comics, gems and fossils, resale, records and a Vietnamese market.',
  },
  {
    slug: 'ne-halsey', name: 'NE Halsey Street', short: 'NE Halsey', street: 'Northeast Halsey Street',
    from: 10200, to: 11999, hoodSlug: 'hazelwood', alsoIn: ['parkrose-heights'], district: 'Gateway',
    blurb: "Gateway's shopping street: a family furniture maker, an Indian bazaar, an old-school hardware store, bikes, golf and pets.",
  },
];

export const corridors: Corridor[] = CORRIDOR_DEFS.map((d) => ({
  slug: d.slug, name: d.name, short: d.short, street: d.street, hoodSlug: d.hoodSlug,
  alsoIn: d.alsoIn, district: d.district, blurb: d.blurb,
  shops: shops
    .filter((s) => s.street === d.street && s.number != null && s.number >= d.from && s.number <= d.to)
    .sort((a, b) => a.number! - b.number!),
}));

// ---- Neighborhoods -----------------------------------------------------------
const geo = JSON.parse(hoodsGeo);
const geoBySlug = new Map<string, any>();
for (const f of geo.features) if (!f.properties.sharedArea) geoBySlug.set(f.properties.slug, f.geometry);

export const hoods: Hood[] = [...geoBySlug.entries()].map(([slug, geometry]) => {
  const feature = geo.features.find((f: any) => f.properties.slug === slug);
  const hoodShops = shops.filter((s) => s.hoodSlug === slug).sort((a, b) => a.name.localeCompare(b.name));
  return {
    slug,
    name: feature.properties.name,
    shops: hoodShops,
    corridors: corridors.filter((c) => c.hoodSlug === slug || c.alsoIn.includes(slug)),
    hasPage: hoodShops.length >= MIN_SHOPS_FOR_PAGE,
    geometry,
  };
}).sort((a, b) => b.shops.length - a.shops.length || a.name.localeCompare(b.name));

export const hoodBySlug = new Map(hoods.map((h) => [h.slug, h]));

// ---- URLs and breadcrumbs ----------------------------------------------------
export const url = {
  state: () => '/or/',
  city: () => '/or/portland/',
  hood: (h: string) => (hoodBySlug.get(h)?.hasPage ? `/or/portland/${h}/` : `/or/portland/#${h}`),
  corridor: (c: Corridor) => `/or/portland/${c.hoodSlug}/${c.slug}/`,
  shop: (s: Shop) => `/shop/${s.slug}/`,
};

export interface Crumb { label: string; href?: string; level: string }

export function crumbsFor(level: 'state' | 'city' | 'hood' | 'corridor' | 'shop', opts: { hood?: Hood; corridor?: Corridor; shop?: Shop } = {}): Crumb[] {
  const c: Crumb[] = [{ label: 'Oregon', href: url.state(), level: 'State' }];
  if (level === 'state') return c;
  c.push({ label: 'Portland', href: url.city(), level: 'City' });
  if (level === 'city') return c;
  const hood = opts.hood ?? (opts.shop ? hoodBySlug.get(opts.shop.hoodSlug) : undefined);
  if (hood) c.push({ label: hood.name, href: url.hood(hood.slug), level: 'Neighborhood' });
  if (opts.corridor) c.push({ label: opts.corridor.short, href: url.corridor(opts.corridor), level: 'Corridor' });
  return c;
}

export const corridorFor = (s: Shop) => corridors.find((c) => c.shops.includes(s));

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
