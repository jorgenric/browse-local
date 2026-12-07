// "Like this store" (decision 0028): a hidden popularity signal. Likes are never confirmed and counts are never
// shown. Each like counts, on a scale with diminishing returns that stops at a cap, so a shop that's clearly popular
// doesn't keep gaining, and someone pressing the button over and over can't push a shop far. The real platform
// adds rate limiting (one like per person per shop in a period, limits per device and network): TODO T-25 and T-04.
// Prototype: likes made in this browser are saved here, on top of a made-up hidden starting count per shop.

// How much likes can help, at most, and how fast they stop mattering: the weight is 1 - e^(-likes / LIKE_SCALE),
// so 10 likes give about 0.33, 30 give 0.7, 60 give 0.91, and anything beyond ~90 adds almost nothing.
export const LIKE_SCALE = 25;
export const likeWeight = (likes: number) => 1 - Math.exp(-Math.max(0, likes) / LIKE_SCALE);

// A made-up starting count, the same every time for a shop (prototype only), so popularity has something to work with.
export function sampleLikes(slug: string, claimed = false): number {
  let h = 2166136261; for (const c of slug) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = ((h >>> 0) % 1000) / 1000;
  return Math.round((claimed ? 15 : 0) + r * r * 40); // most shops have a few, a handful have many
}

const KEY = 'ww:likes';
const read = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
// This browser's likes: whether it likes a shop (shown on the button) and how many times the button was pressed.
export const likedHere = (slug: string) => (read()[slug] ?? 0) > 0;
export function like(slug: string) { const l = read(); l[slug] = (l[slug] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} return l[slug]; }
export function unlike(slug: string) { const l = read(); delete l[slug]; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} }
// The count a calculation uses: the starting count plus presses in this browser. Never shown to anyone.
export const likeCount = (slug: string, claimed = false) => sampleLikes(slug, claimed) + (read()[slug] ?? 0);
