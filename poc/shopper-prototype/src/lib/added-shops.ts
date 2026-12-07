// Shops added after seeding (decision 0013): by their owner ("Add your shop"), from a shopper's suggestion
// once a steward confirms it, or by an admin directly. Prototype: saved in this browser (ww:added). New
// shops get a page and a "Just added" listing right away; they join the street view, search and maps when
// the site is rebuilt from the exported src/data/added-shops.json.
export type AddSource = 'owner' | 'suggestion' | 'admin' | 'import';
export interface AddedShop {
  id: string; slug: string; name: string; source: AddSource;
  // unconfirmed: an owner saved it but hasn't entered their confirmation code yet; nobody else sees it.
  // pending: suggestions, and owners unsure they fit, wait for an admin. live: public.
  status: 'unconfirmed' | 'live' | 'pending' | 'dismissed';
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
  // An owner's confirmation, saved with the shop so it can be finished later (prototype: the code is kept here
  // in the browser and shown on screen; the real service sends it and stores only a hash).
  verification?: { method: string; code: string; attempts: number; sentAt: number; confirmedAt?: number; to?: string }; // to: the email address, for email codes
  fitUnsure?: boolean; // the owner chose "Not sure we fit": after confirming, it waits for an admin
  terms?: string;            // the terms of use version the owner agreed to (T-23)
  owner?: string;            // the account that added it (owner-added shops)
  reviewRequests?: number[]; // times the owner pressed "Request review" while waiting on a person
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

// Confirmation codes (decision 0024): six digits, five tries.
export const MAX_CODE_ATTEMPTS = 5;
export const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
const digits = (s: string) => s.replace(/\D/g, '');
// Checks a code for an unconfirmed shop. On success the shop goes public (or to an admin, if the owner was
// unsure it fits). Returns what happened, so the page can say so.
export function confirmAdded(id: string, typed: string): { ok: true; shop: AddedShop } | { ok: false; left: number } {
  const list = loadAdded(); const x = list.find((y) => y.id === id);
  if (!x?.verification || x.status !== 'unconfirmed') return { ok: false, left: 0 };
  if (x.verification.attempts >= MAX_CODE_ATTEMPTS) return { ok: false, left: 0 };
  if (digits(typed) !== x.verification.code) {
    x.verification.attempts++; saveAdded(list);
    return { ok: false, left: MAX_CODE_ATTEMPTS - x.verification.attempts };
  }
  x.verification.confirmedAt = Date.now();
  x.status = x.fitUnsure ? 'pending' : 'live';
  x.verifiedBy = x.verification.method;
  saveAdded(list);
  return { ok: true, shop: x };
}
// What a not-yet-public owner shop is waiting for: the owner's own code (email or postcard), a person who
// gives them a code (a vouch, or a steward's registry check and video call), or an admin checking it fits.
export type Waiting = 'code' | 'contact' | 'admin' | null;
export function waitingOn(x: AddedShop): Waiting {
  if (x.source !== 'owner') return null;
  if (x.status === 'unconfirmed') return x.verification && ['vouch', 'registry', 'request', 'postcard'].includes(x.verification.method) ? 'contact' : 'code';
  return x.status === 'pending' ? 'admin' : null;
}
// "Request review": owners waiting on a person can nudge once every few days. Each request flags the shop's
// admin queue item and moves it to the top.
export const REVIEW_COOLDOWN_DAYS = 3;
export const lastReviewRequest = (x: AddedShop) => x.reviewRequests?.[x.reviewRequests.length - 1];
export const nextReviewRequest = (x: AddedShop) => { const l = lastReviewRequest(x); return l ? l + REVIEW_COOLDOWN_DAYS * 864e5 : 0; };
export function requestReview(id: string): AddedShop | undefined {
  const list = loadAdded(); const x = list.find((y) => y.id === id);
  if (!x || !waitingOn(x) || waitingOn(x) === 'code' || Date.now() < nextReviewRequest(x)) return x;
  x.reviewRequests = [...(x.reviewRequests ?? []), Date.now()];
  saveAdded(list);
  return x;
}
// Owner shops in this browser that aren't public yet, for the reminder bar.
export const ownerShopsWaiting = () => loadAdded().filter((x) => waitingOn(x));
// How each confirmation method's code reaches the owner, from whom, and how long it usually takes
// (prototype estimates), for setting expectations. {registry} is the instance's business registry name.
export const METHOD_TIMING: Record<string, { arrives: string; who: string }> = {
  email: { arrives: "by email, sent to the address at your website's domain that you choose (for example hello@yourshop.com), usually within a few minutes. If it doesn't show up, check your spam folder", who: 'your email' },
  postcard: { arrives: 'on a postcard mailed to the shop address you gave above, usually in 3 to 5 days', who: 'the postcard' },
  vouch: { arrives: 'from your business association or market organizer, once they confirm you run the shop, usually within a week. We contact them for you', who: 'your association or organizer' },
  registry: { arrives: 'from a steward, after they check your {registry} record and meet you on a 10-minute video call, usually within a week. They contact you to set up the call', who: 'a steward' },
  request: { arrives: 'by the way a local admin arranges with you: a postcard to the shop (3 to 5 days), a {registry} check with a 10-minute video call, or a steward visit. They contact you within a few days to set it up', who: 'a local admin' },
};

// A fresh code, by the same or another method (for example, after five wrong tries or a lost postcard).
export function resendCode(id: string, method: string) {
  saveAdded(loadAdded().map((x) => (x.id === id && x.status === 'unconfirmed' ? { ...x, verification: { method, code: newCode(), attempts: 0, sentAt: Date.now(), to: method === 'email' ? x.verification?.to : undefined } } : x)));
}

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
