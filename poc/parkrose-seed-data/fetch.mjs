// Downloads the raw inputs for the Parkrose-area seed data into data/raw/.
//   1. Official Portland neighborhood boundaries (PortlandMaps ArcGIS)
//   2. OpenStreetMap shops, crafts and marketplaces inside the study area's bounding box (Overpass API)
// Usage: node fetch.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { STUDY_AREA, inStudyArea } from './study-area.mjs';

const RAW = new URL('./data/raw/', import.meta.url);
mkdirSync(RAW, { recursive: true });
const UA = 'browse-local-poc/0.1 (community project prototype)';

const BOUNDARIES_URL =
  'https://www.portlandmaps.com/arcgis/rest/services/Public/Boundaries/MapServer/1/query' +
  '?where=1%3D1&outFields=NAME,MAPLABEL,COALIT&returnGeometry=true&outSR=4326&f=geojson';

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBoundaries() {
  const res = await fetch(BOUNDARIES_URL, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Boundaries: HTTP ${res.status}`);
  const all = await res.json();
  writeFileSync(new URL('portland-neighborhoods.geojson', RAW), JSON.stringify(all));
  return all;
}

function bboxOf(features) {
  const pts = features.flatMap((f) =>
    (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat()).flat());
  const [s, w, n, e] = pts.reduce(
    (b, [x, y]) => [Math.min(b[0], y), Math.min(b[1], x), Math.max(b[2], y), Math.max(b[3], x)],
    [90, 180, -90, -180]);
  return [s, w, n, e].map((v) => v.toFixed(4)).join(',');
}

async function fetchOsm(bbox) {
  const query = `[out:json][timeout:90];
(
  nwr["shop"](${bbox});
  nwr["craft"](${bbox});
  nwr["amenity"="marketplace"](${bbox});
);
out center tags;`;
  let wait = 10_000;
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const ep of OVERPASS) {
      try {
        const res = await fetch(ep, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(100_000),
        });
        const text = await res.text();
        const json = JSON.parse(text);
        if (!Array.isArray(json.elements)) throw new Error('no elements');
        writeFileSync(new URL('osm-shops.json', RAW), text);
        console.log(`OSM: ${json.elements.length} elements from ${ep}`);
        return;
      } catch (err) {
        console.log(`OSM: ${ep} failed (${err.message.slice(0, 60)})`);
      }
    }
    console.log(`OSM: waiting ${wait / 1000}s before retrying`);
    await sleep(wait);
    wait *= 2;
  }
  throw new Error('OSM: all Overpass servers failed');
}

const all = await fetchBoundaries();
const area = all.features.filter((f) => inStudyArea(f.properties.NAME));
const missing = STUDY_AREA.filter((n) => !area.some((f) => f.properties.NAME === n));
if (missing.length) throw new Error(`Study-area neighborhoods not found: ${missing.join(', ')}`);
console.log(`Boundaries: ${all.features.length} polygons, ${area.length} in study area (including shared areas)`);
await fetchOsm(bboxOf(area));
