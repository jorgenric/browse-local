// Writes shops from this pipeline as browse-local-seed/1 files (decision 0020), for import on the admin page
// (Content › Seed with an LLM). Useful when the research was done with these scripts rather than an LLM:
// the same format, the same screening, the same "unconfirmed until checked" rules.
//   Sources: each shop's OpenStreetMap entry, plus its own website when enrich.mjs reached it.
//   Confidence: high with both sources; medium with one; low when the rules flagged it for review.
// Usage: node to-seed-file.mjs <ring> <out-dir>   (one file per district, e.g. node to-seed-file.mjs 4 ../shopper-prototype/seeds)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { KIND } from '../shopper-prototype/src/lib/search.ts';

const [ring, outDir] = [Number(process.argv[2]), process.argv[3]];
if (!outDir) { console.error('Usage: node to-seed-file.mjs <ring> <out-dir>'); process.exit(1); }
const here = (p) => new URL(p, import.meta.url);
const shops = JSON.parse(readFileSync(here('./data/shops.json'), 'utf8')).shops;
const enrichment = JSON.parse(readFileSync(here('./data/enrichment.json'), 'utf8')).shops;
const hoods = JSON.parse(readFileSync(here('./data/neighborhoods.geojson'), 'utf8')).features;
const DISTRICT = { EPCO: 'East Portland', CNN: 'Central Northeast', SEUL: 'Southeast', NECN: 'Northeast', NPNS: 'North', NWNW: 'Northwest & Downtown', SWNI: 'Southwest', SWCS: 'Southwest' };
// Kinds the prototype leaves out of browsing, and the "doesn't fit" list: not sent for import.
const SKIP = /shop=(convenience|tobacco|e-cigarette|alcohol|erotic|tyres|mall|optician|mobile_industrial_equipment)\b/;
const BOUNDARIES = 'https://www.portlandmaps.com/arcgis/rest/services/Public/Boundaries/MapServer/1';
// Per ring: the file name prefix, and a plain district name where the ring covers only part of a coalition
// (ring 5 is downtown: three of Neighbors West/Northwest's neighborhoods).
// Ring 6 is the rest of the west side, so Neighbors West/Northwest there is just "Northwest".
const RING_FILE = { 4: 'inner-east', 5: 'downtown', 6: 'west' };
const RING_DISTRICT = { 5: 'Downtown', 6: { NWNW: 'Northwest' } };

const inRing = hoods.filter((f) => f.properties.ring === ring && !f.properties.sharedArea);
const byDistrict = new Map();
for (const f of inRing) {
  const r = RING_DISTRICT[ring];
  const d = (typeof r === 'string' ? r : r?.[f.properties.coalition]) ?? DISTRICT[f.properties.coalition] ?? f.properties.coalition;
  if (!byDistrict.has(d)) byDistrict.set(d, []);
  byDistrict.get(d).push(f.properties.name);
}
mkdirSync(outDir, { recursive: true });
for (const [district, names] of byDistrict) {
  const list = shops.filter((s) => s.ring === ring && s.fit !== 'out' && s.name && names.includes(s.neighborhood) && !SKIP.test(s.category));
  const file = {
    format: 'browse-local-seed/1',
    community: { name: 'Portland', region: 'Oregon', notes: `${district} district, ring ${ring} of the seed pipeline. Neighborhoods from the City of Portland's official boundary layer; shops from OpenStreetMap, each checked against its own website where one was listed (facts only).` },
    districts: [{ name: district, source: BOUNDARIES }],
    neighborhoods: names.sort().map((n) => ({ name: n, district, source: BOUNDARIES })),
    shops: list.map((s) => {
      const web = enrichment[s.id];
      const siteOk = s.website && web && /^ok/.test(web.status ?? '');
      const osm = String(s.category).split('=')[1]?.split(';')[0];
      const sources = [s.osmUrl, siteOk ? s.website : null].filter(Boolean);
      const confidence = s.fit === 'review' ? 'low' : sources.length >= 2 ? 'high' : 'medium';
      return Object.fromEntries(Object.entries({
        name: s.name, address: s.address ?? undefined, city: 'Portland', region: 'OR', postcode: s.postcode ?? undefined,
        neighborhood: s.neighborhood, category: s.chip, kind: KIND[osm], presence: 'storefront',
        website: s.website ?? undefined, phone: s.phone ?? undefined, hours: s.openingHours ?? s.hoursText ?? undefined,
        lat: s.lat, lon: s.lon, independent: !s.chain, fit_reason: s.fitReason, sources, confidence,
        notes: [s.fit === 'review' ? `Flagged for review: ${s.fitReason}` : '', s.websiteWarning ?? '', s.website && !siteOk ? 'Website not reached' : ''].filter(Boolean).join('; ') || undefined,
      }).filter(([, v]) => v !== undefined && v !== ''));
    }),
  };
  const out = `${outDir}/${RING_FILE[ring] ?? `ring-${ring}`}-${district.toLowerCase().replace(/[^a-z]+/g, '-')}.json`;
  writeFileSync(out, JSON.stringify(file, null, 2) + '\n');
  console.log(`${out}: ${file.neighborhoods.length} neighborhoods, ${file.shops.length} shops (${file.shops.filter((x) => x.confidence === 'high').length} high, ${file.shops.filter((x) => x.confidence === 'medium').length} medium, ${file.shops.filter((x) => x.confidence === 'low').length} low)`);
}
