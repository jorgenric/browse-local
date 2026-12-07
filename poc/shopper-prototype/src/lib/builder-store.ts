import { EMPTY_A11Y, a11yAnswered, type A11y } from './accessibility';
import type { LinkDraft } from './channels';

// Browser-only storage for the storefront builder prototype.
// Text answers live in localStorage; photos (downscaled on the device) live in IndexedDB.
// Nothing leaves the browser.

export type HighlightTag = '' | 'New' | 'Staff pick' | 'Local maker' | 'Seasonal' | 'Just back in';
export type Presence = 'storefront' | 'market' | 'studio' | 'online';

export interface ShelfDraft { id: string; title: string; caption: string; tag: HighlightTag; addedAt: number }
export interface InteriorDraft { id: string; caption: string }

export interface Draft {
  slug: string;
  claimed: boolean;
  claimMethod: string;
  published: boolean;
  publishedAt: number | null;
  updatedAt: number;
  // 1. Basics
  name: string;
  tagline: string;
  presence: Presence;
  address: string;
  hours: Array<{ closed: boolean; open: string; close: string }>; // Mo..Su
  phone: string;
  website: string;
  instagram: string;
  newsletter?: string;             // (older drafts) folded into links
  facebook?: string;               // (older drafts) folded into links
  links?: LinkDraft[];             // "Where else to find you": newsletter, social, online shops…
  // 2. Front door
  hasStorefront: boolean;
  // 3. Inside
  interior: InteriorDraft[];
  // 4. Who we are
  hasOwnerPhoto: boolean;
  howStarted: string;
  comeBackFor: string;
  ownerLine: string;
  // 5. What we carry
  chips: string[];
  knownFor: string;
  unexpected: string;
  shelf: ShelfDraft[];
  publishedPrimary?: string;       // primary category at last publish, to log changes
  moreItems?: string;              // "More things we carry": one item per line, up to MORE_ITEMS_MAX
  moreItemsUpdatedAt?: number | null;
  // 6. How to visit
  parking: string;
  transit: string;
  access: string;
  callsWelcome: 'yes' | 'no' | '';
  // 7. Accessibility (see accessibility.ts). Optional so older drafts still load.
  a11y?: A11y;
  // 8. Your style (T-19): a color theme, a logo and a free text section, within the fixed page structure.
  theme?: string;                  // a ThemeKey from shop-themes.ts; Classic when unset
  hasLogo?: boolean;               // the logo image is stored with the photos
  freeform?: string;               // free text in the toolbar's marks (see renderFreeform)
}

const key = (slug: string) => `ww:build:${slug}`;
const PUBLISHED = 'ww:published';

export function loadDraft(slug: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(slug));
    if (!raw) return null;
    const d: Draft = JSON.parse(raw);
    d.a11y = { ...structuredClone(EMPTY_A11Y), ...(d.a11y ?? {}) };
    if (!d.links) {
      d.links = [];
      if (d.newsletter) d.links.push({ platform: 'newsletter', url: d.newsletter });
      if (d.instagram) d.links.push({ platform: 'instagram', url: d.instagram });
      if (d.facebook) d.links.push({ platform: 'facebook', url: d.facebook });
    }
    return d;
  } catch { return null; }
}

export function saveDraft(d: Draft) {
  d.updatedAt = Date.now();
  try { localStorage.setItem(key(d.slug), JSON.stringify(d)); } catch {}
  const list = publishedSlugs();
  const has = list.includes(d.slug);
  if (d.published && !has) list.push(d.slug);
  if (!d.published && has) list.splice(list.indexOf(d.slug), 1);
  try { localStorage.setItem(PUBLISHED, JSON.stringify(list)); } catch {}
}

export function clearDraft(slug: string) {
  try { localStorage.removeItem(key(slug)); } catch {}
  const list = publishedSlugs().filter((s) => s !== slug);
  try { localStorage.setItem(PUBLISHED, JSON.stringify(list)); } catch {}
  return deletePhotosFor(slug);
}

export function publishedSlugs(): string[] {
  try { return JSON.parse(localStorage.getItem(PUBLISHED) || '[]'); } catch { return []; }
}

export const uid = () => Math.random().toString(36).slice(2, 10);

// ---- Photos (IndexedDB) -------------------------------------------------------
// Keys: `${slug}/storefront`, `${slug}/owner`, `${slug}/interior/${id}`, `${slug}/shelf/${id}`.
const DB = 'browse-local-builder', STORE = 'photos';
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export const putPhoto = (k: string, blob: Blob) => tx('readwrite', (s) => s.put(blob, k));
export const getPhoto = (k: string) => tx<Blob | undefined>('readonly', (s) => s.get(k)).catch(() => undefined);
export const deletePhoto = (k: string) => tx('readwrite', (s) => s.delete(k));
async function deletePhotosFor(slug: string) {
  const keys = await tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).catch(() => []);
  await Promise.all(keys.filter((k) => String(k).startsWith(`${slug}/`)).map((k) => deletePhoto(String(k))));
}

// Object URLs for stored photos, cached per key.
const urls = new Map<string, string>();
export async function photoUrl(k: string): Promise<string | null> {
  if (urls.has(k)) return urls.get(k)!;
  const b = await getPhoto(k);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(k, u);
  return u;
}
export function forgetUrl(k: string) {
  const u = urls.get(k);
  if (u) URL.revokeObjectURL(u);
  urls.delete(k);
}

// Downscale a picked photo on the device: longest side 1200 px, JPEG.
export async function downscale(file: File, max = 1200): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.82));
}

// ---- Hours ------------------------------------------------------------------
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
// Week rows → OSM opening_hours, grouping consecutive days with the same hours.
export function hoursToOsm(rows: Draft['hours']): string {
  const label = (r: Draft['hours'][number]) => (r.closed || !r.open || !r.close ? 'off' : `${r.open}-${r.close}`);
  const parts: string[] = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && label(rows[j + 1]) === label(rows[i])) j++;
    parts.push(`${i === j ? DAYS[i] : `${DAYS[i]}-${DAYS[j]}`} ${label(rows[i])}`);
    i = j + 1;
  }
  return parts.join('; ');
}

// ---- Completeness ------------------------------------------------------------
// The progress meter ("your storefront is 60% complete"). Weights favor what makes browsing feel like window shopping.
export function completeness(d: Draft, counts: { storefront: boolean; owner: boolean; interior: number; shelfPhotos: number }) {
  const checks: Array<[boolean, number, string]> = [
    [Boolean(d.tagline.trim()), 8, 'A one-line description'],
    [d.hours.some((h) => !h.closed && h.open && h.close), 6, 'Opening hours'],
    [Boolean(d.phone.trim()), 4, 'Phone number'],
    [counts.storefront, 16, 'A storefront photo'],
    [counts.interior >= 3, 14, 'At least 3 interior photos'],
    [counts.owner, 6, 'An owner photo'],
    [Boolean(d.howStarted.trim() || d.comeBackFor.trim()), 10, 'Your story'],
    [d.chips.length > 0, 6, 'What kinds of things you carry'],
    [Boolean(d.knownFor.trim()), 8, 'What you are known for'],
    [counts.shelfPhotos >= 6, 16, 'At least 6 featured items'],
    [Boolean(d.parking.trim() || d.transit.trim()), 4, 'How to visit'],
    [d.a11y ? a11yAnswered(d.a11y).done >= 6 : false, 10, 'Accessibility details'],
  ];
  const total = checks.reduce((s, [, w]) => s + w, 0);
  const got = checks.reduce((s, [ok, w]) => s + (ok ? w : 0), 0);
  return { percent: Math.round((100 * got) / total), missing: checks.filter(([ok]) => !ok).map(([, , l]) => l) };
}

// ---- "More things we carry" ---------------------------------------------------------
export const MORE_ITEMS_MAX = 200;
export const MORE_ITEM_MAX_LEN = 80;
// Clean a pasted list: one item per line; a pasted spreadsheet row keeps only its first cell;
// trims bullets and numbering, drops blanks and duplicates, caps length and count.
export function parseMoreItems(raw: string) {
  const seen = new Set<string>();
  const items: string[] = [];
  let dupes = 0, trimmed = 0, over = 0;
  for (let line of (raw || '').split(/\r?\n/)) {
    line = line.split('\t')[0].replace(/^\s*([-*•·]|\d+[.)])\s+/, '').replace(/^"(.*)"$/, '$1').trim();
    if (!line) continue;
    if (line.length > MORE_ITEM_MAX_LEN) { line = line.slice(0, MORE_ITEM_MAX_LEN).trim(); trimmed++; }
    const key = line.toLowerCase();
    if (seen.has(key)) { dupes++; continue; }
    if (items.length >= MORE_ITEMS_MAX) { over++; continue; }
    seen.add(key); items.push(line);
  }
  return { items, dupes, trimmed, over };
}

// Categories owners chose for pages published in this browser: slug -> chips, primary first.
// Everything that groups or compares shops by category reads this before falling back to the map category.
export function ownerCategories(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  // Admin category fixes saved in this browser (admin page, Shop fixes); an owner's own choice below wins.
  try { const c = JSON.parse(localStorage.getItem('ww:content') || 'null'); for (const [slug, f] of Object.entries((c?.fixes ?? {}) as Record<string, { category?: string }>)) if (f.category) out[slug] = [f.category]; } catch {}
  for (const slug of publishedSlugs()) {
    const d = loadDraft(slug);
    if (d?.published && d.chips?.length) out[slug] = d.chips;
  }
  return out;
}
