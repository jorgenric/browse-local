// Where shoppers start browsing (decision 0029). An instance is one community, no larger than a city: there's no
// state or multi-city level. Below the city: districts (optional), then neighborhoods; a shopping block can stand
// alone. Starting from the top, any level with a single entry is skipped and becomes context, so shoppers start
// at the broadest page that offers a real choice. Pure, so it can be tested on its own (scripts/test-nav.ts).

export type RootLevel = 'city' | 'district' | 'neighborhood' | 'street';

export interface NavTree {
  city: string;
  // Districts with at least one neighborhood. A city without districts has one unnamed district (named: false)
  // holding all its neighborhoods; it never counts as a level.
  districts: { slug: string; named: boolean; hoods: string[] }[];
  // Shopping blocks. When no neighborhoods are configured at all, a single street is the whole site.
  streets: string[];
}

export interface Root {
  level: RootLevel;
  city: string;
  district?: string;
  hood?: string;
  street?: string;
  // Whether shoppers see the district level at all (false with no districts or only one).
  showDistricts: boolean;
}

export function browseRoot(t: NavTree): Root {
  const districts = t.districts.filter((d) => d.hoods.length);
  const hoods = districts.flatMap((d) => d.hoods);
  if (hoods.length === 0) {
    if (t.streets.length === 1) return { level: 'street', city: t.city, street: t.streets[0], showDistricts: false };
    return { level: 'city', city: t.city, showDistricts: false };
  }
  const showDistricts = districts.filter((d) => d.named).length > 1;
  if (hoods.length === 1) return { level: 'neighborhood', city: t.city, district: districts[0].slug, hood: hoods[0], showDistricts };
  // One named district holding several neighborhoods: that district's page is the start, with the city as context.
  if (districts.length === 1 && districts[0].named) return { level: 'district', city: t.city, district: districts[0].slug, showDistricts };
  return { level: 'city', city: t.city, showDistricts };
}

// Which levels get pages: the root and everything below it. Levels above the root are context only.
const ORDER: RootLevel[] = ['city', 'district', 'neighborhood', 'street'];
export function levelShown(root: Root, level: 'city' | 'district' | 'neighborhood' | 'street'): boolean {
  if (root.level === 'street') return level === 'street';
  if (level === 'street') return true; // shopping blocks sit beside neighborhoods
  if (level === 'district' && !root.showDistricts && root.level !== 'district') return false;
  return ORDER.indexOf(level) >= ORDER.indexOf(root.level);
}
