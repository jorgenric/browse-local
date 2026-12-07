// The sitemap (B-26): every place and listed shop page.
import type { APIRoute } from 'astro';
import { getPlaces } from '../lib/places.ts';
import { siteOrigin } from '../lib/site.ts';
import { urls } from '../lib/urls.ts';

export const GET: APIRoute = async ({ url }) => {
  const origin = siteOrigin(url);
  const places = await getPlaces();
  const paths = new Set<string>(['/', '/search/']);
  if (places) {
    const u = urls(places);
    for (const d of places.districts)
      if (d.named && d.shops.length && places.shows('district')) paths.add(u.district(d.slug));
    for (const h of places.hoods) if (h.shops.length && places.shows('neighborhood')) paths.add(u.hood(h.slug));
    for (const b of places.blocks) paths.add(u.block(b.slug));
    for (const s of places.shops) paths.add(u.shop(s.slug));
  }
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...paths].map((p) => `  <url><loc>${esc(origin + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(body, {
    headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=300, s-maxage=3600' },
  });
};
