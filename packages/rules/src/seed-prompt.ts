// The "Seed with an LLM" prompt (decision 0020), ported from the shopper prototype. It's generated from the instance's
// own categories and the fit guide (fit.ts), so it works for any community with any LLM. The output is a
// browse-local-seed/1 file, screened by seed.ts before anything is saved.
import { CASE_BY_CASE, DOESNT_FIT } from './fit.ts';
import { SEED_FORMAT, type SeedFile } from './seed.ts';

export interface PromptCategory {
  id: string;
  label: string;
  carries: string;
}

export interface PromptOptions {
  community: string;
  region: string;
  area: string;
  known: string;
  categories: PromptCategory[];
}

/** The format, written for the LLM and for people reading the admin page. */
export function formatDoc(categories: PromptCategory[]): string {
  return `{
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
      "address": "Street line, e.g. 120 Main St (omit for studios and home-based sellers)",
      "city": "City or town",
      "region": "State or province",
      "postcode": "Postal code",
      "place": "For market stalls and studios: where shoppers find them, e.g. Saturday market (else omit)",
      "neighborhood": "One of the neighborhood names above",
      "category": "One of: ${categories.map((c) => c.id).join(', ')}",
      "kind": "Plain words for what it is, e.g. yarn shop",
      "presence": "storefront | market | studio",
      "website": "https://... (the shop's own site only; omit if none)",
      "phone": "As published (omit if not found)",
      "hours": "As published, e.g. Tue-Sat 10am-6pm (omit if not found)",
      "lat": 0.0, "lon": 0.0,
      "independent": true,
      "fit_reason": "One line: why it fits",
      "sources": ["https://... where you found it", "https://... a second, independent source"],
      "confidence": "high | medium | low",
      "notes": "Anything uncertain: possibly closed, moved, part of a chain, unsure it fits"
    }
  ]
}`;
}

export function buildSeedPrompt(o: PromptOptions): string {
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
${o.categories.map((c) => `     - ${c.label}: ${c.carries}`).join('\n')}
   - Storefronts, market stalls and studios all count. Nonprofits that are a local route to goods count too (thrift stores, reuse centers, tool libraries, clothing programs).
   - Don't include:
${DOESNT_FIT.map(([t, d]) => `     - ${t}${d ? `: ${d}` : ''}`).join('\n')}
   - If you're unsure whether a shop fits (${CASE_BY_CASE.map((c) => c.toLowerCase()).join(', ')}), include it with confidence "low" and explain in notes.

   Work neighborhood by neighborhood so nothing is skipped. For a large area, return one file per batch of neighborhoods, each in the same format.

3. Facts and sources
   - Record facts only: name, full address (street line, city, state or region, postcode), neighborhood, category, website, phone, published hours. Don't write descriptions or copy text, reviews or photos from any site.
   - Give every shop at least one source link, and two independent sources where you can (for example, OpenStreetMap and the shop's own website). Sources that fit: OpenStreetMap, official government and open data, the shop's own website, business association and market vendor directories.
   - Don't use Google Maps, Yelp or social media as sources for data; at most use them to notice that a shop exists, then confirm it elsewhere.
   - Never guess an address, phone number, website or hours. Leave a field out if you didn't find it.
   - Check whether each shop seems to be open now (a working website, recent hours or announcements). If it may have closed or moved, say so in notes and set confidence "low".
   - For studios and home-based sellers, never include a home address; use "place" instead.
   - Use the category that best fits from: ${o.categories.map((c) => `${c.id} (${c.carries})`).join('; ')}.

OUTPUT
Return a single JSON document in exactly this format, with no other text before or after it:

${formatDoc(o.categories)}

Use "confidence": "high" only when two independent sources agree that the shop exists at that address and is open.`;
}

/** An example file, offered for download on the admin page. */
export function exampleSeed(categories: PromptCategory[]): SeedFile {
  const cat = (i: number) => categories[i % Math.max(categories.length, 1)]?.id ?? 'other';
  return {
    format: SEED_FORMAT,
    community: {
      name: 'Example Town',
      region: 'Example State',
      notes: 'Neighborhoods from the city planning map; no official districts.',
    },
    districts: [],
    neighborhoods: [
      { name: 'Old Town', source: 'https://example.org/neighborhoods' },
      { name: 'Riverside', source: 'https://example.org/neighborhoods' },
    ],
    shops: [
      {
        name: 'Example Hardware',
        address: '120 Main St',
        city: 'Example Town',
        postcode: '00000',
        neighborhood: 'Old Town',
        category: cat(0),
        kind: 'hardware store',
        presence: 'storefront',
        website: 'https://examplehardware.example',
        hours: 'Mon-Sat 8am-6pm',
        independent: true,
        fit_reason: 'Family-owned hardware store with tools and supplies',
        sources: ['https://www.openstreetmap.org/node/1', 'https://examplehardware.example'],
        confidence: 'high',
      },
      {
        name: 'Riverside Yarn Co-op',
        address: '45 River Rd',
        city: 'Example Town',
        neighborhood: 'Riverside',
        category: cat(1),
        kind: 'yarn shop',
        presence: 'storefront',
        independent: true,
        fit_reason: 'Yarn and knitting supplies',
        sources: ['https://riversideyarn.example'],
        confidence: 'medium',
        notes: 'Only one source found.',
      },
    ],
  };
}
