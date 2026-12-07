// Simplified neighborhood boundaries for the browser (coordinates rounded to about a meter), loaded only when
// someone enters a shop address, to suggest which neighborhood it's in (src/lib/geocode.ts). Neighborhoods
// without a boundary are left out; boundaries are optional (decision 0018).
import { hoods, COMMUNITY } from '../lib/data';

const round = (c: any): any => (typeof c[0] === 'number' ? [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5] : c.map(round));
export function GET() {
  const list = hoods.filter((h) => h.geometry).map((h) => ({ slug: h.slug, name: h.name, geometry: { type: h.geometry!.type, coordinates: round(h.geometry!.coordinates) } }));
  return new Response(JSON.stringify({ community: COMMUNITY, neighborhoods: list }), { headers: { 'Content-Type': 'application/json' } });
}
