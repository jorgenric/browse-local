// Admin-edited content that can't be generated from shop data (featured streets first; collections,
// shop fixes and intro text follow). Prototype: stored in this browser's localStorage, and every edit is
// written to the admin log by the admin page.
//
// Two kinds of change:
// - Text (names, blurbs, districts) and removals apply right away on shopper pages in this browser:
//   pages mark editable text with data-c="<key>" and removable cards with data-c-hide="<key>".
// - Changes that decide which pages exist or which shops they hold (a featured street's range, a new
//   street) apply when the site is rebuilt from the exported data file.

export interface StreetDef {
  slug: string; street: string; from: number; to: number;
  name: string; short: string; district: string | null; blurb: string;
  status?: 'live' | 'proposed' | 'removed';
  proposedBy?: string;                  // admin id of a steward's proposal
  pending?: Omit<StreetDef, 'pending'>; // a steward's proposed change to a live street, awaiting approval
}
// Collections for Highlights. They're chosen in the browser on every visit, so edits apply right away.
export interface CollectionDef {
  slug: string; title: string; note: string; chips: string[];
  scope: string;                        // 'portland' or a neighborhood slug
  status?: 'live' | 'proposed' | 'removed';
  proposedBy?: string;
  pending?: Omit<CollectionDef, 'pending'>;
}
// Shop fixes, keyed by shop slug. Category applies right away in this browser; address, map position and
// merges change the build's data, so they apply when the site is rebuilt from the exported file.
export interface ShopFixDef { category?: string; number?: number; street?: string; lat?: number; lon?: number; mergeInto?: string }
export interface Content { version: 1; streets?: StreetDef[]; collections?: CollectionDef[]; fixes?: Record<string, ShopFixDef> }

export function exportFixes(fixes: Record<string, ShopFixDef>, hidden: Record<string, string>) {
  const out: Record<string, ShopFixDef & { hidden?: boolean; notFit?: boolean }> = structuredClone(fixes);
  for (const [slug, why] of Object.entries(hidden)) out[slug] = { ...(out[slug] ?? {}), ...(why === 'not-fit' ? { notFit: true } : { hidden: true }) };
  return { _note: 'Admin fixes to shop data, keyed by shop slug, applied at build time. Exported from the admin page\'s Content tab (Shop fixes). Fields: category (a chip key), number and street (address), lat and lon (map position), mergeInto (slug of the entry this duplicate folds into), hidden or notFit (true: left out of listings after the 7-day wait with no counter).', fixes: out };
}

// The collections a region page should consider: admin-edited ones if any (live only), else the built list.
export function liveCollections(built: CollectionDef[]): CollectionDef[] {
  const c = loadContent();
  return (c.collections ?? built).filter((x) => (x.status ?? 'live') === 'live');
}
export function exportCollections(list: CollectionDef[]) {
  return {
    _note: 'Curated collections for the Highlights section, set by admins. scope is "portland" (every region page) or a neighborhood slug (that neighborhood and its section). A collection appears where at least three eligible shops fit its categories.',
    collections: list.filter((x) => (x.status ?? 'live') === 'live').map(({ slug, title, note, chips, scope }) => ({ slug, title, note, chips, scope })),
  };
}

const KEY = 'ww:content';
export function loadContent(): Content {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c?.version === 1) return c; } catch {}
  return { version: 1 };
}
export function saveContent(c: Content) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {} }
export function resetContent() { try { localStorage.removeItem(KEY); } catch {} }

// Live text for data-c keys, and keys whose elements should hide.
function overrides(c: Content) {
  const text: Record<string, string> = {};
  const hide = new Set<string>();
  for (const st of c.streets ?? []) {
    if (st.status === 'removed') { hide.add(`street.${st.slug}`); continue; }
    if (st.status === 'proposed') continue;
    text[`street.${st.slug}.name`] = st.name;
    text[`street.${st.slug}.short`] = st.short;
    text[`street.${st.slug}.blurb`] = st.blurb;
    text[`street.${st.slug}.district`] = st.district ? ` · ${st.district}` : '';
  }
  return { text, hide };
}

export function applyContent(root: ParentNode = document) {
  const c = loadContent();
  if (!c.streets) return;
  const { text, hide } = overrides(c);
  root.querySelectorAll<HTMLElement>('[data-c]').forEach((el) => { const v = text[el.dataset.c!]; if (v != null && el.textContent !== v) el.textContent = v; });
  root.querySelectorAll<HTMLElement>('[data-c-hide]').forEach((el) => (el.hidden = hide.has(el.dataset.cHide!)));
  root.querySelectorAll<HTMLElement>('[data-c-removed]').forEach((el) => (el.hidden = !hide.has(el.dataset.cRemoved!)));
}

// The data file a rebuild reads (src/data/corridors.json), from the live streets.
export function exportStreets(list: StreetDef[]) {
  return {
    _note: 'Featured streets: optional, set by admins or owners to highlight a stretch of street. Each is a street and a house-number range, with a name and blurb. Neighborhoods are worked out from the shops on it. Neighborhood street views don\'t depend on this file.',
    corridors: list.filter((s) => (s.status ?? 'live') === 'live').map(({ slug, street, from, to, name, short, district, blurb }) => ({ slug, street, from, to, name, short, district, blurb })),
  };
}

// "Southeast Stark Street" -> "SE Stark" and "SE Stark Street".
export function streetNames(street: string) {
  const q = street.replace(/^Northeast /, 'NE ').replace(/^Southeast /, 'SE ').replace(/^Northwest /, 'NW ').replace(/^Southwest /, 'SW ').replace(/^North /, 'N ');
  return { name: q, short: q.replace(/ (Street|Avenue|Boulevard|Drive|Way|Road|Highway)$/, '') };
}
export const slugOf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
