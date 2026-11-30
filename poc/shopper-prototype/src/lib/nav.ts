// Where shoppers start browsing (decision 0025). The state is the instance and is never a choice.
// Below it: cities, then districts (optional), then neighborhoods; a featured street can stand alone.
// Starting from the top, any level with a single entry is skipped and becomes context, so shoppers
// start at the broadest page that offers a real choice. Pure, so it can be tested on its own
// (scripts/test-nav.ts).

export type RootLevel = 'instance' | 'city' | 'district' | 'neighborhood' | 'street';

export interface NavTree {
  cities: {
    slug: string;
    // Districts with at least one neighborhood. A city without districts has one unnamed district
    // (named: false) holding all its neighborhoods; it never counts as a level.
    districts: { slug: string; named: boolean; hoods: string[] }[];
  }[];
  // Featured streets. When no neighborhoods are configured at all, a single street is the whole site.
  streets: string[];
}

export interface Root {
  level: RootLevel;
  city?: string;
  district?: string;
  hood?: string;
  street?: string;
  // Whether shoppers see the district level at all (false with no districts or only one).
  showDistricts: boolean;
}

export function browseRoot(t: NavTree): Root {
  const hoodCount = t.cities.reduce((n, c) => n + c.districts.reduce((m, d) => m + d.hoods.length, 0), 0);
  if (hoodCount === 0) {
    if (t.streets.length === 1) return { level: 'street', city: t.cities[0]?.slug, street: t.streets[0], showDistricts: false };
    return { level: t.cities.length > 1 ? 'instance' : 'city', city: t.cities.length === 1 ? t.cities[0].slug : undefined, showDistricts: false };
  }
  const cities = t.cities.filter((c) => c.districts.some((d) => d.hoods.length));
  const named = cities.flatMap((c) => c.districts.filter((d) => d.named && d.hoods.length));
  const showDistricts = named.length > 1;
  if (cities.length > 1) return { level: 'instance', showDistricts };
  const city = cities[0];
  const districts = city.districts.filter((d) => d.hoods.length);
  const hoods = districts.flatMap((d) => d.hoods);
  if (hoods.length === 1) return { level: 'neighborhood', city: city.slug, district: districts[0].slug, hood: hoods[0], showDistricts };
  // One named district holding several neighborhoods: that district's page is the start, with the city as context.
  if (districts.length === 1 && districts[0].named) return { level: 'district', city: city.slug, district: districts[0].slug, showDistricts };
  return { level: 'city', city: city.slug, showDistricts };
}

// Which levels get pages: the root and everything below it. Levels above the root are context only.
const ORDER: RootLevel[] = ['instance', 'city', 'district', 'neighborhood', 'street'];
export function levelShown(root: Root, level: 'city' | 'district' | 'neighborhood' | 'street'): boolean {
  if (root.level === 'street') return level === 'street';
  if (level === 'street') return true; // featured streets sit beside neighborhoods
  if (level === 'district' && !root.showDistricts && root.level !== 'district') return false;
  return ORDER.indexOf(level) >= ORDER.indexOf(root.level);
}
