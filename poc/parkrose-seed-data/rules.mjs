// Fit rules for sorting OSM places against the eligibility rule in the concept
// (see docs/decisions/0001-eligibility-online-substitutable-goods.md):
//   An independent shop fits when it sells goods a household could otherwise buy from
//   Amazon or another online mass retailer.
//
// core:   independent shops whose main stock is that kind of goods
// review: a person decides (mostly fresh food, restricted goods, service-led shops)
// out:    chains, services, and goods that can't be bought online
// Each OSM value appears in exactly one list.

const CORE = {
  home: ['furniture', 'interior_decoration', 'lighting', 'bed', 'carpet', 'curtain', 'houseware',
    'kitchen', 'appliance', 'bathroom_furnishing', 'garden_furniture', 'flooring', 'tiles',
    'cabinets', 'doors', 'windows', 'electrical', 'swimming_pool', 'frame', 'candles', 'vacuum_cleaner'],
  tools: ['hardware', 'doityourself', 'paint', 'trade', 'garden_centre', 'agrarian', 'car_parts', 'motorcycle_parts'],
  everyday: ['gift', 'supermarket', 'grocery', 'variety_store', 'general', 'department_store', 'hairdresser_supply',
    'cosmetics', 'perfumery', 'medical_supply', 'nutrition_supplements', 'health_food', 'herbalist',
    'baby_goods', 'party', 'religion', 'stationery', 'pet', 'pet_supply'],
  food: ['tea', 'coffee', 'cheese', 'chocolate', 'confectionery', 'spices', 'wine', 'beverages', 'pasta', 'water'],
  style: ['clothes', 'shoes', 'jewelry', 'bag', 'leather', 'boutique', 'fashion_accessories', 'watches', 'fabric', 'sewing', 'wool'],
  leisure: ['books', 'comics', 'anime', 'toys', 'games', 'video_games', 'hobby', 'model', 'craft', 'art',
    'music', 'musical_instrument', 'hifi', 'sports', 'outdoor', 'bicycle', 'fishing', 'hunting',
    'scuba_diving', 'golf', 'collector', 'photo', 'camera', 'gems', 'fossils'],
  tech: ['computer', 'electronics', 'mobile_phone', 'printer_ink', 'telecommunication'],
  used: ['second_hand', 'charity', 'antiques', 'pawnbroker'],
};
const REVIEW = {
  'fresh food': ['bakery', 'butcher', 'seafood', 'deli', 'pastry', 'greengrocer', 'frozen_food', 'ice_cream', 'farm', 'food', 'convenience'],
  restricted: ['tobacco', 'e-cigarette', 'alcohol', 'weapons', 'erotic'],
  'service-led': ['optician', 'hearing_aids', 'tyres', 'florist', 'motorcycle', 'outpost', 'wholesale', 'mall'],
};
const OUT = new Set([
  'car', 'car_repair', 'motorcycle_repair', 'car_wash', 'hairdresser', 'beauty', 'massage', 'tattoo',
  'piercing', 'nails', 'tanning', 'laundry', 'dry_cleaning', 'travel_agency', 'funeral_directors',
  'cannabis', 'lottery', 'money_lender', 'ticket', 'storage_rental', 'vacant', 'rental', 'plant_hire',
  'copyshop', 'chemist', 'pharmacy', 'gas', 'fuel', 'truck', 'boat', 'caravan', 'atv', 'pest_control',
  'insurance', 'estate_agent', 'bookmaker', 'kiosk', 'yes', 'trailer', 'locksmith', 'repair',
  'glaziery', 'printing', 'pet_grooming', 'mobile_industrial_equipment', 'equipment_rental',
]);
// Maker crafts that sell goods; trades like plumbing are services.
const CRAFT_GOODS = new Set([
  'brewery', 'winery', 'distillery', 'cider', 'jeweller', 'potter', 'pottery', 'glassblower',
  'upholsterer', 'carpenter', 'cabinet_maker', 'woodworker', 'blacksmith', 'sewing', 'tailor',
  'dressmaker', 'shoemaker', 'leather', 'bookbinder', 'printmaker', 'sculptor', 'confectionery',
  'coffee_roaster', 'candle', 'soap', 'saddler', 'luthier', 'musical_instrument', 'basket_maker',
  'clockmaker', 'watchmaker', 'framer', 'textile', 'weaver', 'artist',
]);
// Names that give away a tag mistake or an out-of-scope business.
const OUT_NAME = /\b(cannabis|dispensary|marijuana|weed)\b/i;

// Interest chips from the concept, by OSM value.
const CHIPS = {
  books: ['books', 'comics', 'stationery', 'anime'],
  tools: ['hardware', 'doityourself', 'paint', 'trade', 'electrical', 'flooring', 'tiles', 'doors', 'windows', 'cabinets', 'car_parts', 'motorcycle_parts'],
  vintage: ['second_hand', 'charity', 'antiques', 'collector', 'pawnbroker', 'gems', 'fossils'],
  kids: ['toys', 'baby_goods', 'games', 'video_games', 'hobby', 'model', 'party'],
  kitchen: ['kitchen', 'houseware', 'appliance'],
  home: ['furniture', 'interior_decoration', 'lighting', 'bed', 'carpet', 'curtain', 'bathroom_furnishing', 'garden_furniture', 'frame', 'candles', 'swimming_pool', 'variety_store', 'general', 'department_store', 'gift', 'vacuum_cleaner'],
  plants: ['garden_centre', 'agrarian', 'florist', 'farm'],
  crafts: ['craft', 'fabric', 'sewing', 'wool', 'art', 'pottery'],
  style: ['clothes', 'shoes', 'jewelry', 'bag', 'leather', 'boutique', 'fashion_accessories', 'watches', 'cosmetics', 'perfumery', 'hairdresser_supply'],
  outdoors: ['sports', 'outdoor', 'bicycle', 'fishing', 'hunting', 'weapons', 'motorcycle', 'golf', 'scuba_diving'],
  food: ['supermarket', 'grocery', 'tea', 'coffee', 'cheese', 'chocolate', 'confectionery', 'spices', 'health_food', 'bakery', 'butcher', 'seafood', 'deli', 'pastry', 'greengrocer', 'wine', 'alcohol', 'beverages', 'food', 'ice_cream', 'pasta', 'convenience', 'frozen_food'],
  music: ['music', 'musical_instrument', 'hifi'],
  tech: ['computer', 'electronics', 'mobile_phone', 'camera', 'photo', 'printer_ink', 'telecommunication'],
  pets: ['pet', 'pet_supply'],
  wellness: ['medical_supply', 'nutrition_supplements', 'herbalist', 'optician', 'hearing_aids'],
};

const coreGroup = (v) => Object.keys(CORE).find((g) => CORE[g].includes(v));
const reviewGroup = (v) => Object.keys(REVIEW).find((g) => REVIEW[g].includes(v));

export function chipFor(shop, craft) {
  for (const [chip, vals] of Object.entries(CHIPS)) if (vals.includes(shop)) return chip;
  if (craft) return ['brewery', 'winery', 'distillery', 'cider', 'coffee_roaster', 'confectionery'].includes(craft) ? 'food' : 'crafts';
  return null;
}

export function classify(t) {
  const brand = t.brand || t['brand:wikidata'];
  const craft = t.craft;
  // Multi-valued tags like "gems;fossils": use the first value.
  const shop = t.shop?.split(';')[0].trim();
  let fit, reason;
  if (brand) { fit = 'out'; reason = `Chain or franchise (brand: ${brand})`; }
  else if (t.name && OUT_NAME.test(t.name)) { fit = 'out'; reason = 'Name indicates cannabis, which is outside scope'; }
  else if (t.amenity === 'marketplace') { fit = 'review'; reason = 'Market: a source of maker and vendor pages'; }
  else if (shop && OUT.has(shop)) { fit = 'out'; reason = `shop=${shop} is a service or not sold online`; }
  else if (shop && coreGroup(shop)) { fit = 'core'; reason = `shop=${shop}: ${coreGroup(shop)} goods also sold by online retailers`; }
  else if (shop && reviewGroup(shop)) { fit = 'review'; reason = `shop=${shop}: ${reviewGroup(shop)}; check how much stock is online-substitutable`; }
  else if (craft && CRAFT_GOODS.has(craft)) { fit = 'review'; reason = `craft=${craft}: may be a local maker selling goods`; }
  else if (craft) { fit = 'out'; reason = `craft=${craft} is a trade or service`; }
  else { fit = 'review'; reason = `shop=${shop} is not in the rule list yet`; }
  if (!t.name && fit !== 'out') { fit = 'review'; reason += '; no name in OSM'; }
  return { fit, reason, chain: Boolean(brand) };
}
