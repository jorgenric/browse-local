// A shop's public status, from two sources saved in this browser (prototype):
// - the owner (src/pages/shop/[slug]/status.astro, key ww:status:<slug>): temporarily closed, closing
//   permanently or moved. The owner is the most reliable source, so these apply right away and the owner
//   can undo them at any time.
// - admin activity (decision 0011, key ww:admin): a scheduled closure ("reported"), a closure that took
//   effect ("closed"), or a countered one ("uncertain": call ahead).
// Kept apart from admin.ts so every page can show statuses without loading the admin code.

export type OwnerStatusKind = 'temporary' | 'permanent' | 'moved';
export interface OwnerStatus {
  kind: OwnerStatusKind;
  note: string;
  until?: string | null;   // temporary: reopening date (YYYY-MM-DD), or null for "until further notice"
  lastDay?: string;        // permanent: last day open (YYYY-MM-DD)
  next?: string;           // permanent: where to find them next
  movedTo?: string;        // moved: the new address
  setAt: number;
  setBy?: 'owner' | 'admin'; // admins can set these for unclaimed shops (Shop fixes)
}
export type ShopStatus = 'temp-closed' | 'closing' | 'owner-closed' | 'moved' | 'reported' | 'closed' | 'uncertain' | 'hidden' | 'not-fit' | 'merged';
export interface StatusInfo {
  status: ShopStatus; label: string; owner?: OwnerStatus; effectiveAt?: string;
  hideEverywhere?: boolean;    // removed from listings (hidden, not a fit, merged into another entry)
  mergedInto?: string;
  hideFromWalk: boolean;       // closed for good: leaves the street view
  hideFromHighlights: boolean; // closed now (for good or for a while): not featured
  closedNow: boolean;          // hide "open now" badges
}

const KEY = (slug: string) => `ww:status:${slug}`;
export function loadOwnerStatus(slug: string): OwnerStatus | null {
  try { return JSON.parse(localStorage.getItem(KEY(slug)) || 'null'); } catch { return null; }
}
export function saveOwnerStatus(slug: string, st: OwnerStatus | null) {
  try { st ? localStorage.setItem(KEY(slug), JSON.stringify(st)) : localStorage.removeItem(KEY(slug)); } catch {}
}

// The local date (YYYY-MM-DD): a last day of "today" means open today, closed tomorrow.
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const today = localToday;
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function adminState(): { reported?: string[]; closed?: string[]; uncertain?: string[]; hidden?: Record<string, string>; scheduled?: { slug: string; action: string; effectiveAt: string }[] } {
  try { return JSON.parse(localStorage.getItem('ww:admin') || '{}') ?? {}; } catch { return {}; }
}

function mergedInto(slug: string): string | undefined {
  try { return JSON.parse(localStorage.getItem('ww:content') || 'null')?.fixes?.[slug]?.mergeInto; } catch { return undefined; }
}

export function statusOf(slug: string): StatusInfo | null {
  const gone = { hideEverywhere: true, hideFromWalk: true, hideFromHighlights: true, closedNow: true };
  const into = mergedInto(slug);
  if (into) return { status: 'merged', label: 'Duplicate', mergedInto: into, ...gone };
  const h = adminState().hidden?.[slug];
  if (h) return { status: h === 'not-fit' ? 'not-fit' : 'hidden', label: h === 'not-fit' ? 'Not listed' : 'Hidden', ...gone }; // 'not-independent' hides too (decision 0024)
  const o = loadOwnerStatus(slug);
  if (o) {
    if (o.kind === 'temporary' && (!o.until || o.until >= today()))
      return { status: 'temp-closed', label: o.until ? `Closed until ${short(o.until)}` : 'Temporarily closed', owner: o, hideFromWalk: false, hideFromHighlights: true, closedNow: true };
    if (o.kind === 'permanent' && o.lastDay && o.lastDay >= today())
      return { status: 'closing', label: o.lastDay === today() ? 'Closing today' : `Closing ${short(o.lastDay)}`, owner: o, hideFromWalk: false, hideFromHighlights: false, closedNow: false };
    if (o.kind === 'permanent')
      return { status: 'owner-closed', label: 'Closed', owner: o, hideFromWalk: true, hideFromHighlights: true, closedNow: true };
    if (o.kind === 'moved')
      return { status: 'moved', label: 'Moved', owner: o, hideFromWalk: false, hideFromHighlights: false, closedNow: false };
  }
  const s = adminState();
  if (s.reported?.includes(slug)) return { status: 'reported', label: 'Reported closed', effectiveAt: s.scheduled?.find((x) => x.slug === slug && x.action === 'mark-closed')?.effectiveAt, hideFromWalk: false, hideFromHighlights: false, closedNow: false };
  if (s.closed?.includes(slug)) return { status: 'closed', label: 'Permanently closed', hideFromWalk: true, hideFromHighlights: true, closedNow: true };
  if (s.uncertain?.includes(slug)) return { status: 'uncertain', label: 'Call ahead', hideFromWalk: false, hideFromHighlights: false, closedNow: false };
  return null;
}

// Small badges on shop cards, street-view storefronts and street-view details; closed shops lose their
// "open now" badge.
// Shops whose photos an admin hid (emergency or "Hide all photos"): pictures fall back to illustrations, and the
// owner's photos on their page are replaced by a note. Read from the admin state in this browser (prototype).
function photosHidden(): Record<string, true> { try { return JSON.parse(localStorage.getItem('ww:admin') || 'null')?.photosHidden ?? {}; } catch { return {}; } }
export function applyPhotoHides(root: ParentNode = document) {
  const off = photosHidden();
  root.querySelectorAll<HTMLElement>('.visual[data-shop-slug]').forEach((v) => v.classList.toggle('photos-off', !!off[v.dataset.shopSlug!]));
  root.querySelectorAll<HTMLElement>('[data-owner-page][data-slug]').forEach((p) => {
    const hide = !!off[p.dataset.slug!];
    p.querySelectorAll<HTMLImageElement>('.op img:not(.op-logo)').forEach((img) => (img.hidden = hide));
    let note = p.querySelector<HTMLElement>('.photos-off-note');
    if (hide && !note) { note = document.createElement('p'); note.className = 'photos-off-note muted small'; note.textContent = 'Photos on this page are hidden by an admin for now.'; p.prepend(note); }
    if (!hide) note?.remove();
  });
}
export function applyStatusBadges(root: ParentNode = document) {
  applyPhotoHides(root);
  root.querySelectorAll<HTMLElement>('.shop-card[data-slug], .front[data-slug], [data-detail][data-slug]').forEach((el) => {
    el.querySelector(':scope .status-flag')?.remove();
    const st = statusOf(el.dataset.slug!);
    el.querySelectorAll<HTMLElement>('.open-status').forEach((o) => o.classList.toggle('status-suppressed', !!st?.closedNow));
    // Removed listings (hidden, not a fit, merged) disappear from cards and the street view.
    if (el.matches('.front')) el.toggleAttribute('data-closed-hidden', !!st?.hideFromWalk);
    if (el.matches('.shop-card')) el.toggleAttribute('data-gone', !!st?.hideEverywhere);
    if (!st) return;
    const b = document.createElement('span');
    b.className = `status-flag sf-${st.status}`;
    b.textContent = st.label;
    const host = el.matches('.shop-card') ? el.querySelector('.body') : el.matches('[data-detail]') ? el.querySelector('.row') : el;
    host?.prepend(b);
  });
}
