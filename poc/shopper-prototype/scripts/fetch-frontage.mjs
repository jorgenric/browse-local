// For each shop, finds the point on its own street (from its address) closest to the shop:
// where you'd stand on the sidewalk to see the storefront. Street View uses this point to pick a
// panorama on the right street, instead of one in an alley or a side street behind the shop.
// Street centerlines come from OpenStreetMap (ODbL). Writes src/data/frontage.json.
// Usage: node scripts/fetch-frontage.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const UA = 'browse-local-poc/0.1 (community shop-local prototype)';
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fixes = { 'osm-way-368982319': 'Southeast Stark Street', 'osm-node-4048612606': 'Northeast Sandy Boulevard' };
const shops = JSON.parse(readFileSync(here('../src/data/shops.json'), 'utf8')).shops
  .filter((s) => s.fit !== 'out' && s.name)
  .map((s) => ({ ...s, streetName: fixes[s.id] ?? s.address?.replace(/^\d+[A-Z]?\s+/, '') ?? null }))
  .filter((s) => s.streetName);

const names = [...new Set(shops.map((s) => s.streetName))];
const lats = shops.map((s) => s.lat), lons = shops.map((s) => s.lon);
const bbox = [Math.min(...lats) - 0.005, Math.min(...lons) - 0.005, Math.max(...lats) + 0.005, Math.max(...lons) + 0.005].map((v) => v.toFixed(4)).join(',');
const esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const query = `[out:json][timeout:90];way[highway][name~"^(${names.map(esc).join('|')})$"](${bbox});out geom tags;`;

let data;
for (let attempt = 0; attempt < 5 && !data; attempt++) {
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(ep, { method: 'POST', headers: { 'User-Agent': UA }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(100_000) });
      const json = JSON.parse(await res.text());
      if (Array.isArray(json.elements)) { data = json; console.log(`${json.elements.length} street segments from ${ep}`); break; }
    } catch (e) { console.log(`${ep} failed: ${e.message.slice(0, 60)}`); }
  }
  if (!data) await sleep(10_000 * 2 ** attempt);
}
if (!data) throw new Error('Overpass unavailable');

const byName = new Map();
for (const w of data.elements) {
  if (!w.geometry) continue;
  if (!byName.has(w.tags.name)) byName.set(w.tags.name, []);
  byName.get(w.tags.name).push(w.geometry.map((g) => [g.lat, g.lon]));
}

// Nearest point on a polyline, in a local flat projection (fine at street scale).
function nearestOn(lines, lat, lon) {
  const k = Math.cos((lat * Math.PI) / 180);
  let best = null, bestD = Infinity;
  for (const line of lines) for (let i = 0; i < line.length - 1; i++) {
    const [ay, ax] = line[i], [by, bx] = line[i + 1];
    const px = (lon - ax) * k, py = lat - ay, vx = (bx - ax) * k, vy = by - ay;
    const t = Math.max(0, Math.min(1, (px * vx + py * vy) / (vx * vx + vy * vy || 1)));
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    const d = Math.hypot((lon - x) * k, lat - y) * 111000;
    if (d < bestD) { bestD = d; best = [+y.toFixed(6), +x.toFixed(6)]; }
  }
  return { point: best, metres: Math.round(bestD) };
}

const frontage = {};
let far = 0;
for (const s of shops) {
  const lines = byName.get(s.streetName);
  if (!lines) continue;
  const { point, metres } = nearestOn(lines, s.lat, s.lon);
  if (metres > 150) { far++; continue; } // address street isn't actually next to the mapped point
  frontage[s.id] = { point, metres, street: s.streetName };
}
writeFileSync(here('../src/data/frontage.json'), JSON.stringify({ source: 'OpenStreetMap street centerlines (ODbL)', builtAt: new Date().toISOString(), frontage }, null, 2));
console.log(`Frontage points for ${Object.keys(frontage).length} of ${shops.length} shops (${far} skipped as too far from their street)`);
