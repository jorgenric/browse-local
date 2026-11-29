// Shops added after seeding (decision 0013): by their owner ("Add your shop"), from a shopper's suggestion
// once a steward confirms it, or by an admin directly. Prototype: saved in this browser (ww:added). New
// shops get a page and a "Just added" listing right away; they join the street view, search and maps when
// the site is rebuilt from the exported src/data/added-shops.json.
export type AddSource = 'owner' | 'suggestion' | 'admin' | 'import';
export interface AddedShop {
  id: string; slug: string; name: string; source: AddSource;
  status: 'live' | 'pending' | 'dismissed';   // suggestions stay pending until confirmed
  presence: 'storefront' | 'market' | 'studio' | 'online';
  number: number | null; street: string | null; place: string;  // place: market name or area for non-storefronts
  city?: string; region?: string; postcode?: string;           // the rest of the address, when known
  hours?: string; kind?: string;                               // published hours; plain words for what it is ("yarn shop")
  hoodSlug: string; hood: string; chip: string; phone: string; website: string;
  lat: number; lon: number;
  claimed: boolean; note: string; confirmedBy?: string; verifiedBy?: string; at: number;
  sources?: string[]; confidence?: 'high' | 'medium' | 'low'; // imports (decision 0020)
  // The owner's optional full page setup on Add your shop (decision 0023). Shown once an admin has looked it over.
  details?: ShopDetails; detailsStatus?: 'pending' | 'confirmed' | 'returned'; detailsNote?: string;
}
export interface ShopDetails {
  tagline: string; hours: string; carries: string[]; knownFor: string; story: string;
  stepFree: 'yes' | 'no' | ''; access: string; gettingThere: string; links: string[];
}
export const hasDetails = (d?: ShopDetails) => Boolean(d && (d.tagline || d.hours || d.carries.length || d.knownFor || d.story || d.stepFree || d.access || d.gettingThere || d.links.length));
// Details that are live: confirmed by an admin.
export const liveDetails = (x: AddedShop) => (x.detailsStatus === 'confirmed' ? x.details : undefined);
export function setDetailsStatus(slug: string, status: NonNullable<AddedShop['detailsStatus']>, note = '') {
  saveAdded(loadAdded().map((x) => (x.slug === slug ? { ...x, detailsStatus: status, detailsNote: note } : x)));
}

const KEY = 'ww:added';
export function loadAdded(): AddedShop[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
export function saveAdded(list: AddedShop[]) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} }
export function upsertAdded(x: AddedShop) { const l = loadAdded().filter((y) => y.id !== x.id); saveAdded([...l, x]); }
export const findAdded = (idOrSlug: string) => loadAdded().find((x) => x.id === idOrSlug || x.slug === idOrSlug);
export function setAddedStatus(slug: string, status: AddedShop['status'], confirmedBy?: string) {
  saveAdded(loadAdded().map((x) => (x.slug === slug ? { ...x, status, confirmedBy: confirmedBy ?? x.confirmedBy } : x)));
}
export const addressOf = (x: AddedShop) => (x.presence === 'storefront' && x.number && x.street ? `${x.number} ${x.street}` : x.place);
export const newShopUrl = (x: AddedShop) => `/new-shop/?id=${encodeURIComponent(x.id)}`;

// Duplicate check against existing shops: the same name (ignoring "LLC," punctuation and the like) anywhere
// in the city, since a new shop's map position is only approximate, or the same street address.
const norm = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\b(llc|inc|co|the|pdx|portland|company)\b/g, '').replace(/[^a-z0-9]/g, '');
export function possibleDuplicates(x: { name: string; number: number | null; street: string | null; lat: number; lon: number }, existing: { slug: string; name: string; address: string | null; lat: number; lon: number; url: string }[]) {
  const addr = x.number && x.street ? `${x.number} ${x.street}`.toLowerCase() : '';
  return existing.filter((e) => (norm(e.name) && norm(e.name) === norm(x.name)) || (addr && e.address?.toLowerCase() === addr));
}

export function exportAdded(list: AddedShop[]) {
  return {
    _note: 'Shops added after seeding (decision 0013): by owners, from confirmed shopper suggestions, or by admins. Exported from the admin page (Content › Shop fixes); the build adds them to the shop list.',
    shops: list.filter((x) => x.status === 'live').map(({ slug, name, source, presence, number, street, place, city, region, postcode, hours, kind, hoodSlug, chip, phone, website, lat, lon, claimed, details, detailsStatus }) => ({ slug, name, source, presence, number, street, place, city, region, postcode, hours: (detailsStatus === 'confirmed' && details?.hours) || hours, kind, hoodSlug, chip, phone, website, lat, lon, claimed, ...(detailsStatus === 'confirmed' && details ? { details } : {}) })),
  };
}
