// Who fits (decisions 0001, 0002, 0016, 0017, 0021): an independent shop fits when it sells goods a household could
// otherwise buy from an online mass retailer. Used by the seed tool to sort OpenStreetMap places, and by the fit guide
// and the seed prompt so they say the same thing.
//   core:   independent shops whose main stock is that kind of goods
//   review: a person decides (fresh food, restricted goods, service-led shops, makers, markets)
//   out:    chains, services, project work, and goods that can't be bought online

export type FitTier = 'core' | 'review' | 'out';

/** Five or fewer locations, not owned by a larger company, is independent (decisions 0002 and 0021). */
export const MAX_LOCATIONS = 5;
export function isIndependent(s: {
  locations?: number | null;
  ownedByLargerCompany?: boolean;
  brand?: string | null;
}): boolean {
  if (s.brand) return false;
  if (s.ownedByLargerCompany) return false;
  return (s.locations ?? 1) <= MAX_LOCATIONS;
}

// Each OpenStreetMap shop value appears in exactly one list.
const CORE: Record<string, string[]> = {
  home: [
    'furniture',
    'interior_decoration',
    'lighting',
    'bed',
    'carpet',
    'curtain',
    'houseware',
    'appliance',
    'bathroom_furnishing',
    'garden_furniture',
    'tiles',
    'doors',
    'windows',
    'electrical',
    'swimming_pool',
    'frame',
    'candles',
    'vacuum_cleaner',
  ],
  tools: ['hardware', 'doityourself', 'paint', 'trade', 'garden_centre', 'agrarian', 'car_parts', 'motorcycle_parts'],
  everyday: [
    'gift',
    'supermarket',
    'grocery',
    'variety_store',
    'general',
    'department_store',
    'hairdresser_supply',
    'cosmetics',
    'perfumery',
    'medical_supply',
    'nutrition_supplements',
    'health_food',
    'herbalist',
    'baby_goods',
    'party',
    'religion',
    'stationery',
    'pet',
    'pet_supply',
  ],
  food: ['tea', 'coffee', 'cheese', 'chocolate', 'confectionery', 'spices', 'wine', 'beverages', 'pasta', 'water'],
  style: [
    'clothes',
    'shoes',
    'jewelry',
    'bag',
    'leather',
    'boutique',
    'fashion_accessories',
    'watches',
    'fabric',
    'sewing',
    'wool',
  ],
  leisure: [
    'books',
    'comics',
    'anime',
    'toys',
    'games',
    'video_games',
    'hobby',
    'model',
    'craft',
    'art',
    'music',
    'musical_instrument',
    'hifi',
    'sports',
    'outdoor',
    'bicycle',
    'fishing',
    'hunting',
    'scuba_diving',
    'golf',
    'collector',
    'photo',
    'camera',
    'gems',
    'fossils',
  ],
  tech: ['computer', 'electronics', 'mobile_phone', 'printer_ink', 'telecommunication'],
  used: ['second_hand', 'charity', 'antiques', 'pawnbroker'],
};
const REVIEW: Record<string, string[]> = {
  'fresh food': [
    'bakery',
    'butcher',
    'seafood',
    'deli',
    'pastry',
    'greengrocer',
    'frozen_food',
    'ice_cream',
    'farm',
    'food',
    'convenience',
  ],
  restricted: ['tobacco', 'e-cigarette', 'alcohol', 'weapons', 'erotic'],
  'service-led': ['optician', 'hearing_aids', 'tyres', 'florist', 'motorcycle', 'outpost', 'wholesale', 'mall'],
};
const OUT = new Set<string>([
  'car',
  'car_repair',
  'motorcycle_repair',
  'car_wash',
  'hairdresser',
  'beauty',
  'massage',
  'tattoo',
  'piercing',
  'nails',
  'tanning',
  'laundry',
  'dry_cleaning',
  'travel_agency',
  'funeral_directors',
  'cannabis',
  'lottery',
  'money_lender',
  'ticket',
  'storage_rental',
  'vacant',
  'rental',
  'plant_hire',
  'copyshop',
  'chemist',
  'pharmacy',
  'gas',
  'fuel',
  'truck',
  'boat',
  'caravan',
  'atv',
  'pest_control',
  'insurance',
  'estate_agent',
  'bookmaker',
  'kiosk',
  'yes',
  'trailer',
  'locksmith',
  'repair',
  'glaziery',
  'printing',
  'pet_grooming',
  'mobile_industrial_equipment',
  'equipment_rental',
  // Project-based work (decision 0016): built or installed to order, not stock bought in place of ordering online.
  // shop=kitchen is mostly kitchen remodeling and cabinet showrooms, so it counts as project work.
  'kitchen',
  'cabinets',
  'flooring',
  'window_blind',
  'hvac',
]);
const PROJECT_SHOPS = ['kitchen', 'cabinets', 'flooring', 'window_blind', 'hvac'];
// Names that give away project-based work whatever the tag says (decision 0016).
const PROJECT_NAME = /\b(cabinets?|cabinetmakers?|cabinetry|countertops?|granite|remodel(?:ing|ers?)?)\b/i;
// Maker crafts that sell goods; trades like plumbing are services.
const CRAFT_GOODS = new Set<string>([
  'brewery',
  'winery',
  'distillery',
  'cider',
  'jeweller',
  'potter',
  'pottery',
  'glassblower',
  'upholsterer',
  'carpenter',
  'woodworker',
  'blacksmith',
  'sewing',
  'tailor',
  'dressmaker',
  'shoemaker',
  'leather',
  'bookbinder',
  'printmaker',
  'sculptor',
  'confectionery',
  'coffee_roaster',
  'candle',
  'soap',
  'saddler',
  'luthier',
  'musical_instrument',
  'basket_maker',
  'clockmaker',
  'watchmaker',
  'framer',
  'textile',
  'weaver',
  'artist',
]);
// Names that give away a tag mistake or an out-of-scope business.
const OUT_NAME = /\b(cannabis|dispensary|marijuana|weed)\b/i;

const groupOf = (lists: Record<string, string[]>, v: string) => Object.keys(lists).find((g) => lists[g]!.includes(v));

/** Tags of an OpenStreetMap place (shop, craft, amenity, name, brand). */
export type OsmTags = Record<string, string | undefined>;

/** Sorts an OpenStreetMap place into a fit tier, with a reason a person can check. */
export function classifyOsm(t: OsmTags): { fit: FitTier; reason: string; chain: boolean } {
  const brand = t.brand || t['brand:wikidata'];
  const craft = t.craft;
  const shop = t.shop?.split(';')[0]?.trim(); // multi-valued tags like "gems;fossils": the first value
  let fit: FitTier;
  let reason: string;
  if (brand) [fit, reason] = ['out', `Chain or franchise (brand: ${brand})`];
  else if (t.name && OUT_NAME.test(t.name)) [fit, reason] = ['out', 'Name indicates cannabis, which is outside scope'];
  else if (t.name && PROJECT_NAME.test(t.name))
    [fit, reason] = [
      'out',
      'Project-based work (cabinetry, countertops, remodeling), not stock bought in place of online (decision 0016)',
    ];
  else if (t.amenity === 'marketplace') [fit, reason] = ['review', 'Market: a source of maker and vendor pages'];
  else if (shop && PROJECT_SHOPS.includes(shop))
    [fit, reason] = [
      'out',
      `shop=${shop}: project-based work, built or installed to order rather than stock bought in place of online (decision 0016)`,
    ];
  else if (shop && OUT.has(shop)) [fit, reason] = ['out', `shop=${shop} is a service or not sold online`];
  else if (shop && groupOf(CORE, shop))
    [fit, reason] = ['core', `shop=${shop}: ${groupOf(CORE, shop)} goods also sold by online retailers`];
  else if (shop && groupOf(REVIEW, shop))
    [fit, reason] = ['review', `shop=${shop}: ${groupOf(REVIEW, shop)}; check how much stock is online-substitutable`];
  else if (craft && CRAFT_GOODS.has(craft))
    [fit, reason] = ['review', `craft=${craft}: may be a local maker selling goods`];
  else if (craft) [fit, reason] = ['out', `craft=${craft} is a trade or service`];
  else [fit, reason] = ['review', `shop=${shop} is not in the rule list yet`];
  if (!t.name && fit !== 'out') [fit, reason] = ['review', `${reason}; no name in OpenStreetMap`];
  return { fit, reason, chain: Boolean(brand) };
}

// The default categories' map kinds (decision 0027). A new instance starts from these; admins rename, split or add
// categories later, and the seed tool uses the instance's own mapping when it has one.
export const DEFAULT_CATEGORY_KINDS: Record<string, string[]> = {
  books: ['books', 'comics', 'stationery', 'anime'],
  // shop=kitchen is mostly kitchen remodeling and cabinet showrooms, so it sits with cabinets, not kitchenware.
  tools: [
    'hardware',
    'doityourself',
    'paint',
    'trade',
    'electrical',
    'flooring',
    'tiles',
    'doors',
    'windows',
    'cabinets',
    'kitchen',
    'car_parts',
    'motorcycle_parts',
  ],
  vintage: ['second_hand', 'charity', 'antiques', 'collector', 'pawnbroker', 'gems', 'fossils'],
  kids: ['toys', 'baby_goods', 'games', 'video_games', 'hobby', 'model', 'party'],
  kitchen: ['houseware', 'appliance'],
  home: [
    'furniture',
    'interior_decoration',
    'lighting',
    'bed',
    'carpet',
    'curtain',
    'bathroom_furnishing',
    'garden_furniture',
    'frame',
    'candles',
    'swimming_pool',
    'variety_store',
    'general',
    'department_store',
    'gift',
    'vacuum_cleaner',
  ],
  plants: ['garden_centre', 'agrarian', 'florist', 'farm'],
  crafts: ['craft', 'fabric', 'sewing', 'wool', 'art', 'pottery'],
  // "Clothing & accessories" to shoppers. Beauty and personal care sit with health ("Health & beauty").
  style: ['clothes', 'shoes', 'jewelry', 'bag', 'leather', 'boutique', 'fashion_accessories', 'watches'],
  outdoors: ['sports', 'outdoor', 'bicycle', 'fishing', 'hunting', 'weapons', 'motorcycle', 'golf', 'scuba_diving'],
  food: [
    'supermarket',
    'grocery',
    'tea',
    'coffee',
    'cheese',
    'chocolate',
    'confectionery',
    'spices',
    'health_food',
    'bakery',
    'butcher',
    'seafood',
    'deli',
    'pastry',
    'greengrocer',
    'wine',
    'alcohol',
    'beverages',
    'food',
    'ice_cream',
    'pasta',
    'convenience',
    'frozen_food',
  ],
  music: ['music', 'musical_instrument', 'hifi'],
  tech: ['computer', 'electronics', 'mobile_phone', 'camera', 'photo', 'printer_ink', 'telecommunication'],
  pets: ['pet', 'pet_supply'],
  wellness: [
    'medical_supply',
    'nutrition_supplements',
    'herbalist',
    'optician',
    'hearing_aids',
    'cosmetics',
    'perfumery',
    'hairdresser_supply',
  ],
};

/** The category for an OpenStreetMap place, from a category → kinds mapping (the defaults unless given). */
export function categoryForOsm(
  shop: string | undefined,
  craft: string | undefined,
  kinds: Record<string, string[]> = DEFAULT_CATEGORY_KINDS,
): string | null {
  const v = shop?.split(';')[0]?.trim();
  if (v) for (const [category, values] of Object.entries(kinds)) if (values.includes(v)) return category;
  if (craft)
    return ['brewery', 'winery', 'distillery', 'cider', 'coffee_roaster', 'confectionery'].includes(craft)
      ? 'food'
      : 'crafts';
  return null;
}

/** What Browse Local doesn't list, for the fit guide and the seed prompt. Interface text: moves to message files (B-19). */
export const DOESNT_FIT: ReadonlyArray<readonly [string, string]> = [
  ['Chains and franchises', 'or anyone with more than five locations, or owned by a larger company'],
  ['Services', 'salons, repair-only shops, auto repair, cleaners, tattoo studios'],
  [
    'Project work, built or installed to order',
    'kitchen remodeling, cabinetry, countertops, custom blinds, HVAC, flooring installation',
  ],
  ['Restaurants, cafés and bars', 'unless you also sell packaged goods to take home'],
  ['Tobacco, vape, liquor and cannabis shops', ''],
];
/** Kinds a person decides case by case. */
export const CASE_BY_CASE: readonly string[] = [
  'Bakeries, delis and other fresh food',
  'Repair shops that also sell goods',
  'Online-first sellers with a local counter',
  'Single-brand dealers',
];
