// SAMPLE CONTENT. Written for the prototype to show what a claimed page looks like.
// Stories, quotes and featured items are invented; they are not the owners' words.
// Facts about each shop (name, address, category) come from the seed data.

export type ShelfTag = 'New' | 'Staff pick' | 'Local maker' | 'Seasonal' | 'Just back in';

export interface ShelfItem {
  title: string;
  caption: string;
  tag?: ShelfTag;
  glyph: string;
  addedDaysAgo: number;
}

export interface SampleContent {
  tagline: string;
  story: string[];
  ownerLine: string;
  knownFor: string[];
  unexpected: string[];
  visit: { parking?: string; transit?: string; access?: string; calls?: string };
  shelf: ShelfItem[];
  update?: { daysAgo: number; text: string };
  moreItems?: string[];      // "More things we carry" (sample)
}

export const SAMPLE_CONTENT: Record<string, SampleContent> = {
  // Storied Vintage, SE Stark (Montavilla)
  'osm-way-368981916': {
    tagline: 'Mid-century, Scandinavian and Art Deco furniture, restored in the back room.',
    story: [
      'We started in a single stall in a shared antique mall and moved to our own storefront on Stark in 2024. Most pieces come from estate sales within an hour of Portland.',
      "Almost everything gets some work before it hits the floor: new finish, tightened joints, sometimes new upholstery. If it's on the floor, it's ready to live in your house.",
    ],
    ownerLine: 'Come in and sit on things. That\'s what they\'re for.',
    knownFor: ['Teak sideboards', 'Danish dining chairs', 'Art Deco lamps', 'Refinishing'],
    unexpected: ['Primitive farm tables', 'Vintage barware', 'Framed botanical prints'],
    visit: { parking: 'Street parking on Stark and side streets', transit: 'Bus 15 stops at SE 79th', access: 'Step-free entrance; narrow aisles at the back', calls: 'Yes, call to ask if we have something like what you need' },
    shelf: [
      { title: 'Teak sideboard', caption: 'Danish, 1960s, six drawers, newly oiled', tag: 'New', glyph: '🗄️', addedDaysAgo: 4 },
      { title: 'Brass floor lamp', caption: 'Art Deco, rewired', tag: 'Staff pick', glyph: '🛋️', addedDaysAgo: 18 },
      { title: 'Rattan lounge chair', caption: 'Pair available', tag: 'Just back in', glyph: '🪑', addedDaysAgo: 6 },
      { title: 'Botanical prints', caption: 'Framed, set of four', glyph: '🖼️', addedDaysAgo: 40 },
      { title: 'Cocktail glasses', caption: 'Gold-rim set of eight', tag: 'Seasonal', glyph: '🍸', addedDaysAgo: 9 },
      { title: 'Oak farm table', caption: 'Seats eight, original finish', glyph: '🪵', addedDaysAgo: 55 },
    ],
    update: { daysAgo: 3, text: 'A truckload from a Lake Oswego estate just arrived: two sideboards, a pair of rattan chairs and a lot of glassware.' },
    moreItems: ["Teak dining tables", "Danish dining chairs", "Credenzas", "Nightstands", "Dressers", "Bar carts", "Accent chairs", "Rattan furniture", "Bentwood rockers", "Floor lamps", "Table lamps", "Pendant lights", "Brass candlesticks", "Wall mirrors", "Framed art prints", "Botanical prints", "Barware and decanters", "Cocktail glasses", "Pyrex and vintage kitchenware", "Ceramic planters", "Area rugs", "Throw pillows", "Wool blankets", "Bookends", "Record cabinets", "Furniture polish and teak oil"],
  },
  // Ed's House of Gems, NE Sandy (Roseway)
  "osm-way-675008631": {
    tagline: 'Rocks, minerals, fossils and lapidary supplies on Sandy since the 1950s.',
    story: [
      "Ed's has been on Sandy Boulevard for decades, and generations of Portland kids have picked out their first geode here.",
      'We stock rough rock for tumbling and cutting, polished specimens, fossils, and the tools and grit to work stone yourself. Bring a rock in and we will tell you what it is.',
    ],
    ownerLine: 'Bring in a rock you found. We like a mystery.',
    knownFor: ['Geodes', 'Rock tumblers and grit', 'Thunder eggs', 'Fossils'],
    unexpected: ['Jewelry findings', 'Lapidary saws', 'Meteorite fragments'],
    visit: { parking: 'Small lot behind the shop', transit: 'Bus 12 stops at NE 77th', access: 'One step at the door; ask and we will help', calls: 'Yes' },
    shelf: [
      { title: 'Oregon thunder eggs', caption: 'Uncut; we will saw them while you wait', tag: 'Local maker', glyph: '🥚', addedDaysAgo: 30 },
      { title: 'Starter rock tumbler', caption: 'With grit kit and rough agate', tag: 'Seasonal', glyph: '🪨', addedDaysAgo: 10 },
      { title: 'Amethyst cluster', caption: 'Brazil, about the size of a fist', tag: 'New', glyph: '💜', addedDaysAgo: 5 },
      { title: 'Trilobite fossil', caption: 'Morocco, on matrix', tag: 'Staff pick', glyph: '🦴', addedDaysAgo: 22 },
      { title: 'Polished agate slices', caption: 'Coasters, sold by the piece', glyph: '🟠', addedDaysAgo: 48 },
      { title: 'Silver bezel findings', caption: 'For setting your own cabochons', tag: 'Just back in', glyph: '💍', addedDaysAgo: 7 },
    ],
    update: { daysAgo: 6, text: 'Holiday tumbler kits are back on the shelf, along with a fresh bin of Oregon thunder eggs.' },
    moreItems: ["Geodes", "Thunder eggs", "Amethyst", "Quartz crystals", "Agate slabs", "Petrified wood", "Obsidian", "Jasper", "Fossils", "Trilobites", "Ammonites", "Shark teeth", "Meteorite fragments", "Rock tumblers", "Tumbling grit and polish", "Lapidary saws", "Cabochons", "Jewelry findings", "Silver wire", "Display stands", "Mineral identification books", "Rock hammers", "UV flashlights", "Gift boxes of polished stones"],
  },
  // Namaste Indian Bazaar, NE Halsey (Gateway)
  'osm-node-13347130901': {
    tagline: 'Indian groceries, spices, saris and a hot food counter in Gateway.',
    story: [
      'Namaste is a family grocery for Indian and South Asian staples: lentils by the sack, whole spices, flours, pickles and frozen favorites.',
      'Past the grocery aisles there are saris, bangles and festival supplies, and a counter serving vegetarian dishes every day.',
    ],
    ownerLine: 'If you can\'t find it, ask. We can usually order it.',
    knownFor: ['Whole spices', 'Basmati rice', 'Lentils and flours', 'Festival supplies'],
    unexpected: ['Saris and bangles', 'Pressure cookers', 'Ayurvedic soaps'],
    visit: { parking: 'Parking lot in front', transit: 'Bus 77 stops at NE 103rd', access: 'Step-free entrance', calls: 'Yes, call to check stock or place an order' },
    shelf: [
      { title: 'Diwali sweets boxes', caption: 'Assorted mithai, pre-order recommended', tag: 'Seasonal', glyph: '🍬', addedDaysAgo: 12 },
      { title: 'Whole spice set', caption: 'Cardamom, cloves, cumin, mustard seed', tag: 'Staff pick', glyph: '🌶️', addedDaysAgo: 35 },
      { title: 'Stainless pressure cooker', caption: '5 liter, gas and induction', tag: 'Just back in', glyph: '🍲', addedDaysAgo: 8 },
      { title: 'Basmati rice', caption: '10 lb bags, aged', glyph: '🍚', addedDaysAgo: 60 },
      { title: 'Cotton saris', caption: 'New colors for the season', tag: 'New', glyph: '🥻', addedDaysAgo: 3 },
      { title: 'Diya lamps', caption: 'Clay, hand-painted, set of 12', tag: 'Local maker', glyph: '🪔', addedDaysAgo: 14 },
    ],
    update: { daysAgo: 2, text: 'New cotton saris are in, and the festival sweets boxes are ready to pre-order.' },
    moreItems: ["Basmati rice", "Toor dal", "Chana dal", "Urad dal", "Atta flour", "Besan (chickpea flour)", "Ghee", "Garam masala", "Turmeric", "Cumin seeds", "Cardamom", "Saffron", "Mango pickle", "Lime pickle", "Papadums", "Frozen parathas", "Frozen samosas", "Paneer", "Chai masala", "Assam tea", "Pressure cookers", "Tawa pans", "Steel thalis", "Spice boxes (masala dabba)", "Saris", "Bangles", "Diya lamps", "Incense", "Puja supplies", "Ayurvedic soaps", "Hair oil"],
  },
  // Parkrose Hardware, NE Sandy (Parkrose)
  'osm-node-1279995573': {
    tagline: 'A neighborhood hardware store on Sandy: tools, paint, plumbing, keys cut while you wait, and tool rentals.',
    story: [
      "We're the hardware store Parkrose has relied on for generations. Come in with the broken part in your hand and someone will walk you to the right aisle, or tell you the cheaper fix.",
      'Beyond the usual nuts and bolts, we mix paint, cut keys and glass, rescreen windows, and rent the tools you only need once a year: tile saws, floor sanders, carpet cleaners.',
    ],
    ownerLine: "Bring the old one in. We'll match it.",
    knownFor: ['Paint mixing', 'Keys cut while you wait', 'Tool rentals', 'Plumbing parts'],
    unexpected: ['Canning supplies', 'Window rescreening', 'Bird feeders and seed'],
    visit: { parking: 'Parking lot beside the store', transit: 'Bus 12 stops at NE Sandy and 106th', access: 'Step-free entrance and wide main aisles', calls: 'Yes, call to check if a part is in stock' },
    shelf: [
      { title: 'Floor sander rental', caption: 'Drum and edger, by the day or weekend', tag: 'Staff pick', glyph: '🪚', addedDaysAgo: 18 },
      { title: 'Ice melt and snow shovels', caption: 'Pet-safe melt, ergonomic shovels', tag: 'Seasonal', glyph: '❄️', addedDaysAgo: 3 },
      { title: 'Cordless drill kit', caption: 'Two batteries and charger, 20V', tag: 'New', glyph: '🔋', addedDaysAgo: 6 },
      { title: 'Brass fittings', caption: 'The odd sizes the big stores never have', tag: 'Just back in', glyph: '🔩', addedDaysAgo: 9 },
      { title: 'Cedar planter boxes', caption: 'Built by a woodworker down the street', tag: 'Local maker', glyph: '🪴', addedDaysAgo: 25 },
      { title: 'Canning jars and lids', caption: 'Wide and regular mouth, by the case', glyph: '🫙', addedDaysAgo: 40 },
    ],
    update: { daysAgo: 4, text: 'Winter is here: ice melt, snow shovels and pipe insulation are stocked up by the front door.' },
    moreItems: ['Hand tools', 'Power tools', 'Drill bits', 'Screws and bolts', 'Nails', 'Anchors', 'Paint', 'Primer', 'Stain', 'Brushes and rollers', 'Caulk', 'Tape', 'Sandpaper', 'Plumbing fittings', 'PVC pipe', 'Faucet parts', 'Toilet repair kits', 'Electrical wire', 'Outlets and switches', 'Light bulbs', 'Extension cords', 'Keys', 'Locks', 'Door hardware', 'Hinges', 'Weatherstripping', 'Pipe insulation', 'Ice melt', 'Snow shovels', 'Garden hoses', 'Sprinklers', 'Grass seed', 'Fertilizer', 'Pruners', 'Rakes', 'Wheelbarrows', 'Bird seed', 'Canning jars', 'Mousetraps', 'Ladders', 'Work gloves', 'Safety glasses', 'Glass cutting', 'Window screens', 'Tool rentals'],
  },
};
