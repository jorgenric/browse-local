// CDN caching (decision 0031, B-27): public pages are cached briefly in browsers and longer at the CDN, and a change
// clears the pages it affects, following the region tree. Clearing is a webhook (CDN_PURGE_URL, sent the paths as JSON)
// so an instance can use any CDN; the app's own short-lived caches are cleared too.
import { setting } from '@browse-local/db';
import type { Places } from './places.ts';
import { urls } from './urls.ts';

/** Cache-Control for public HTML pages: short in browsers, longer at the CDN, served stale while refreshing. */
export const PAGE_CACHE = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';
export const NOT_FOUND_CACHE = 'public, max-age=30, s-maxage=60';

export type Change = { kind: 'shop'; slug: string } | { kind: 'place' } | { kind: 'settings' };

/** The pages a change affects. A shop: its page and poster, its neighborhood, district and the starting page, and any shopping blocks it's on. */
export function pagesFor(change: Change, places: Places): string[] {
  const u = urls(places);
  const always = ['/', '/search/', '/sitemap.xml', '/api/featured'];
  if (change.kind !== 'shop') return ['/*']; // places and settings touch every page
  const shop = places.shops.find((s) => s.slug === change.slug);
  const out = new Set([...always, u.shop(change.slug), `${u.shop(change.slug)}poster/`]);
  if (shop?.hoodSlug) {
    const hood = places.hoods.find((h) => h.slug === shop.hoodSlug);
    out.add(u.hood(shop.hoodSlug));
    if (hood) out.add(u.district(hood.districtSlug));
  }
  for (const b of places.blocks) if (b.shops.some((s) => s.slug === change.slug)) out.add(u.block(b.slug));
  return [...out];
}

/** Clears the given pages at the CDN (when CDN_PURGE_URL is set) and the app's own caches. Never throws. */
export async function purge(paths: string[], clearLocal: Array<() => void> = []): Promise<void> {
  for (const clear of clearLocal) clear();
  const hook = setting('CDN_PURGE_URL');
  const token = setting('CDN_PURGE_TOKEN');
  if (!hook || !paths.length) return;
  try {
    await fetch(hook, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // The pages' own short cache lifetimes correct a missed clear within minutes (decision 0031).
  }
}
