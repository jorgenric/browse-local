// "What we carry" search, prototype version. Runs in the browser over a small index built at
// build time, plus anything owners published in the storefront builder in this browser.
//
// Not semantic search yet: a hand-made vocabulary links everyday product words to the kinds of
// shops that likely carry them. The real service would use embeddings (architecture sketch).
// Results always say "likely carries" and give the reason, never a stock promise.

export interface IndexEntry {
  slug: string;
  name: string;
  chip: string;            // interest chip key
  chipLabel: string;
  osm: string;             // OSM shop/craft value, e.g. "hardware"
  kind: string;            // human phrase for the category, e.g. "hardware store"
  hood: string;
  hoodSlug: string;
  areaSlug?: string;
  corridor: string | null; // corridor slug
  site: string[];          // labels from the shop's website menus
  known: string[];         // "known for" (sample or owner content)
  unexpected: string[];    // "you might not expect us to have"
  shelf: string[];         // Featured item titles and captions
  more: string[];          // "More things we carry" list (owner-supplied, up to 200)
  tagline: string;
  hints: string[];         // hand-tagged keywords for the prototype (cuisines etc.)
  extraOsm?: string[];     // map categories implied by the owner's chosen categories
}

// Human phrases for OSM categories, used in reasons ("Listed as a hardware store").
export const KIND: Record<string, string> = {
  hardware: 'hardware store', doityourself: 'hardware store', trade: 'building supplier', paint: 'paint store',
  garden_centre: 'garden store', agrarian: 'garden and farm store', florist: 'florist',
  kitchen: 'kitchen and cabinet showroom', houseware: 'housewares store', appliance: 'appliance store', vacuum_cleaner: 'vacuum store',
  furniture: 'furniture store', interior_decoration: 'home decor store', lighting: 'lighting store', bed: 'mattress store',
  carpet: 'carpet store', flooring: 'flooring store', tiles: 'tile store', cabinets: 'cabinet store', frame: 'frame shop',
  second_hand: 'secondhand shop', charity: 'thrift store', antiques: 'antiques shop', pawnbroker: 'pawn shop',
  books: 'bookstore', comics: 'comic shop', games: 'game store', toys: 'toy store', hobby: 'hobby shop', collector: 'collectibles shop',
  music: 'record store', musical_instrument: 'music store', bicycle: 'bike shop', sports: 'sporting goods store', outdoor: 'outdoor store',
  pet: 'pet store', supermarket: 'grocery', grocery: 'grocery', health_food: 'natural foods store', deli: 'deli', bakery: 'bakery',
  pastry: 'bakery', butcher: 'butcher', seafood: 'seafood market', coffee: 'coffee seller', tea: 'tea shop', wine: 'wine shop',
  clothes: 'clothing store', shoes: 'shoe store', boutique: 'boutique', jewelry: 'jewelry store', gems: 'rock and gem shop',
  craft: 'craft store', art: 'art store', fabric: 'fabric store', computer: 'computer store', electronics: 'electronics store',
  mobile_phone: 'phone store', car_parts: 'auto parts store', variety_store: 'variety store', general: 'general store',
  gift: 'gift shop', cosmetics: 'beauty supply', medical_supply: 'medical supply store', marketplace: 'market',
  // Kinds that came in with the outer-east expansion (2026-11-28).
  wool: 'yarn shop', sewing: 'sewing shop', model: 'model and hobby shop', brewery: 'brewery', chocolate: 'chocolate shop',
  confectionery: 'candy shop', baby_goods: 'baby store', hifi: 'audio store', video_games: 'video game store',
  garden_furniture: 'patio furniture store', food: 'food shop', fireplace: 'fireplace store', weapons: 'gun shop',
  watchmaker: 'watch repair shop', hearing_aids: 'hearing aid shop', carpenter: 'woodworking shop', greengrocer: 'produce market',
  shoemaker: 'shoe repair shop', upholsterer: 'upholstery shop', gold_buyer: 'gold buyer', tailor: 'tailor', wholesale: 'wholesale store',
  motorcycle: 'motorcycle shop', window_blind: 'window blinds store', pottery: 'pottery studio', coin: 'coin shop', cell_phones: 'phone store',
  hvac: 'heating and cooling supplier',
};

// Owner-chosen categories (interest chips) → a representative map category, so the related-words
// vocabulary can match shops by what their owners say they are.
export const CHIP_OSM: Record<string, string> = {
  books: 'books', tools: 'hardware', vintage: 'second_hand', kids: 'toys', kitchen: 'houseware', home: 'furniture',
  plants: 'garden_centre', crafts: 'craft', style: 'clothes', outdoors: 'sports', food: 'supermarket',
  music: 'music', tech: 'electronics', pets: 'pet', wellness: 'medical_supply',
};

// Product words → shop categories (OSM values) or interest chips ("chip:food") likely to carry them.
// Singular forms; queries are lightly stemmed. Kept small and readable on purpose.
const V: Array<[string[], string[]]> = [
  // Two-word products first: these win over their separate words ("board" alone means lumber).
  [['board game', 'card game', 'tabletop game'], ['games', 'toys', 'hobby', 'collector', 'comics']],
  [['dog food', 'cat food', 'pet food', 'dog treat', 'cat litter'], ['pet']],
  [['drill bit', 'saw blade', 'light bulb'], ['hardware', 'doityourself', 'trade']],
  [['pressure cooker', 'rice cooker', 'cast iron'], ['houseware', 'appliance', 'supermarket', 'grocery', 'second_hand']],
  [['rock tumbler'], ['gems', 'hobby']],
  [['grow kit', 'grow light'], ['garden_centre', 'agrarian']],
  [['olive oil', 'fish sauce', 'soy sauce'], ['supermarket', 'grocery', 'health_food', 'deli']],
  [['gift card'], ['gift', 'books', 'variety_store']],
  [['gift', 'present'], ['gift', 'variety_store', 'books', 'toys', 'games', 'craft', 'art', 'jewelry', 'antiques', 'second_hand', 'gems']],
  [['garden', 'gardener', 'gardening', 'plant', 'seed', 'soil', 'compost', 'planter', 'fertilizer', 'hose', 'mushroom', 'hydroponic'], ['garden_centre', 'agrarian', 'florist', 'hardware', 'doityourself']],
  [['flower', 'bouquet'], ['florist', 'garden_centre']],
  [['paint', 'brush', 'primer', 'stain'], ['paint', 'hardware', 'doityourself', 'trade', 'art', 'craft']],
  [['lumber', 'plywood', 'wood', 'board', 'siding', 'deck', 'decking', 'fence', 'fencing', 'molding', 'moulding', 'drywall'], ['hardware', 'doityourself', 'trade']],
  [['tool', 'drill', 'saw', 'hammer', 'wrench', 'screwdriver', 'ladder'], ['hardware', 'doityourself', 'trade']],
  [['screw', 'nail', 'bolt', 'fastener', 'hinge', 'key', 'propane', 'sandpaper', 'tape', 'glue'], ['hardware', 'doityourself', 'trade']],
  [['canning', 'jar', 'mason', 'lid'], ['houseware', 'hardware', 'doityourself', 'variety_store', 'general', 'supermarket', 'grocery']],
  [['pot', 'pan', 'kettle', 'knife', 'cookware', 'utensil', 'cooker', 'wok', 'baking', 'dish', 'plate', 'mug', 'glass', 'glassware', 'barware'], ['houseware', 'second_hand', 'charity', 'antiques', 'variety_store', 'supermarket', 'grocery']],
  [['appliance', 'fridge', 'refrigerator', 'washer', 'dryer', 'stove', 'range', 'oven', 'dishwasher', 'freezer', 'microwave'], ['appliance']],
  [['vacuum'], ['vacuum_cleaner', 'appliance']],
  [['furniture', 'sofa', 'couch', 'chair', 'table', 'desk', 'dresser', 'sideboard', 'bookshelf', 'shelf', 'recliner', 'cabinet'], ['furniture', 'second_hand', 'antiques', 'charity', 'cabinets']],
  [['bed', 'mattress'], ['bed', 'furniture']],
  [['lamp', 'light', 'lighting', 'chandelier'], ['lighting', 'furniture', 'antiques', 'second_hand', 'interior_decoration']],
  [['decor', 'mirror', 'vase', 'candle', 'pillow', 'curtain'], ['interior_decoration', 'furniture', 'gift', 'second_hand', 'antiques', 'houseware']],
  [['vintage', 'antique', 'retro', 'midcentury', 'mid-century', 'collectible'], ['antiques', 'second_hand', 'charity', 'collector', 'furniture']],
  [['rug', 'carpet', 'flooring', 'floor', 'tile', 'laminate', 'vinyl plank'], ['carpet', 'flooring', 'tiles']],
  // Kitchen remodelers and cabinetmakers aren't listed (decision 0016); hardware stores still carry the small parts.
  [['cabinet hardware', 'drawer pull', 'hinge'], ['hardware', 'doityourself', 'trade']],
  [['frame', 'framing', 'picture', 'print', 'poster'], ['frame', 'art', 'craft', 'antiques']],
  [['book', 'novel', 'cookbook', 'paperback'], ['books', 'second_hand', 'charity']],
  [['comic', 'manga', 'graphic novel'], ['comics', 'books']],
  [['game', 'boardgame', 'puzzle', 'dice', 'card', 'rpg', 'tabletop', 'pokemon', 'magic'], ['games', 'toys', 'hobby', 'collector', 'comics']],
  [['toy', 'lego', 'doll', 'stuffed', 'kid', 'child', 'baby'], ['toys', 'games', 'hobby', 'second_hand', 'charity']],
  [['rc', 'drone', 'model', 'remote', 'filament', '3d'], ['hobby', 'toys']],
  [['record', 'vinyl', 'lp', 'cd', 'album'], ['music', 'second_hand']],
  [['instrument', 'guitar', 'amp', 'drum'], ['musical_instrument', 'music', 'pawnbroker']],
  [['bike', 'bicycle', 'tube', 'helmet', 'ebike', 'e-bike', 'pedal', 'chain'], ['bicycle', 'sports', 'outdoor']],
  [['golf', 'putter', 'driver'], ['sports']],
  [['skate', 'skateboard'], ['sports']],
  [['camping', 'hiking', 'fishing', 'tent'], ['outdoor', 'sports']],
  [['pet', 'dog', 'cat', 'leash', 'collar', 'kibble', 'aquarium', 'rat', 'reptile', 'bird', 'litter'], ['pet']],
  [['grocery', 'groceries', 'pantry', 'staple', 'rice', 'noodle', 'lentil', 'flour', 'oil', 'olive', 'sauce', 'snack', 'tin', 'canned'], ['supermarket', 'grocery', 'health_food', 'chip:food']],
  [['spice', 'masala', 'chili', 'chile', 'herb', 'cardamom', 'cumin', 'saffron'], ['supermarket', 'grocery', 'spices', 'health_food']],
  [['tofu'], ['deli', 'supermarket', 'grocery']],
  [['tortilla', 'mole', 'tamale'], ['grocery', 'supermarket', 'bakery']],
  [['kimchi', 'gochujang'], ['supermarket', 'grocery']],
  [['bread', 'pastry', 'donut', 'cake', 'cookie', 'pie', 'croissant', 'bun'], ['bakery', 'pastry']],
  [['meat', 'sausage', 'bacon', 'steak', 'jerky'], ['butcher', 'deli']],
  [['fish', 'seafood', 'salmon', 'crab'], ['seafood', 'pet']],
  [['coffee', 'bean', 'espresso'], ['coffee']],
  [['tea', 'matcha'], ['tea', 'coffee', 'supermarket', 'grocery']],
  [['wine', 'beer', 'cider', 'bottle'], ['wine', 'beverages']],
  [['clothes', 'clothing', 'shirt', 'dress', 'jacket', 'coat', 'pant', 'jeans', 'sweater', 'sari'], ['clothes', 'boutique', 'second_hand', 'charity']],
  [['shoe', 'boot', 'sneaker'], ['shoes', 'clothes', 'second_hand']],
  [['jewelry', 'ring', 'necklace', 'bracelet', 'earring', 'bead'], ['jewelry', 'gems', 'antiques', 'second_hand', 'pawnbroker']],
  [['rock', 'gem', 'crystal', 'fossil', 'mineral', 'geode', 'tumbler', 'agate', 'stone', 'lapidary'], ['gems']],
  [['phone', 'charger', 'cable', 'case', 'headphone', 'earbud'], ['mobile_phone', 'electronics', 'computer']],
  [['computer', 'laptop', 'mac', 'printer', 'keyboard', 'monitor'], ['computer', 'electronics']],
  [['tv', 'speaker', 'stereo', 'camera'], ['electronics', 'pawnbroker', 'second_hand']],
  [['makeup', 'cosmetic', 'skincare', 'soap', 'lotion', 'wig', 'hair'], ['cosmetics', 'variety_store', 'supermarket']],
  [['party', 'balloon', 'costume', 'halloween'], ['party', 'variety_store', 'general', 'second_hand']],
  [['cleaning', 'detergent', 'household', 'towel', 'storage', 'bin', 'battery', 'lightbulb'], ['variety_store', 'general', 'hardware', 'doityourself', 'supermarket']],
  [['car', 'auto', 'bumper', 'wiper', 'headlight'], ['car_parts']],
  [['yarn', 'knit', 'knitting', 'crochet', 'wool', 'needlepoint', 'embroidery'], ['wool', 'craft', 'fabric', 'sewing']],
  [['fabric', 'sewing', 'sewing machine', 'thread', 'quilt', 'quilting', 'notion', 'pattern'], ['fabric', 'sewing', 'craft', 'wool']],
  [['art', 'canvas', 'easel', 'sketchbook', 'marker'], ['art', 'craft', 'frame']],
  [['thrift', 'used', 'secondhand', 'consignment', 'resale', 'bargain', 'cheap'], ['second_hand', 'charity', 'antiques', 'pawnbroker', 'variety_store']],
  [['orthopedic', 'diabetic', 'mobility', 'brace'], ['shoes', 'medical_supply']],
  // Added with the outer-east expansion (2026-11-28), so every kind of shop in the data can be found.
  [['video game', 'game console'], ['video_games', 'games', 'electronics', 'pawnbroker', 'second_hand']],
  [['model kit', 'model train', 'rc car'], ['model', 'hobby', 'toys']],
  [['hearing aid'], ['hearing_aids', 'medical_supply']],
  [['shoe repair'], ['shoemaker']],
  [['farmers market'], ['marketplace', 'greengrocer']],
  [['wood stove', 'air conditioner'], ['fireplace', 'hvac', 'appliance']],
  [['candy', 'chocolate', 'fudge', 'truffle', 'sweet'], ['chocolate', 'confectionery', 'bakery']],
  [['baby', 'stroller', 'diaper', 'crib', 'onesie'], ['baby_goods', 'toys', 'second_hand', 'charity']],
  [['turntable', 'amplifier', 'receiver', 'hifi', 'audio'], ['hifi', 'electronics', 'music', 'pawnbroker']],
  [['xbox', 'playstation', 'nintendo', 'console'], ['video_games', 'electronics', 'pawnbroker']],
  [['patio', 'grill', 'hammock'], ['garden_furniture', 'garden_centre', 'hardware']],
  [['fireplace', 'furnace', 'chimney'], ['fireplace', 'hvac']],
  [['watch', 'watchband', 'clock'], ['watchmaker', 'jewelry', 'antiques', 'pawnbroker']],
  [['produce', 'fruit', 'vegetable'], ['greengrocer', 'marketplace', 'supermarket', 'grocery']],
  [['resole', 'cobbler'], ['shoemaker']],
  [['upholstery', 'reupholster', 'cushion', 'foam'], ['upholsterer', 'fabric']],
  [['alteration', 'hem', 'tailoring'], ['tailor', 'clothes']],
  [['motorcycle', 'helmet', 'scooter'], ['motorcycle', 'sports']],
  [['blind', 'shade', 'shutter'], ['window_blind', 'interior_decoration', 'hardware']],
  [['pottery', 'ceramic', 'clay', 'glaze', 'kiln'], ['pottery', 'craft', 'art']],
  [['coin', 'bullion', 'stamp'], ['coin', 'gold_buyer', 'pawnbroker', 'collector']],
  [['beer', 'growler', 'homebrew'], ['brewery', 'wine']],
  [['woodworking', 'custom furniture', 'cabinetry'], ['carpenter', 'furniture', 'cabinets']],
  [['bulk', 'restaurant supply'], ['wholesale', 'supermarket']],
];

// Hand-tagged keywords for shops whose names and categories don't say what's special about them.
// Prototype only; in the real service owners would say this themselves.
export const HINTS: Record<string, string[]> = {
  'boo-han-oriental-market': ['korean', 'asian', 'kimchi', 'banchan'],
  'hong-phat-food-center': ['vietnamese', 'asian', 'chinese'],
  'nam-phuong': ['vietnamese', 'asian', 'pho'],
  'namaste-indian-bazaar': ['indian', 'south asian', 'sari', 'spices'],
  'la-oaxaquena': ['mexican', 'oaxacan', 'latin', 'tortilla', 'tamale', 'mole'],
  'europa-pdx': ['european', 'eastern european', 'russian', 'ukrainian', 'polish'],
  'la-bouffe-international-gourmet': ['mediterranean', 'middle eastern', 'european', 'olive oil', 'cheese', 'spices'],
  'fu-kee-trading-llc': ['chinese', 'asian', 'herbal'],
  'hong-fat-asian-food': ['chinese', 'asian'],
  'lily-market-oriental-food-and-gifts': ['asian', 'chinese', 'gifts'],
  'buis-natural-tofu': ['vietnamese', 'tofu', 'asian'],
  'panaderia-5-de-mayo': ['mexican', 'latin', 'pan dulce'],
  'kings-bakery': ['chinese', 'asian', 'buns'],
  'east-african-market': ['african', 'ethiopian', 'somali', 'halal'],
  'saigon-market': ['vietnamese', 'asian'],
  'mycelium-outlet': ['mushroom', 'grow kit', 'spawn'],
};

const STOP = new Set(['a', 'an', 'the', 'for', 'of', 'to', 'and', 'or', 'some', 'any', 'i', 'im', 'need', 'want', 'looking', 'where', 'can', 'buy', 'get', 'find', 'near', 'me', 'my', 'shop', 'shops', 'store', 'stores', 'with', 'in', 'on', 'who', 'sells', 'sell', 'carry', 'carries', 'like']);
export const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const singular = (w: string) => (w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && /(ches|shes|xes|ses)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
// "-ing" forms count as the same word ("knitting" → "knit", "quilting" → "quilt"), except where the
// shorter word means something else ("fishing" isn't "fish").
const KEEP_ING = new Set(['fishing', 'wedding', 'clothing', 'ceiling', 'sterling', 'evening', 'morning', 'pudding', 'string', 'spring', 'boxing', 'stocking', 'icing', 'ring', 'king', 'thing']);
const ing = (w: string) => {
  if (w.length <= 5 || !w.endsWith('ing') || KEEP_ING.has(w)) return w;
  const b = w.slice(0, -3);
  return /([b-df-hj-np-tv-z])\1$/.test(b) && !/(ss|ll)$/.test(b) ? b.slice(0, -1) : b; // knitt → knit, but dress-ing → dress
};
const stem = (w: string) => ing(singular(w));
export const tokens = (s: string) => norm(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem);

const VOCAB = new Map<string, string[]>();
for (const [words, cats] of V) for (const w of words) {
  const k = tokens(w).join(' ');
  VOCAB.set(k, [...new Set([...(VOCAB.get(k) ?? []), ...cats])]);
}

// Words too common in shop names to mean anything on their own ("Food Mart", "Market & Deli").
const GENERIC_NAME = new Set(['food', 'market', 'center', 'centre', 'supply', 'house', 'company', 'trading', 'outlet', 'depot', 'plus', 'city', 'express', 'deli', 'mart', 'llc', 'inc', 'portland', 'pdx']);

// nameMatch: the search text appears in the shop's name. Those shops are always returned, ahead of the rest.
export interface Result { entry: IndexEntry; score: number; reasons: string[]; nameMatch: boolean }

// Names compared without case, accents or punctuation; apostrophes are dropped, so "eds" finds "Ed's House
// of Gems", and "&" is ignored, so "board & bard" finds "Board & Bard Games". Spaces are kept, so a match
// can't run across two words. Two characters minimum, so a single letter doesn't match everything.
// Returns how good the match is: 3 a whole word or phrase, 2 the start of a word, 1 inside a word, 0 none.
const nameText = (s: string) => ` ${norm(s.replace(/['’]/g, ''))} `;
export function nameMatches(name: string, query: string): number {
  const q = norm(query.replace(/['’]/g, ''));
  if (q.length < 2) return 0;
  const n = nameText(name);
  if (n.includes(` ${q} `)) return 3;
  if (n.includes(` ${q}`)) return 2;
  return n.includes(q) ? 1 : 0;
}

// The line under a result: "Name match" for a shop found by its name, else why it likely carries the thing.
export function whyHtml(r: Result, esc: (s: string) => string): string {
  const rest = r.reasons.filter((x) => x !== 'Name matches');
  return r.nameMatch
    ? `<span class="likely">Name match</span>${rest.length ? ` Also: ${rest.map(esc).join(' · ')}` : ''}`
    : `<span class="likely">Likely carries</span> ${r.reasons.map(esc).join(' · ')}`;
}

// Does a list of phrases mention a query term (one word, or a two-word phrase)? Returns the first that does.
function mention(list: string[], term: string): string | null {
  for (const p of list) {
    const t = tokens(p);
    if (term.includes(' ') ? ` ${t.join(' ')} `.includes(` ${term} `) : t.includes(term)) return p;
  }
  return null;
}

// Split a query into terms, joining known two-word products ("board game") into one term.
function terms(query: string) {
  const words = norm(query).split(' ').filter((w) => w && !STOP.has(w));
  const stems = words.map(stem);
  const out: Array<{ term: string; text: string }> = [];
  for (let i = 0; i < stems.length; i++) {
    const pair = i + 1 < stems.length ? `${stems[i]} ${stems[i + 1]}` : '';
    if (pair && VOCAB.has(pair)) { out.push({ term: pair, text: `${words[i]} ${words[i + 1]}` }); i++; }
    else out.push({ term: stems[i], text: words[i] });
  }
  return out;
}

export function search(index: IndexEntry[], query: string): Result[] {
  const q = terms(query);
  const anyName = index.some((e) => nameMatches(e.name, query) > 0);
  if (!q.length && !anyName) return [];
  // The last term is what's being looked for ("lamp" in "vintage lamp"); earlier terms refine it.
  const head = q[q.length - 1];
  const ordered = head ? [head, ...q.slice(0, -1)] : []; // empty when only a name can match (e.g. "the")
  const out: Result[] = [];
  for (const e of index) {
    let score = 0;
    const why = new Map<string, number>();
    const add = (pts: number, reason: string) => { score += pts; why.set(reason, Math.max(pts, why.get(reason) ?? 0)); };
    const nameLevel = nameMatches(e.name, query), nameMatch = nameLevel > 0;
    if (nameMatch) add(30 + nameLevel * 5, 'Name matches');
    let matched = 0, headHit = false;
    for (const { term: t, text } of ordered) {
      const isHead = t === head!.term;
      let hit = false;
      const k = mention(e.known, t); if (k) { add(8, `Known for: ${k}`); hit = true; }
      const sh = mention(e.shelf, t); if (sh) { add(7, `Featured item: ${sh}`); hit = true; }
      const u = mention(e.unexpected, t); if (u) { add(7, `Also has: ${u}`); hit = true; }
      // Long lists count once per search word, at a bit less than "known for", so they can't swamp other shops.
      const m = mention(e.more ?? [], t); if (m) { add(6, `In their list: ${m}`); hit = true; }
      const h = mention(e.hints, t); if (h) { add(6, `Known for ${h}`); hit = true; }
      if (mention([e.tagline], t)) { add(5, 'In their description'); hit = true; }
      const s = mention(e.site, t); if (s) { add(5, `Their website lists: ${s}`); hit = true; }
      if (!GENERIC_NAME.has(t) && mention([e.name], t)) { add(5, 'Name matches'); hit = true; }
      if (mention([e.kind, e.chipLabel], t) || stem(e.osm) === t) { add(4, `Listed as a ${e.kind}`); hit = true; }
      // Vocabulary: the head term decides which kinds of shops are relevant; refining terms only add to that.
      const cats = VOCAB.get(t);
      // The shop's own map category plus any implied by categories the owner chose; the best-ranked one counts.
      const kinds = [e.osm, ...(e.extraOsm ?? [])];
      const best = cats ? kinds.filter((k) => cats.includes(k)).sort((a, b) => cats.indexOf(a) - cats.indexOf(b))[0] : undefined;
      if (cats && (isHead || headHit) && (best || cats.includes(`chip:${e.chip}`))) {
        const rank = best ? cats.indexOf(best) : cats.length;
        const kindLabel = best && best !== e.osm ? (KIND[best] ?? e.kind) : e.kind;
        const pts = Math.max(1.5, 3.5 - rank * 0.25);
        if (!isHead) score += pts; // refining words add weight but not another reason line
        else if (q.length > 1) add(pts, `${cap(plural(kindLabel))} are a good bet for "${query.trim()}"`);
        else add(pts, `${cap(plural(kindLabel))} often carry ${text}`);
        hit = true;
      }
      if (hit) { matched++; if (isHead) headHit = true; }
    }
    // A shop must match what's being looked for, unless it matches every word some other way, or its name matches.
    if (!nameMatch && (!score || (!headHit && matched < q.length))) continue;
    if (!nameMatch) score *= matched / q.length;
    // Show the most specific reasons: what the shop says about itself beats what its category suggests.
    const reasons = [...why].sort((a, b) => b[1] - a[1]).map(([r]) => r).slice(0, 2);
    out.push({ entry: e, score, reasons, nameMatch });
  }
  return out.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (s: string) => (s.endsWith('y') && !s.endsWith('ey') ? s.slice(0, -1) + 'ies' : s.endsWith('s') ? s : `${s}s`).replace(/grocerie$/, 'groceries');

export const SUGGESTIONS = ['canning jars', 'gift for a gardener', 'vintage lamp', 'Korean groceries', 'board games', 'bike tube', 'paint', 'rock tumbler', 'mid-century furniture', 'records'];
