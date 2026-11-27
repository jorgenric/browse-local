// Lists Portland neighborhoods that share a boundary with any neighborhood in a given set.
// Usage: node adjacent.mjs "PARKROSE" "SUMNER" ...   (defaults to the current STUDY_AREA)
// Neighborhoods "share a boundary" when more than two of their boundary points lie within 40 m of each other.
import { readFileSync } from 'node:fs';
import { STUDY_AREA } from './study-area.mjs';

const gj = JSON.parse(readFileSync(new URL('./data/raw/portland-neighborhoods.geojson', import.meta.url), 'utf8'));
const base = process.argv.length > 2 ? process.argv.slice(2) : STUDY_AREA;
const pts = (f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat()).flat();
const cosLat = Math.cos((45.55 * Math.PI) / 180);
const near = (a, b) => Math.hypot((a[0] - b[0]) * cosLat, a[1] - b[1]) * 111000 < 40;

const basePts = gj.features.filter((f) => base.includes(f.properties.NAME)).flatMap(pts);
const result = [];
for (const f of gj.features) {
  const name = f.properties.NAME;
  if (base.includes(name) || name.includes('/')) continue; // skip the base set and shared-area overlays
  const shared = pts(f).filter((q) => basePts.some((t) => near(q, t))).length;
  if (shared > 2) result.push(name);
}
console.log(result.sort().join('\n'));
