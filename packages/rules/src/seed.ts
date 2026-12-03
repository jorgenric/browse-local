// Seed files (decision 0020, format in docs/architecture/llm-seed-format.md): parsing and screening. Whether the
// research was done by an LLM or by the seed tool, every shop is screened the same way before anything is imported:
// ready, a possible duplicate, likely not a fit, or missing details. Nothing goes live unchecked.

export const SEED_FORMAT = 'browse-local-seed/1';

export interface SeedShop {
  name: string;
  address?: string;
  city?: string;
  region?: string;
  postcode?: string;
  place?: string;
  neighborhood: string;
  category: string;
  kind?: string;
  presence?: 'storefront' | 'market' | 'studio';
  website?: string;
  phone?: string;
  hours?: string;
  lat?: number;
  lon?: number;
  independent?: boolean;
  fit_reason?: string;
  sources: string[];
  confidence?: 'high' | 'medium' | 'low';
  notes?: string;
}

export interface SeedFile {
  format: string;
  community: { name: string; region?: string; notes?: string };
  districts?: { name: string; source?: string }[];
  neighborhoods: { name: string; district?: string; source?: string }[];
  shops: SeedShop[];
}

export type ScreenStatus = 'ready' | 'duplicate' | 'not-fit' | 'incomplete';
export interface ScreenedShop {
  shop: SeedShop;
  index: number;
  status: ScreenStatus;
  issues: string[];
  duplicateOf?: string;
}

/** A shop already in the instance, for duplicate checks. */
export interface ExistingShop {
  name: string;
  address: string | null;
  website?: string | null;
}

export function parseSeed(text: string): { file?: SeedFile; errors: string[] } {
  let data: unknown;
  // LLMs sometimes wrap JSON in a code fence; tolerate that.
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '');
  try {
    data = JSON.parse(trimmed);
  } catch (e) {
    return { errors: [`Not valid JSON: ${(e as Error).message}`] };
  }
  const d = data as Partial<SeedFile> | null;
  const errors: string[] = [];
  if (d?.format !== SEED_FORMAT) errors.push(`"format" should be "${SEED_FORMAT}".`);
  if (!d?.community?.name) errors.push('"community.name" is missing.');
  if (!Array.isArray(d?.neighborhoods)) errors.push('"neighborhoods" should be a list.');
  if (!Array.isArray(d?.shops)) errors.push('"shops" should be a list.');
  if (d?.districts != null && !Array.isArray(d.districts))
    errors.push('"districts" should be a list (it can be empty).');
  return errors.length ? { errors } : { file: d as SeedFile, errors };
}

// Kinds of business that usually don't fit (decisions 0001 and 0016). Letter boundaries rather than \b, which doesn't
// treat accented letters as letters: "café" has to match.
const NOT_FIT: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /(?<!\p{L})(salon|barber|nails?|spa|tattoo|massage|cleaners|laundr\p{L}*|tailor(ing)? services|auto repair|car wash)(?!\p{L})/iu,
    'Looks like a service',
  ],
  [
    /(?<!\p{L})(restaurant(?! (equipment|supply|supplies))|cafe|café|coffee house|bar|pub|taproom|brewpub|pizzeria|diner|food truck)(?!\p{L})/iu,
    'Looks like a restaurant, café or bar',
  ],
  [
    /(?<!\p{L})(cabinets?|cabinetmakers?|cabinetry|countertops?|granite|remodel(ing|ers?)?|hvac|flooring install|blinds? install)(?!\p{L})/iu,
    'Looks like project work (decision 0016)',
  ],
  [
    /(?<!\p{L})(tobacco|smoke shop|vape|cannabis|dispensary|marijuana|liquor store)(?!\p{L})/iu,
    'Tobacco, vape, liquor or cannabis',
  ],
];

const normName = (n: string) =>
  n
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'and')
    .replace(/\b(llc|inc|co|the|company)\b/g, '')
    .replace(/[^a-z0-9]/g, '');

const ADDRESS_WORDS: Record<string, string> = {
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
  northeast: 'ne',
  northwest: 'nw',
  southeast: 'se',
  southwest: 'sw',
  avenue: 'ave',
  street: 'st',
  boulevard: 'blvd',
  road: 'rd',
  drive: 'dr',
  place: 'pl',
  court: 'ct',
  lane: 'ln',
  highway: 'hwy',
  parkway: 'pkwy',
};
/** Addresses in one spelling: "3811 North Mississippi Avenue" and "3811 N Mississippi Ave" compare equal. */
export const normAddress = (a: string): string =>
  a
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/[,#]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ADDRESS_WORDS[w] ?? w)
    .join(' ');

/** A shop's own site by host, without "www.": two entries with the same site are the same shop. */
export const siteKey = (url?: string | null): string => {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * Screens a seed file's shops against the community's neighborhoods and categories and the shops it already has.
 * knownHoods: neighborhood names (and aliases) already in the instance; the file's own neighborhoods count too.
 */
export function screenShops(
  file: SeedFile,
  knownHoods: string[],
  categoryIds: string[],
  existing: ExistingShop[],
): ScreenedShop[] {
  const hoods = new Set([...knownHoods, ...file.neighborhoods.map((n) => n.name)].map((n) => n.toLowerCase()));
  const cats = new Set(categoryIds);
  const seen = new Set<string>();
  return file.shops.map((shop, index) => {
    const issues: string[] = [];
    let status: ScreenStatus = 'ready';
    let duplicateOf: string | undefined;
    const presence = shop?.presence ?? 'storefront';
    if (!shop?.name) {
      issues.push('No name');
      status = 'incomplete';
    }
    if (!shop?.neighborhood || !hoods.has(String(shop.neighborhood).toLowerCase())) {
      issues.push(
        shop?.neighborhood
          ? `Neighborhood "${shop.neighborhood}" isn't in the file or the current list`
          : 'No neighborhood',
      );
      status = 'incomplete';
    }
    if (!cats.has(shop?.category)) {
      issues.push(`Category "${shop?.category ?? ''}" isn't one of the category ids`);
      status = 'incomplete';
    }
    if (!Array.isArray(shop?.sources) || !shop.sources.length) {
      issues.push('No sources');
      status = 'incomplete';
    }
    if (presence === 'storefront' && !shop?.address) issues.push('No street address');
    else if (presence === 'storefront' && (!shop?.city || !shop?.postcode))
      issues.push('Address has no city or postcode');
    if (shop?.independent === false) {
      issues.push('Marked as not independent');
      status = 'not-fit';
    }
    const text = `${shop?.name ?? ''} ${shop?.kind ?? ''}`;
    for (const [re, why] of NOT_FIT) {
      if (re.test(text)) {
        issues.push(why);
        if (status === 'ready') status = 'not-fit';
      }
    }
    const key = normName(shop?.name ?? '');
    const site = siteKey(shop?.website);
    const addr = shop?.address ? normAddress(shop.address) : '';
    const dupe = existing.find(
      (e) =>
        (key && normName(e.name) === key) ||
        (addr && e.address && normAddress(e.address) === addr) ||
        (site && siteKey(e.website) === site),
    );
    if (dupe) {
      duplicateOf = dupe.name;
      issues.push(`Possible duplicate of ${dupe.name}`);
      if (status === 'ready') status = 'duplicate';
    } else if (key && seen.has(key)) {
      issues.push('Listed twice in the import');
      if (status === 'ready') status = 'duplicate';
    }
    seen.add(key);
    if (shop?.confidence === 'low') issues.push('Low confidence');
    return { shop, index, status, issues, ...(duplicateOf ? { duplicateOf } : {}) };
  });
}

/**
 * Another location of a listed small shop: a "possible duplicate" that shares only the name and sits at a different
 * address. Five or fewer locations is still independent (decision 0002), so an admin may import these.
 */
export function isAnotherLocation(s: ScreenedShop, existingAddresses: string[]): boolean {
  if (s.status !== 'duplicate' || !s.duplicateOf || !s.shop.address) return false;
  if (s.issues.includes('Listed twice in the import')) return false;
  const addr = normAddress(s.shop.address);
  return !existingAddresses.some((a) => normAddress(a) === addr);
}
