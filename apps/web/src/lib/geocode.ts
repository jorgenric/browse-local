// Placing a storefront address (decision 0022): one lookup per finished address to get a map point, then the
// community's neighborhood boundary that contains it. The geocoder is replaceable: any Nominatim-compatible /search
// service (a self-hosted Nominatim or Photon, or the city's own service behind an adapter) set by GEOCODER_URL. Without
// one, nothing is looked up and people pick the neighborhood from the list. Studio and home addresses are never sent.
import { neighborhoods, setting } from '@browse-local/db';
import { sql } from 'drizzle-orm';
import { getDb } from './db.ts';
import { getSettings } from './settings.ts';

export interface Located {
  lat: number;
  lon: number;
  neighborhood: { id: string; name: string } | null;
}

const cache = new Map<string, { lat: number; lon: number } | null>();
let last = 0;

/** At most one request a second to the geocoder, and each address only once per process. */
async function geocode(address: string): Promise<{ lat: number; lon: number } | null> {
  const base = setting('GEOCODER_URL');
  if (!base) return null;
  const s = await getSettings();
  const q = [address, s.communityName, s.region].filter(Boolean).join(', ');
  if (cache.has(q)) return cache.get(q)!;
  const wait = last + 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  let point: { lat: number; lon: number } | null = null;
  try {
    const url = new URL(base);
    url.searchParams.set('q', q);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '1');
    const res = await fetch(url, {
      headers: { 'user-agent': 'browse-local (self-hosted directory)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`geocoder answered ${res.status} for an address lookup`);
    const [hit] = res.ok ? ((await res.json()) as Array<{ lat: string; lon: string }>) : [];
    if (hit && Number.isFinite(Number(hit.lat)) && Number.isFinite(Number(hit.lon)))
      point = { lat: Number(hit.lat), lon: Number(hit.lon) };
  } catch (e) {
    console.error('geocoder lookup failed:', e);
    point = null;
  }
  cache.set(q, point);
  return point;
}

export async function neighborhoodAt(lat: number, lon: number): Promise<{ id: string; name: string } | null> {
  const db = getDb();
  if (!db) return null;
  const [row] = await db
    .select({ id: neighborhoods.id, name: neighborhoods.name })
    .from(neighborhoods)
    .where(
      sql`${neighborhoods.boundary} IS NOT NULL AND ST_Contains(${neighborhoods.boundary}, ST_SetSRID(ST_MakePoint(${lon}::double precision, ${lat}::double precision), 4326))`,
    )
    .limit(1);
  return row ?? null;
}

/** A point inside a neighborhood, for sellers without a public address (decision 0022). */
export async function neighborhoodPoint(id: string): Promise<{ lat: number; lon: number } | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.execute<{ lat: number; lon: number }>(
    sql`SELECT ST_Y(p) AS lat, ST_X(p) AS lon FROM (SELECT ST_PointOnSurface(boundary) AS p FROM neighborhoods WHERE id = ${id} AND boundary IS NOT NULL) x`,
  );
  const r = rows[0];
  return r ? { lat: Number(r.lat), lon: Number(r.lon) } : null;
}

export async function locate(address: string): Promise<Located | null> {
  const clean = address.trim().replace(/\s+/g, ' ').slice(0, 200);
  if (clean.length < 4) return null;
  const point = await geocode(clean);
  if (!point) return null;
  return { ...point, neighborhood: await neighborhoodAt(point.lat, point.lon) };
}

/** "412 Harbor St" as a house number and street; anything else is kept as a place description. */
export function splitAddress(address: string): { streetNumber: number | null; street: string | null } {
  const m = /^\s*(\d{1,6})[a-z]?\s+(.{2,100}?)\s*$/i.exec(address);
  return m ? { streetNumber: Number(m[1]), street: m[2]!.replace(/\s+/g, ' ') } : { streetNumber: null, street: null };
}
