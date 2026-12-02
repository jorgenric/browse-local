// Imports browse-local-seed/1 files into src/data/added-shops.json the way the admin page does (Content › Seed
// with an LLM, then the Shop fixes export), for seed files made by the pipeline in ../parkrose-seed-data rather
// than an LLM. Same parsing and screening (src/lib/llm-seed.ts): only shops screened "ready" with two or more
// sources are added, as listed shops. Neighborhood names resolve through src/data/neighborhoods.json, aliases
// included, so a file can use the city's official names.
// --other-locations also takes "possible duplicates" that only share a name with a listed shop and sit at a
// different address: another location of a small local shop (five or fewer locations is still independent).
// Usage: node scripts/import-seed.mjs [--dry] [--other-locations] <seed.json>...
import { readFileSync, writeFileSync } from 'node:fs';
import { parseSeed, screenShops, normAddress } from '../src/lib/llm-seed.ts';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const otherLocations = args.includes('--other-locations');
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('Usage: node scripts/import-seed.mjs [--dry] <seed.json>...'); process.exit(1); }

const here = (p) => new URL(p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(here(p), 'utf8'));
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

const base = read('../src/data/shops.json').shops;
const addedFile = read('../src/data/added-shops.json');
const added = addedFile.shops;
const region = read('../src/data/neighborhoods.json');

// Neighborhood name or alias → the community's slug for it.
const hoodSlug = new Map();
for (const sec of region.sections) for (const h of sec.neighborhoods) {
  const name = typeof h === 'string' ? h : h.name;
  for (const n of [name, ...(typeof h === 'string' ? [] : h.aliases ?? [])]) hoodSlug.set(slugify(n), slugify(name));
}
const knownHoods = region.sections.flatMap((s) => s.neighborhoods.flatMap((h) => (typeof h === 'string' ? [h] : [h.name, ...(h.aliases ?? [])])));
const existing = [
  ...base.filter((s) => s.fit !== 'out' && s.name).map((s) => ({ name: s.name, address: s.address ?? null, website: s.website ?? null })),
  ...added.map((a) => ({ name: a.name, address: a.number && a.street ? `${a.number} ${a.street}` : null, website: a.website || null })),
];
const taken = new Set([...base.map((s) => s.slug).filter(Boolean), ...added.map((a) => a.slug)]);

const out = [];
for (const f of files) {
  const { file, errors } = parseSeed(readFileSync(f, 'utf8'));
  if (!file) { console.error(`${f}: ${errors.join('; ')}`); process.exit(1); }
  const screened = screenShops(file, knownHoods, [...existing, ...out.map((a) => ({ name: a.name, address: a.number ? `${a.number} ${a.street}` : null, website: a.website || null }))]);
  const count = (st) => screened.filter((x) => x.status === st).length;
  const addresses = new Set([...existing, ...out.map((a) => ({ address: a.number ? `${a.number} ${a.street}` : null }))].map((e) => e.address && normAddress(e.address)).filter(Boolean));
  const anotherLocation = (x) => otherLocations && x.status === 'duplicate' && x.duplicateOf && x.shop.address && !addresses.has(normAddress(x.shop.address)) && !x.issues.includes('Listed twice in the import');
  const take = screened.filter((x) => (x.status === 'ready' || anotherLocation(x)) && (x.shop.sources?.length ?? 0) >= 2);
  for (const x of take.filter(anotherLocation)) console.log(`  Another location of ${x.duplicateOf}: ${x.shop.name}, ${x.shop.address}`);
  console.log(`${f}: ${file.shops.length} shops · ready ${count('ready')} (${take.length} with 2+ sources) · duplicates ${count('duplicate')} · not a fit ${count('not-fit')} · missing details ${count('incomplete')}`);
  const unknown = [...new Set(file.shops.map((s) => s.neighborhood).filter((n) => !hoodSlug.has(slugify(n ?? ''))))];
  if (unknown.length) console.log(`  Not in neighborhoods.json yet: ${unknown.join(', ')}`);
  for (const { shop } of take) {
    const hs = hoodSlug.get(slugify(shop.neighborhood)) ?? slugify(shop.neighborhood);
    const m = shop.address?.match(/^(\d+)[A-Z]?\s+(.+)$/);
    let slug = slugify(shop.name);
    if (taken.has(slug)) slug = `${slug}-${hs}`;
    taken.add(slug);
    out.push(Object.fromEntries(Object.entries({
      slug, name: shop.name, source: 'import', presence: shop.presence ?? 'storefront',
      number: m ? Number(m[1]) : null, street: m ? m[2] : null, place: m ? '' : (shop.address ?? shop.place ?? ''),
      city: shop.city, region: shop.region, postcode: shop.postcode, hours: shop.hours, kind: shop.kind,
      hoodSlug: hs, chip: shop.category, phone: shop.phone ?? '', website: shop.website ?? '',
      lat: shop.lat, lon: shop.lon, claimed: false,
    }).filter(([, v]) => v !== undefined)));
  }
}
console.log(`${out.length} shops to add${dry ? ' (dry run: nothing written)' : ''}`);
if (!dry && out.length) {
  addedFile.shops = [...added, ...out];
  writeFileSync(here('../src/data/added-shops.json'), JSON.stringify(addedFile, null, 2) + '\n');
  console.log(`Wrote src/data/added-shops.json (${addedFile.shops.length} shops)`);
}
