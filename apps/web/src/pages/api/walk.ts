// The street view's data (B-21): GET /api/walk?scope=hood:<slug> | district:<slug> | block:<slug> | city.
// Cached briefly by browsers and longer at the CDN (decision 0031).
import type { APIRoute } from 'astro';
import { t } from '../../i18n/index.ts';
import { getPlaces } from '../../lib/places.ts';
import { buildWalk, parseScope } from '../../lib/walk.ts';

export const GET: APIRoute = async ({ url }) => {
  const scope = parseScope(url.searchParams.get('scope'));
  const places = await getPlaces();
  const walk =
    places && scope
      ? buildWalk(places, scope, {
          all: (place) => t('walk.all', { place }),
          elsewhere: t('walk.elsewhere'),
          noAddress: t('shop.noAddress'),
        })
      : null;
  if (!walk)
    return new Response(JSON.stringify({ error: 'not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });
  return new Response(JSON.stringify(walk), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60, s-maxage=300' },
  });
};
