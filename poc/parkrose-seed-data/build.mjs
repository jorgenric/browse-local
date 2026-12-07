// Turns data/raw/ into seed files for look-and-feel prototypes.
//   1. Places each OSM shop in a study-area neighborhood (point in polygon).
//   2. Sorts it into a fit tier with rules.mjs, then applies hand corrections from overrides.json.
//   3. Fills gaps with facts from the shop's own website (data/enrichment.json, from enrich.mjs).
// Usage: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { STUDY_AREA, inStudyArea, ringOf } from './study-area.mjs';
import { classify, chipFor } from './rules.mjs';

const here = (p) => new URL(p, import.meta.url);
const DATA = here('./data/');
mkdirSync(DATA, { recursive: true });
const readJson = (u, fallback) => (existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : fallback);

// ---- Geometry --------------------------------------------------------------
const inRing = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inPolygon = (pt, rings) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h));
const inFeature = (pt, f) => f.geometry.type === 'Polygon'
  ? inPolygon(pt, f.geometry.coordinates)
  : f.geometry.coordinates.some((p) => inPolygon(pt, p));

const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/'S\b/g, "'s");
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s/-]/g, '').trim().replace(/[\s_/]+/g, '-');

// ---- Inputs ----------------------------------------------------------------
const hoods = readJson(here('./data/raw/portland-neighborhoods.geojson')).features.filter((f) => inStudyArea(f.properties.NAME));
const osm = readJson(here('./data/raw/osm-shops.json'));
const overrides = readJson(here('./overrides.json'), {});
const enrichment = readJson(here('./data/enrichment.json'), { shops: {} }).shops;

// Single neighborhoods win over shared-area polygons when a point falls in both.
hoods.sort((a, b) => a.properties.NAME.includes('/') - b.properties.NAME.includes('/'));

// ---- Build -----------------------------------------------------------------
const shops = [];
for (const el of osm.elements) {
  const t = el.tags || {};
  const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
  if (lon == null) continue;
  const hood = hoods.find((f) => inFeature([lon, lat], f));
  if (!hood) continue; // inside the bounding box but outside the study area
  const id = `osm-${el.type}-${el.id}`;
  const override = overrides[id];
  if (override?.drop) continue;
  let { fit, reason, chain } = classify(t);
  if (override?.fit) { fit = override.fit; reason = `${override.reason} (manual)`; }

  const hoodName = hood.properties.NAME;
  const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
  const web = enrichment[id] || {};
  const sources = {};
  const pick = (field, osmValue, webValue) => {
    if (osmValue) { sources[field] = 'osm'; return osmValue; }
    if (webValue) { sources[field] = 'website'; return webValue; }
    return null;
  };

  shops.push({
    id,
    name: t.name || null,
    slug: t.name ? slugify(t.name) : null,
    fit,
    fitReason: reason,
    chain,
    category: t.shop ? `shop=${t.shop}` : t.craft ? `craft=${t.craft}` : 'amenity=marketplace',
    chip: t.amenity === 'marketplace' ? 'food' : chipFor(t.shop?.split(';')[0].trim(), t.craft),
    presence: t.amenity === 'marketplace' ? 'market' : 'storefront',
    neighborhood: titleCase(hoodName.split('/')[0]),
    sharedArea: hoodName.includes('/') ? titleCase(hoodName) : null,
    ring: ringOf(hoodName.split('/')[0]),
    address: pick('address', street, web.address),
    postcode: t['addr:postcode'] || null,
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    openingHours: pick('openingHours', t.opening_hours, web.openingHours),
    hoursText: t.opening_hours || web.openingHours ? null : web.hoursText || null, // hours as written on the site, for a person to check
    hoursCheckDate: t['check_date:opening_hours'] || t.check_date || null,
    phone: pick('phone', t.phone || t['contact:phone'], web.phone),
    website: web.compromised ? null
      : (t.website || t['contact:website']) ? pick('website', t.website || t['contact:website'])
      : override?.website ? ((sources.website = 'search'), override.website) : null,
    websiteWarning: web.compromised ? 'The website listed in OSM appears to be hijacked by spam' : null,
    social: web.social || [],
    carries: web.carries || [],
    description: t.description || null,
    wheelchair: t.wheelchair || null,
    sources,
    websiteCheckedAt: web.fetchedAt || null,
    osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
  });
}
// Drop duplicates: the same name mapped more than once within 150 m (e.g. a point and a building outline).
// The record with more filled-in facts wins.
const filled = (s) => ['address', 'openingHours', 'phone', 'website'].filter((k) => s[k]).length;
const metres = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111000;
const norm = (n) => n?.toLowerCase().replace(/[^a-z0-9]/g, '');
const duplicates = new Set();
for (const a of shops) for (const b of shops) {
  if (a === b || !a.name || duplicates.has(a.id) || duplicates.has(b.id)) continue;
  if (norm(a.name) === norm(b.name) && metres(a, b) < 150) duplicates.add(filled(a) >= filled(b) ? b.id : a.id);
}
shops.splice(0, shops.length, ...shops.filter((s) => !duplicates.has(s.id)));
if (duplicates.size) console.log(`Dropped ${duplicates.size} duplicates`);

const order = { core: 0, review: 1, out: 2 };
shops.sort((a, b) => order[a.fit] - order[b.fit] || a.ring - b.ring || a.neighborhood.localeCompare(b.neighborhood) || (a.name || '').localeCompare(b.name || ''));

const attribution = 'Shop data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). Neighborhood boundaries: City of Portland, PortlandMaps. Some hours, phone numbers and product categories come from shops\' own websites (facts only).';
const meta = { builtAt: new Date().toISOString(), attribution, studyArea: STUDY_AREA.map(titleCase) };

writeFileSync(here('./data/shops.json'), JSON.stringify({ ...meta, shops }, null, 2));
writeFileSync(here('./data/shops.geojson'), JSON.stringify({
  type: 'FeatureCollection', ...meta,
  features: shops.map((s) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: s })),
}));
writeFileSync(here('./data/neighborhoods.geojson'), JSON.stringify({
  type: 'FeatureCollection', attribution,
  features: hoods.map((f) => ({
    ...f,
    properties: {
      name: titleCase(f.properties.NAME), slug: slugify(f.properties.NAME), coalition: f.properties.COALIT,
      ring: f.properties.NAME.includes('/') ? null : ringOf(f.properties.NAME), sharedArea: f.properties.NAME.includes('/'),
    },
  })),
}));
const csvCols = ['fit', 'name', 'category', 'chip', 'neighborhood', 'ring', 'address', 'openingHours', 'phone', 'website', 'carries', 'chain', 'fitReason', 'osmUrl'];
const esc = (v) => { const s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
writeFileSync(here('./data/shops.csv'), [csvCols.join(','), ...shops.map((s) => csvCols.map((c) => esc(s[c])).join(','))].join('\n') + '\n');

// ---- Summary ---------------------------------------------------------------
const count = (list, k) => list.reduce((m, s) => ((m[s[k]] = (m[s[k]] || 0) + 1), m), {});
const fitting = shops.filter((s) => s.fit !== 'out');
console.log(`${shops.length} places in the study area`);
console.log('By fit:', count(shops, 'fit'));
console.log('Core + review by ring:', count(fitting, 'ring'));
console.log('Core + review by neighborhood:', count(fitting, 'neighborhood'));
const pct = (k) => Math.round((100 * fitting.filter((s) => (Array.isArray(s[k]) ? s[k].length : s[k])).length) / (fitting.length || 1));
fitting.forEach((s) => { s.anyHours = s.openingHours || s.hoursText; });
console.log(`Core + review: ${fitting.length}. Has hours ${pct('anyHours')}%, phone ${pct('phone')}%, website ${pct('website')}%, address ${pct('address')}%, carries ${pct('carries')}%`);
