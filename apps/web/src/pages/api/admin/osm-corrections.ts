// The OpenStreetMap corrections list as CSV or JSON (B-48), for admins.
import type { APIRoute } from 'astro';
import { correctionsCsv, osmCorrections } from '@browse-local/db';
import { currentAdmin } from '../../../lib/admin.ts';
import { getDb } from '../../../lib/db.ts';
import { getSettings } from '../../../lib/settings.ts';

export const GET: APIRoute = async ({ cookies, url }) => {
  if (!(await currentAdmin(cookies))) return new Response('Not found', { status: 404 });
  const list = await osmCorrections(getDb()!, { timeZone: (await getSettings()).timeZone });
  const csv = url.searchParams.get('format') === 'csv';
  return new Response(csv ? correctionsCsv(list) : JSON.stringify(list, null, 2), {
    headers: {
      'content-type': csv ? 'text/csv; charset=utf-8' : 'application/json',
      'content-disposition': `attachment; filename="openstreetmap-corrections.${csv ? 'csv' : 'json'}"`,
      'cache-control': 'no-store',
    },
  });
};
