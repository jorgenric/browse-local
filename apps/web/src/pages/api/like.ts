// "Like this store" (decision 0028): counted at once, never confirmed, never shown. One like per device per shop: the
// browser keeps a random id, and the database stores only its salted hash. Rate-limited per network (B-28).
import type { APIRoute } from 'astro';
import { likes, shops } from '@browse-local/db';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../lib/db.ts';
import { saltedHash } from '../../lib/hashing.ts';
import { allow } from '../../lib/rate-limit.ts';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = (await request.json().catch(() => ({}))) as { slug?: string; device?: string };
  const db = getDb();
  if (!db || !body.slug || !body.device || !/^[a-z0-9-]{8,64}$/i.test(body.device))
    return new Response('Bad request', { status: 400 });
  if (!(await allow('likesPerNetwork', clientAddress))) return new Response('Too many', { status: 429 });
  const [shop] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(and(eq(shops.slug, body.slug), eq(shops.reviewStatus, 'listed')))
    .limit(1);
  if (!shop) return new Response('Not found', { status: 404 });
  await db
    .insert(likes)
    .values({ shopId: shop.id, deviceHash: saltedHash(body.device) })
    .onConflictDoNothing();
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
};
