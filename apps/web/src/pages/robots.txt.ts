import type { APIRoute } from 'astro';
import { siteOrigin } from '../lib/site.ts';

export const GET: APIRoute = ({ url }) =>
  new Response(`User-agent: *\nDisallow: /api/\nSitemap: ${siteOrigin(url)}/sitemap.xml\n`, {
    headers: { 'content-type': 'text/plain' },
  });
