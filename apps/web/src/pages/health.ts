// Health check for the container and the platform (decision 0033). With a database configured, it must be reachable:
// otherwise the answer is 503, so the platform restarts or holds back the instance.
import type { APIRoute } from 'astro';
import { ping } from '@browse-local/db';
import { getDb } from '../lib/db.ts';

export const GET: APIRoute = async () => {
  const db = getDb();
  const database = db ? ((await ping(db)) ? 'ok' : 'unreachable') : 'not configured';
  const ok = database !== 'unreachable';
  return new Response(JSON.stringify({ ok, database }), {
    status: ok ? 200 : 503,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
};
