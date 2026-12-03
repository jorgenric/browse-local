// Page addresses (decision 0035): below the city, so a district is /southeast/, a neighborhood /southeast/montavilla/,
// a shopping block /streets/se-stark-st-7600/ and a shop /shop/<slug>/. A level with no page of its own (decision 0029:
// shoppers start at the broadest level with a real choice) links to the starting page instead.
import type { Places } from './places.ts';

export function urls(p: Places) {
  const district = (slug: string) => (p.shows('district') ? `/${slug}/` : '/');
  const hood = (slug: string) => {
    const h = p.hoods.find((x) => x.slug === slug);
    return h && p.shows('neighborhood') ? `/${h.districtSlug}/${h.slug}/` : '/';
  };
  return {
    home: () => '/',
    district,
    hood,
    block: (slug: string) => `/streets/${slug}/`,
    shop: (slug: string) => `/shop/${slug}/`,
  };
}
