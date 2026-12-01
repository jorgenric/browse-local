// Seeding a community with an LLM (decision 0020). The admin page builds a prompt from a few answers about
// the area; the admin runs it in an LLM of their choosing; the results come back as a "browse-local-seed/1"
// JSON file, which is validated and screened here before anything is imported. Nothing an LLM finds goes live
// unchecked: imported shops arrive unconfirmed, and listing them needs two sources or an admin's check.

export const SEED_FORMAT = 'browse-local-seed/1';
export const CATEGORY_KEYS = ['books', 'tools', 'vintage', 'kids', 'kitchen', 'home', 'plants', 'crafts', 'style', 'outdoors', 'food', 'music', 'tech', 'pets', 'wellness'] as const;

export interface SeedShop {
  name: string;
  address?: string;            // street line: "7850 SE Stark St" (storefronts); omit for studios and home-based sellers
  city?: string; region?: string; postcode?: string; // the rest of the address: needed to tell streets apart and to place the shop on a map
  place?: string;              // markets and studios: "Montavilla Farmers Market, Sundays"
  neighborhood: string;
  category: string;            // one of CATEGORY_KEYS
  kind?: string;               // plain words: "yarn shop", "hardware store"
  presence?: 'storefront' | 'market' | 'studio';
  website?: string; phone?: string; hours?: string;
  lat?: number; lon?: number;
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

export interface PromptOptions {
  community: string; region: string; area: string; known: string;
  fits: { label: string; carries: string }[]; doesnt: [string, string][];
}

// The format, written for the LLM (and for people reading the admin page).
export const FORMAT_DOC = `{
  "format": "${SEED_FORMAT}",
  "community": { "name": "Town or city", "region": "State or province", "notes": "Anything worth knowing about how you approached it" },
  "districts": [
    { "name": "District name (optional layer: leave this list empty if the community doesn't group its neighborhoods)", "source": "https://..." }
  ],
  "neighborhoods": [
    { "name": "Neighborhood name", "district": "District name, or omit when there are no districts", "source": "https://..." }
  ],
  "shops": [
    {
      "name": "Shop name as it appears on its sign or website",
      "address": "Street line, e.g. 7850 SE Stark St (omit for studios and home-based sellers)",
      "city": "City or town, e.g. Portland",
      "region": "State or province, e.g. OR",
      "postcode": "Postal code, e.g. 97215",
      "place": "For market stalls and studios: where shoppers find them, e.g. Saturday market (else omit)",
      "neighborhood": "One of the neighborhood names above",
      "category": "One of: ${CATEGORY_KEYS.join(', ')}",
      "kind": "Plain words for what it is, e.g. yarn shop",
      "presence": "storefront | market | studio",
      "website": "https://... (the shop's own site only; omit if none)",
      "phone": "As published, e.g. (503) 555-0100 (omit if not found)",
      "hours": "As published, e.g. Tue-Sat 10am-6pm (omit if not found)",
      "lat": 45.5, "lon": -122.6,
      "independent": true,
      "fit_reason": "One line: why it fits",
      "sources": ["https://... where you found it", "https://... a second, independent source"],
      "confidence": "high | medium | low",
      "notes": "Anything uncertain: possibly closed, moved, part of a chain, unsure it fits"
    }
  ]
}`;

const CATEGORY_HELP: Record<string, string> = {
  books: 'bookstores, comics, paper goods', tools: 'hardware, building supplies, auto parts', vintage: 'secondhand, thrift, antiques, collectibles',
  kids: 'toys, games, hobby', kitchen: 'kitchenware, appliances', home: 'furniture, decor, household goods, gifts', plants: 'garden centers, plants, florists',
  crafts: 'craft supplies, yarn, fabric, art supplies, framing', style: 'clothing, shoes, jewelry, accessories', outdoors: 'bikes, sports, outdoor gear',
  food: 'packaged foods, specialty groceries, bakeries', music: 'records, instruments, audio', tech: 'phones, computers, electronics',
  pets: 'pet food and supplies', wellness: 'health, beauty and personal care goods',
};

export function buildPrompt(o: PromptOptions): string {
  const area = o.area.trim() || `all of ${o.community}`;
  return `You're helping set up Browse Local for ${o.community}${o.region ? `, ${o.region}` : ''}.

ABOUT BROWSE LOCAL
Browse Local is a community-run, non-commercial guide to independent local shops that sell things people might otherwise order online, so there's a real alternative close to home. It has no ads and no paid placement. Every shop you find will be checked by a local volunteer admin before it's listed, so accuracy matters far more than quantity.

THE AREA
${area}.${o.known.trim() ? `\nWhat the admins already know: ${o.known.trim()}` : ''}

WHAT TO DO
1. Districts and neighborhoods
   - Find how the community is officially divided into neighborhoods. Prefer official sources: the city or county, neighborhood associations, planning departments, open data portals.
   - Districts are an optional layer between the city and its neighborhoods (for example, neighborhood coalitions, wards or community areas). Include districts only if the community officially groups its neighborhoods; otherwise leave the districts list empty.
   - Give every neighborhood a source link. If there's no official list, use the most widely used local names and say so in community.notes.

2. Shops
   Find shops in the area that fit Browse Local:
   - Independent: not a chain or franchise, independently owned (not part of a larger company), with five or fewer locations.
   - Sells things people might otherwise buy online. Kinds that fit:
${o.fits.map((f) => `     - ${f.label}: ${f.carries}`).join('\n')}
   - Storefronts, market stalls and studios all count. Nonprofits that are a local route to goods count too (thrift stores, reuse centers, tool libraries, clothing programs).
   - Don't include:
${o.doesnt.map(([t, d]) => `     - ${t}${d ? `: ${d}` : ''}`).join('\n')}
   - If you're unsure whether a shop fits (fresh food, repair shops that also sell goods, online-first sellers, single-brand dealers), include it with confidence "low" and explain in notes.

   Work neighborhood by neighborhood so nothing is skipped. For a large area, return one file per batch of neighborhoods, each in the same format.

3. Facts and sources
   - Record facts only: name, full address (street line, city, state or region, postcode), neighborhood, category, website, phone, published hours. Don't write descriptions or copy text, reviews or photos from any site.
   - Give every shop at least one source link, and two independent sources where you can (for example, OpenStreetMap and the shop's own website). Sources that fit: OpenStreetMap, official government and open data, the shop's own website, business association and market vendor directories.
   - Don't use Google Maps, Yelp or social media as sources for data; at most use them to notice that a shop exists, then confirm it elsewhere.
   - Never guess an address, phone number, website or hours. Leave a field out if you didn't find it.
   - Check whether each shop seems to be open now (a working website, recent hours or announcements). If it may have closed or moved, say so in notes and set confidence "low".
   - For studios and home-based sellers, never include a home address; use "place" instead.
   - Use the category that best fits from: ${CATEGORY_KEYS.map((k) => `${k} (${CATEGORY_HELP[k]})`).join('; ')}.

OUTPUT
Return a single JSON document in exactly this format, with no other text before or after it:

${FORMAT_DOC}

Use "confidence": "high" only when two independent sources agree that the shop exists at that address and is open.`;
}

// An example file (also offered for download on the admin page).
export const EXAMPLE: SeedFile = {
  format: SEED_FORMAT,
  community: { name: 'Example Town', region: 'Oregon', notes: 'Neighborhoods from the city planning map; no official districts.' },
  districts: [],
  neighborhoods: [{ name: 'Old Town', source: 'https://example.gov/neighborhoods' }, { name: 'Riverside', source: 'https://example.gov/neighborhoods' }],
  shops: [
    { name: 'Example Hardware', address: '120 Main St', city: 'Example Town', region: 'OR', postcode: '97000', neighborhood: 'Old Town', category: 'tools', kind: 'hardware store', presence: 'storefront', website: 'https://examplehardware.example', phone: '(541) 555-0100', hours: 'Mon-Sat 8am-6pm', independent: true, fit_reason: 'Family-owned hardware store with tools and supplies', sources: ['https://www.openstreetmap.org/node/1', 'https://examplehardware.example'], confidence: 'high' },
    { name: 'Riverside Yarn Co-op', address: '45 River Rd', city: 'Example Town', region: 'OR', postcode: '97001', neighborhood: 'Riverside', category: 'crafts', kind: 'yarn shop', presence: 'storefront', independent: true, fit_reason: 'Yarn and knitting supplies', sources: ['https://riversideyarn.example'], confidence: 'medium', notes: 'Only one source found.' },
  ],
};

// ---- Validation and screening ---------------------------------------------------------------
export interface ScreenedShop {
  shop: SeedShop; index: number;
  status: 'ready' | 'duplicate' | 'not-fit' | 'incomplete';
  issues: string[];
  duplicateOf?: string;
}
const NOT_FIT = [
  [/\b(salon|barber|nails?|spa|tattoo|massage|cleaners|laundr|tailor(ing)? services|auto repair|car wash)\b/i, 'Looks like a service'],
  // Letter boundaries rather than \b, which doesn't count accented letters: "café" never matched.
  [/(?<!\p{L})(restaurant(?! (equipment|supply|supplies))|cafe|café|coffee house|bar|pub|taproom|brewpub|pizzeria|diner|food truck)(?!\p{L})/iu, 'Looks like a restaurant, café or bar'],
  [/\b(cabinets?|cabinetmakers?|cabinetry|countertops?|granite|remodel(ing|ers?)?|hvac|flooring install|blinds? install)\b/i, 'Looks like project work (decision 0016)'],
  [/\b(tobacco|smoke shop|vape|cannabis|dispensary|marijuana|liquor store)\b/i, 'Tobacco, vape, liquor or cannabis'],
] as const;

export function parseSeed(text: string): { file?: SeedFile; errors: string[] } {
  let data: any;
  // LLMs sometimes wrap JSON in a code fence; tolerate that.
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { data = JSON.parse(trimmed); } catch (e) { return { errors: [`Not valid JSON: ${(e as Error).message}`] }; }
  const errors: string[] = [];
  if (data?.format !== SEED_FORMAT) errors.push(`"format" should be "${SEED_FORMAT}".`);
  if (!data?.community?.name) errors.push('"community.name" is missing.');
  if (!Array.isArray(data?.neighborhoods)) errors.push('"neighborhoods" should be a list.');
  if (!Array.isArray(data?.shops)) errors.push('"shops" should be a list.');
  if (data?.districts != null && !Array.isArray(data.districts)) errors.push('"districts" should be a list (it can be empty).');
  return errors.length ? { errors } : { file: data as SeedFile, errors };
}

// Addresses compared in one spelling: "3811 North Mississippi Avenue" and "3811 N Mississippi Ave" match.
const ADDR_WORDS: Record<string, string> = { north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', avenue: 'ave', street: 'st', boulevard: 'blvd', road: 'rd', drive: 'dr', place: 'pl', court: 'ct', lane: 'ln', highway: 'hwy', parkway: 'pkwy' };
export const normAddress = (a: string) => a.toLowerCase().replace(/[.,#]/g, ' ').split(/\s+/).filter(Boolean).map((w) => ADDR_WORDS[w] ?? w).join(' ');
// A shop's own site, compared by host without "www.": two entries with the same site are the same shop.
const siteKey = (u?: string | null) => { try { return u ? new URL(u).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

export function screenShops(file: SeedFile, knownHoods: string[], existing: { name: string; address: string | null; website?: string | null }[]): ScreenedShop[] {
  const norm = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\b(llc|inc|co|the|company)\b/g, '').replace(/[^a-z0-9]/g, '');
  const hoods = new Set([...knownHoods, ...file.neighborhoods.map((n) => n.name)].map((n) => n.toLowerCase()));
  const seen = new Set<string>();
  return file.shops.map((shop, index) => {
    const issues: string[] = [];
    let status: ScreenedShop['status'] = 'ready';
    let duplicateOf: string | undefined;
    if (!shop?.name) { issues.push('No name'); status = 'incomplete'; }
    if (!shop?.neighborhood || !hoods.has(String(shop.neighborhood).toLowerCase())) { issues.push(shop?.neighborhood ? `Neighborhood "${shop.neighborhood}" isn't in the file or the current list` : 'No neighborhood'); status = 'incomplete'; }
    if (!CATEGORY_KEYS.includes(shop?.category as any)) { issues.push(`Category "${shop?.category ?? ''}" isn't one of the category keys`); status = 'incomplete'; }
    if (!Array.isArray(shop?.sources) || !shop.sources.length) { issues.push('No sources'); status = 'incomplete'; }
    if ((shop?.presence ?? 'storefront') === 'storefront' && !shop?.address) issues.push('No street address');
    else if ((shop?.presence ?? 'storefront') === 'storefront' && (!shop?.city || !shop?.postcode)) issues.push('Address has no city or postcode');
    if (shop?.independent === false) { issues.push('Marked as not independent'); status = 'not-fit'; }
    const text = `${shop?.name ?? ''} ${shop?.kind ?? ''}`;
    for (const [re, why] of NOT_FIT) if (re.test(text)) { issues.push(why); if (status === 'ready') status = 'not-fit'; }
    const key = norm(shop?.name ?? '');
    const site = siteKey(shop?.website);
    const dupe = existing.find((e) => (key && norm(e.name) === key) || (shop?.address && e.address && normAddress(e.address) === normAddress(shop.address)) || (site && siteKey(e.website) === site));
    if (dupe) { duplicateOf = dupe.name; issues.push(`Possible duplicate of ${dupe.name}`); if (status === 'ready') status = 'duplicate'; }
    else if (key && seen.has(key)) { issues.push('Listed twice in the import'); if (status === 'ready') status = 'duplicate'; }
    seen.add(key);
    if (shop?.confidence === 'low') issues.push('Low confidence');
    return { shop, index, status, issues, duplicateOf };
  });
}
