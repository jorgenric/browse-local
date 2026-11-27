// Interest chips from the concept: label, awning color for the storefront illustration,
// a few window-display glyphs, and a "likely carries" line for unclaimed pages.
export const CHIPS = {
  books:    { label: 'Books',    color: '#3b5b8c', glyphs: ['📚', '📖', '🗞️'], carries: 'books, comics and paper goods' },
  tools:    { label: 'Tools',    color: '#b5532a', glyphs: ['🔧', '🪚', '🔩'], carries: 'tools, hardware and building supplies' },
  vintage:  { label: 'Vintage',  color: '#8a5a3c', glyphs: ['🕰️', '🪞', '💍'], carries: 'secondhand, vintage and collectible finds' },
  kids:     { label: 'Kids & play', color: '#c2417a', glyphs: ['🧸', '🎲', '🪁'], carries: 'toys, games and hobby supplies' },
  kitchen:  { label: 'Kitchen',  color: '#2f7d6d', glyphs: ['🍳', '🫖', '🥄'], carries: 'kitchenware and appliances' },
  home:     { label: 'Home',     color: '#6b5b95', glyphs: ['🛋️', '🪴', '🕯️'], carries: 'furniture, decor and household goods' },
  plants:   { label: 'Plants',   color: '#3f7d3a', glyphs: ['🪴', '🌱', '🌻'], carries: 'plants, seeds and garden supplies' },
  crafts:   { label: 'Crafts',   color: '#a0522d', glyphs: ['🧵', '🖼️', '🎨'], carries: 'craft supplies, framing and art materials' },
  style:    { label: 'Style',    color: '#9b3b5a', glyphs: ['👗', '👞', '👜'], carries: 'clothing, shoes and accessories' },
  outdoors: { label: 'Outdoors', color: '#2e6b8a', glyphs: ['🚲', '⛳', '🎣'], carries: 'bikes, sports and outdoor gear' },
  food:     { label: 'Pantry',   color: '#b0782b', glyphs: ['🫙', '🌶️', '🍵'], carries: 'packaged foods, spices and specialty groceries' },
  music:    { label: 'Music',    color: '#4a4a8a', glyphs: ['💿', '🎸', '🎧'], carries: 'records, instruments and audio gear' },
  tech:     { label: 'Tech',     color: '#37606f', glyphs: ['📱', '💻', '🔌'], carries: 'phones, computers and electronics' },
  pets:     { label: 'Pets',     color: '#7a6a2f', glyphs: ['🐾', '🦴', '🐟'], carries: 'pet food, toys and supplies' },
  wellness: { label: 'Wellness', color: '#4f7f6a', glyphs: ['🌿', '💊', '🧴'], carries: 'health and personal care goods' },
} as const;

export type ChipKey = keyof typeof CHIPS;
export const CHIP_KEYS = Object.keys(CHIPS) as ChipKey[];

// A chip's color as a CSS value. Palettes (see Base.astro) can override --chip-<key>;
// the original color is the fallback.
export const chipColor = (key: ChipKey) => `var(--chip-${key}, ${CHIPS[key].color})`;

// Curated collections: themes that pull shops by chip within whatever region is being viewed.
export const COLLECTIONS = [
  { slug: 'fix-it', title: 'Fix it yourself', note: 'Lumber, hardware and parts, before you click "buy now."', chips: ['tools'] },
  { slug: 'second-life', title: 'Second life', note: 'Resale, vintage and thrift: everything has a story.', chips: ['vintage'] },
  { slug: 'world-pantry', title: 'A pantry around the world', note: 'Spices, tins and staples from independent grocers.', chips: ['food'] },
  { slug: 'feather-the-nest', title: 'Feather the nest', note: 'Furniture and home goods made or picked nearby.', chips: ['home', 'kitchen'] },
  { slug: 'ride-on', title: 'Ride on', note: 'Bike shops, golf and gear for getting outside.', chips: ['outdoors'] },
  { slug: 'rainy-day', title: 'Rainy-day finds', note: 'Comics, games, records and hobbies for indoor days.', chips: ['books', 'kids', 'music', 'crafts'] },
] as const;
