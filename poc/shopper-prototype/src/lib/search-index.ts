// Building the search index (server side, at build time) and folding in pages owners published in
// this browser (client side). Shared by the search page and the "Find a shop" section on region pages.
import type { Shop } from './data';
import { corridorFor, hoodBySlug } from './data';
import { CHIPS } from './chips';
import { KIND, HINTS, CHIP_OSM, type IndexEntry } from './search';

export function buildIndex(list: Shop[]): IndexEntry[] {
  return list.map((s) => ({
    slug: s.slug, name: s.name, chip: s.chip, chipLabel: CHIPS[s.chip].label, osm: s.osmValue,
    kind: KIND[s.osmValue] ?? `${CHIPS[s.chip].label.toLowerCase()} shop`,
    hood: s.neighborhood, hoodSlug: s.hoodSlug, areaSlug: hoodBySlug.get(s.hoodSlug)?.areaSlug, corridor: corridorFor(s)?.slug ?? null,
    site: s.carries, known: s.sample?.knownFor ?? [], unexpected: s.sample?.unexpected ?? [],
    shelf: s.sample?.shelf.flatMap((i) => [i.title, i.caption]) ?? [], tagline: s.sample?.tagline ?? '',
    more: s.sample?.moreItems ?? [],
    hints: HINTS[s.slug] ?? [],
  }));
}
