// Client side: make pages published in the storefront builder (this browser) searchable,
// including their categories and accessibility details.
import { publishedSlugs, loadDraft, parseMoreItems } from './builder-store';
import { CHIPS } from './chips';
import { osmForChip, exampleWords, type IndexEntry } from './search';

export function mergeOwnerDrafts(index: IndexEntry[]) {
  const list = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  for (const slug of publishedSlugs()) {
    const d = loadDraft(slug); const e = index.find((x) => x.slug === slug);
    if (!d?.published || !e) continue;
    e.known = list(d.knownFor); e.unexpected = list(d.unexpected); e.tagline = d.tagline;
    e.shelf = d.shelf.flatMap((i) => [i.title, i.caption]).filter(Boolean);
    e.more = parseMoreItems(d.moreItems ?? '').items;
    if (d.chips.length) {
      e.chipLabel = d.chips.map((c) => CHIPS[c]?.label ?? c).join(' ');
      e.chip = d.chips[0];
      // Every category the owner picked counts: its kind (or its base category's) and its examples (decision 0027).
      e.extraOsm = d.chips.map((c) => osmForChip(c, CHIPS[c]?.base)).filter((x): x is string => !!x);
      e.chipBases = d.chips.map((c) => CHIPS[c]?.base ?? c);
      e.catWords = d.chips.flatMap((c) => exampleWords(CHIPS[c]?.carries));
    }
    const a = d.a11y;
    if (a?.entranceSteps === '0' || a?.altEntrance) e.hints = [...e.hints, 'step-free entrance', 'wheelchair accessible', 'no steps'];
    if (a?.doorType === 'automatic' || a?.doorType === 'button') e.hints = [...e.hints, 'automatic door'];
    if (a?.restroom === 'accessible') e.hints = [...e.hints, 'accessible restroom'];
    if (a?.quietHours || a?.music === 'none') e.hints = [...e.hints, 'quiet', 'sensory friendly'];
    if (a?.scents === 'none') e.hints = [...e.hints, 'fragrance-free', 'fragrance free', 'scent-free', 'unscented'];
    if (a?.fittingRoom === 'accessible') e.hints = [...e.hints, 'accessible fitting room'];
  }
  return index;
}
