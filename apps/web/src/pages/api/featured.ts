// Featured places' signals (decision 0028): GET /api/featured, optionally ?district=<slug>. The browser scores and picks.
import type { APIRoute } from 'astro';
import { getFeaturedPlaces } from '../../lib/featured.ts';

export const GET: APIRoute = async ({ url }) => {
  const district = url.searchParams.get('district');
  const all = await getFeaturedPlaces();
  const places = district ? all.filter((p) => p.districtSlug === district) : all;
  return new Response(JSON.stringify({ places }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60, s-maxage=300' },
  });
};
