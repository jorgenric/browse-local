// Building the search index (server side, at build time) and folding in pages owners published in
// this browser (client side). Shared by the search page and the "Find a shop" section on region pages.
import type { Shop } from './data';
import { corridorFor, hoodBySlug } from './data';
import { CHIPS } from './chips';
import { KIND, HINTS, exampleWords, type IndexEntry } from './search';

const squash = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
const sameName = (label: string, name: string) => { const a = squash(label), b = squash(name); return !!a && (a === b || b.includes(a) && a.length > 3 || a.includes(b)); };
export function buildIndex(list: Shop[]): IndexEntry[] {
  return list.map((s) => ({
    slug: s.slug, name: s.name, chip: s.chip, chipLabel: CHIPS[s.chip]?.label ?? s.chip, osm: s.osmValue,
    chipBases: [CHIPS[s.chip]?.base ?? s.chip], catWords: exampleWords(CHIPS[s.chip]?.carries),
    kind: KIND[s.osmValue] ?? `${(CHIPS[s.chip]?.label ?? 'local').toLowerCase()} shop`,
    hood: s.neighborhood, hoodSlug: s.hoodSlug, areaSlug: hoodBySlug.get(s.hoodSlug)?.areaSlug, corridor: corridorFor(s)?.slug ?? null,
    // Website menu labels, minus any that are just the shop's own name (a name isn't evidence of stock).
    site: s.carries.filter((c) => !sameName(c, s.name)), known: s.sample?.knownFor ?? [], unexpected: s.sample?.unexpected ?? [],
    shelf: s.sample?.shelf.flatMap((i) => [i.title, i.caption]) ?? [], tagline: s.sample?.tagline ?? '',
    more: s.sample?.moreItems ?? [],
    hints: HINTS[s.slug] ?? [],
  }));
}
