// Serving photos (B-32). Keys never change, so responses are cached for a long time; a photo taken down stops being
// served here and its URLs are cleared from the CDN.
import type { APIRoute } from 'astro';
import { photos } from '@browse-local/db';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../lib/db.ts';
import { PHOTO_WIDTHS } from '../../lib/photos.ts';
import { getStorage } from '../../lib/storage.ts';

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=60' } });

export const GET: APIRoute = async ({ params }) => {
  const m = /^(photos\/[0-9a-f-]{36}\/([0-9a-f-]{36}))-(\d+)\.webp$/.exec(params.key ?? '');
  if (!m || !(PHOTO_WIDTHS as readonly number[]).includes(Number(m[3]))) return NOT_FOUND();
  const db = getDb();
  if (!db) return NOT_FOUND();
  const [photo] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.id, m[2]!), eq(photos.storageKey, m[1]!), eq(photos.status, 'live')));
  if (!photo) return NOT_FOUND();
  const body = await getStorage().get(params.key!);
  if (!body) return NOT_FOUND();
  return new Response(body.slice(), {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'public, max-age=86400, s-maxage=31536000',
      'x-content-type-options': 'nosniff',
    },
  });
};
