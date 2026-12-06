// Address lookup for Add your shop and Suggest a shop (decision 0022): called once when someone finishes typing a
// storefront address. Rate limited per network, never cached by the CDN.
import { setting } from '@browse-local/db';
import type { APIRoute } from 'astro';
import { locate } from '../../lib/geocode.ts';
import { allow } from '../../lib/rate-limit.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export const GET: APIRoute = async ({ url, clientAddress }) => {
  if (!setting('GEOCODER_URL')) return json({ found: false, available: false });
  if (!(await allow('locatePerNetwork', clientAddress))) return json({ found: false, available: true }, 429);
  try {
    const r = await locate(url.searchParams.get('address') ?? '');
    return json(r ? { found: true, available: true, ...r } : { found: false, available: true });
  } catch (e) {
    console.error('locate failed:', e);
    return json({ found: false, available: true }, 500);
  }
};
