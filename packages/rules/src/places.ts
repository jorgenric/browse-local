// Places (decisions 0022, 0028, 0029): where shoppers start browsing, finding shopping blocks in the shop data, and
// whether a point falls inside a boundary. Nothing here is specific to one city.
import { slugify } from './slug.ts';

// ---- Where shoppers start (decisions 0025 and 0029) ---------------------------------------------------------------

export type RootLevel = 'city' | 'district' | 'neighborhood' | 'street';

export interface NavTree {
  city: string;
  /** Districts with their neighborhoods that have shops. A city without districts has one unnamed district. */
  districts: { slug: string; named: boolean; hoods: string[] }[];
  /** Shopping block slugs. With no neighborhoods at all, a single block is the whole site. */
  streets: string[];
}

export interface Root {
  level: RootLevel;
  city: string;
  district?: string;
  hood?: string;
  street?: string;
  /** Whether shoppers see districts at all (not with none, or only one). */
  showDistricts: boolean;
}

/** Shoppers start at the broadest level that offers a real choice; levels with one entry become context. */
export function browseRoot(t: NavTree): Root {
  const districts = t.districts.filter((d) => d.hoods.length);
  const hoods = districts.flatMap((d) => d.hoods);
  if (hoods.length === 0) {
    if (t.streets.length === 1) return { level: 'street', city: t.city, street: t.streets[0]!, showDistricts: false };
    return { level: 'city', city: t.city, showDistricts: false };
  }
  const showDistricts = districts.filter((d) => d.named).length > 1;
  if (hoods.length === 1) {
    return { level: 'neighborhood', city: t.city, district: districts[0]!.slug, hood: hoods[0]!, showDistricts };
  }
  if (districts.length === 1 && districts[0]!.named) {
    return { level: 'district', city: t.city, district: districts[0]!.slug, showDistricts };
  }
  return { level: 'city', city: t.city, showDistricts };
}

const ORDER: RootLevel[] = ['city', 'district', 'neighborhood', 'street'];
/** Which levels get pages: the starting level and everything below it; shopping blocks always do. */
export function levelShown(root: Root, level: RootLevel): boolean {
  if (root.level === 'street') return level === 'street';
  if (level === 'street') return true;
  if (level === 'district' && !root.showDistricts && root.level !== 'district') return false;
  return ORDER.indexOf(level) >= ORDER.indexOf(root.level);
}

// ---- Shopping blocks (decision 0028) --------------------------------------------------------------------------------

/** US street-name abbreviations for cards and signs: "Southeast Stark Street" → "SE Stark St". */
export function shortStreetName(name: string): string {
  return name
    .replace(/^Northeast /, 'NE ')
    .replace(/^Southeast /, 'SE ')
    .replace(/^Northwest /, 'NW ')
    .replace(/^Southwest /, 'SW ')
    .replace(/^North /, 'N ')
    .replace(/^South /, 'S ')
    .replace(/^East /, 'E ')
    .replace(/^West /, 'W ')
    .replace(/ Avenue$/, ' Ave')
    .replace(/ Street$/, ' St')
    .replace(/ Boulevard$/, ' Blvd')
    .replace(/ Drive$/, ' Dr')
    .replace(/ Road$/, ' Rd')
    .replace(/ Circle$/, ' Cir');
}

export interface BlockShop {
  id: string;
  street: string | null;
  number: number | null;
  neighborhood: string | null;
  categoryLabel: string;
}

export interface FoundBlock {
  slug: string;
  name: string;
  short: string;
  street: string;
  from: number;
  to: number;
  shopIds: string[];
  /** Neighborhoods along it, most shops first. */
  neighborhoods: string[];
  blurb: string;
}

export interface BlockOptions {
  /** Fewest shops for a block (decision 0028: five). */
  minShops?: number;
  /** The stretch searched, in house numbers (about ten blocks: 1000). */
  span?: number;
}

const mostCommon = (xs: string[]) =>
  [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1])
    .map(([x]) => x);
const joinAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** A found block's slug: its short street name and starting block, e.g. "se-stark-st-7600". Hidden lists use it. */
export const blockSlug = (street: string, from: number): string => slugify(`${shortStreetName(street)}-${from}`);

/**
 * On each street, the stretch of about ten blocks with the most shops, when it has at least five. Stretches that overlap
 * a block admins named are left to it, and blocks admins hid are left out. Busiest first.
 */
export function findShoppingBlocks(
  shops: BlockShop[],
  named: { street: string; from: number; to: number }[] = [],
  hidden: string[] = [],
  { minShops = 5, span = 1000 }: BlockOptions = {},
): FoundBlock[] {
  const byStreet = new Map<string, Array<BlockShop & { number: number }>>();
  for (const s of shops) {
    if (!s.street || s.number == null) continue;
    const list = byStreet.get(s.street) ?? [];
    list.push(s as BlockShop & { number: number });
    byStreet.set(s.street, list);
  }
  const out: FoundBlock[] = [];
  for (const [street, list] of byStreet) {
    list.sort((a, b) => a.number - b.number);
    let best: typeof list = [];
    for (const start of list) {
      const run = list.filter((x) => x.number >= start.number && x.number <= start.number + span);
      if (run.length > best.length) best = run;
    }
    if (best.length < minShops) continue;
    const from = Math.floor(best[0]!.number / 100) * 100;
    const to = Math.floor(best.at(-1)!.number / 100) * 100 + 99;
    if (named.some((d) => d.street === street && d.from <= to && d.to >= from)) continue;
    const slug = blockSlug(street, from);
    if (hidden.includes(slug)) continue;
    const short = shortStreetName(street);
    const kinds = mostCommon(best.map((s) => s.categoryLabel))
      .filter(Boolean)
      .slice(0, 3)
      .map((x) => x.toLowerCase());
    out.push({
      slug,
      name: `${short}, ${from}–${to - 99} blocks`,
      short,
      street,
      from,
      to,
      shopIds: best.map((s) => s.id),
      neighborhoods: mostCommon(best.map((s) => s.neighborhood ?? '').filter(Boolean)),
      blurb: `${best.length} independent shops within about ten blocks${kinds.length ? `, mostly ${joinAnd(kinds)}` : ''}.`,
    });
  }
  return out.sort((a, b) => b.shopIds.length - a.shopIds.length || a.slug.localeCompare(b.slug));
}

// ---- Points and boundaries (decision 0022) --------------------------------------------------------------------------

type Ring = number[][];
export type Boundary = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };

function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Whether a point is inside a GeoJSON boundary (holes respected). The running app asks PostGIS; this is for the offline
 * seed tool and for tests.
 */
export function pointInBoundary(lon: number, lat: number, boundary: Boundary): boolean {
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
  return polygons.some(
    ([outer, ...holes]) => !!outer && inRing(lon, lat, outer) && !holes.some((h) => inRing(lon, lat, h)),
  );
}
