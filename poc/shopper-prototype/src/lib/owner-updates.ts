// Owner updates: short notes owners post from Owner tools ("New cotton saris are in"). Shown on the shop
// page, and recent ones count toward Featured places (decision 0028). Prototype: saved in this browser
// (ww:updates:<slug>); admins can hide one from the queue (ids in ww:admin hiddenUpdates).
export const UPDATE_TAGS = ['', 'Just in', 'Back in stock', 'Event', 'Seasonal', 'Hours'] as const;
export const FRESH_DAYS = 30;
export interface OwnerUpdate { id: string; slug: string; text: string; tag: string; at: number }

const KEY = (slug: string) => `ww:updates:${slug}`;
export function loadUpdates(slug: string): OwnerUpdate[] {
  try { return JSON.parse(localStorage.getItem(KEY(slug)) || '[]'); } catch { return []; }
}
export function saveUpdates(slug: string, list: OwnerUpdate[]) { try { localStorage.setItem(KEY(slug), JSON.stringify(list)); } catch {} }
function hiddenIds(): string[] {
  try { return JSON.parse(localStorage.getItem('ww:admin') || '{}')?.hiddenUpdates ?? []; } catch { return []; }
}
// Visible updates for a shop, newest first.
export const visibleUpdates = (slug: string) => { const h = hiddenIds(); return loadUpdates(slug).filter((u) => !h.includes(u.id)).sort((a, b) => b.at - a.at); };
// Every update posted in this browser (for the admin queue).
export function allUpdates(): OwnerUpdate[] {
  const out: OwnerUpdate[] = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('ww:updates:')) out.push(...loadUpdates(k.slice(11))); } } catch {}
  return out;
}
export const daysAgo = (at: number) => Math.max(0, Math.floor((Date.now() - at) / 864e5));
export const agoText = (d: number) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`);
