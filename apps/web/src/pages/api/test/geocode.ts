// A stand-in geocoder for the browser tests, answering like Nominatim's /search. Exists only with MAIL_DRIVER=outbox,
// which a real instance never sets. Addresses mentioning a sample neighborhood (or another name for it) land inside it; others aren't found.
import type { APIRoute } from 'astro';
import { neighborhoods } from '@browse-local/db';
import { sql } from 'drizzle-orm';
import { getDb } from '../../../lib/db.ts';

export const GET: APIRoute = async ({ url }) => {
  if (process.env.MAIL_DRIVER !== 'outbox') return new Response('Not found', { status: 404 });
  const q = (url.searchParams.get('q') ?? '').toLowerCase();
  const rows = await getDb()!
    .select({
      name: neighborhoods.name,
      aliases: neighborhoods.aliases,
      lat: sql<number>`ST_Y(ST_PointOnSurface(${neighborhoods.boundary}))`,
      lon: sql<number>`ST_X(ST_PointOnSurface(${neighborhoods.boundary}))`,
    })
    .from(neighborhoods)
    .where(sql`${neighborhoods.boundary} IS NOT NULL`);
  const hit = rows.find((r) => [r.name, ...r.aliases].some((n) => q.includes(n.toLowerCase())));
  return new Response(JSON.stringify(hit ? [{ lat: String(hit.lat), lon: String(hit.lon) }] : []), {
    headers: { 'content-type': 'application/json' },
  });
};
