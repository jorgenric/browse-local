// Featured places and likes (decision 0028). Places are picked on every page load, at random weighted by a score; about
// one pick in ten goes to the quietest quarter of places instead, so small or rarely updated places still get seen.
// Likes are a hidden signal on a scale that levels off, so no shop or place can be pushed to the top.

/** How fast likes stop mattering: weight = 1 − e^(−likes / LIKE_SCALE). 10 likes ≈ 0.33, 30 ≈ 0.7, 90+ adds almost nothing. */
export const LIKE_SCALE = 25;
export const likeWeight = (likes: number): number => 1 - Math.exp(-Math.max(0, likes) / LIKE_SCALE);

export interface PlaceSignals {
  shopCount: number;
  /** Shops added in the last 30 days. */
  recentAdds: number;
  /** Owner updates and page edits in the last 30 days. */
  recentUpdates: number;
  /** Sum of likeWeight over the place's shops. */
  likeWeights: number;
}

/** A place's score: size on a diminishing scale, recent activity (capped) and likes (capped). */
export function placeScore(s: PlaceSignals): number {
  const size = Math.log2(1 + s.shopCount); // 5 shops ≈ 2.6, 60 ≈ 5.9
  const fresh = Math.min(3, s.recentAdds + 0.5 * s.recentUpdates); // posting more stops adding past a point
  const popular = 3 * (1 - Math.exp(-s.likeWeights / 4)); // likes across many shops, capped at 3
  return size + fresh + popular;
}

/** The short line on a featured card. */
export function featuredReason(s: PlaceSignals, quiet: boolean): string {
  if (quiet) return 'A quiet pick: worth a look';
  if (s.recentAdds) return 'New shops this month';
  if (s.recentUpdates) return 'Owners posting updates';
  if (3 * (1 - Math.exp(-s.likeWeights / 4)) > 2.6) return 'Shoppers like it';
  if (s.shopCount >= 20) return 'Lots to browse';
  return 'Worth a look';
}

export interface FeaturedOptions {
  /** Share of picks from the quiet pool (0.1). */
  quietShare?: number;
  /** The quiet pool: places at or below this score quantile (0.25). */
  quietQuantile?: number;
  /** Random numbers in [0, 1); pass a seeded one for repeatable picks. */
  random?: () => number;
}

/** Picks n places: weighted by score, except about quietShare of picks drawn evenly from the quiet pool. */
export function pickFeatured<T>(
  places: Array<{ place: T; score: number }>,
  n: number,
  { quietShare = 0.1, quietQuantile = 0.25, random = Math.random }: FeaturedOptions = {},
): Array<{ place: T; score: number; quiet: boolean }> {
  const sorted = [...places].sort((a, b) => a.score - b.score);
  const cut = sorted[Math.floor(places.length * quietQuantile)]?.score ?? 0;
  const quiet = places.filter((x) => x.score <= cut);
  const busy = places.filter((x) => x.score > cut);
  const out: Array<{ place: T; score: number; quiet: boolean }> = [];
  const taken = new Set<(typeof places)[number]>();
  while (out.length < n && taken.size < places.length) {
    const quietLeft = quiet.filter((x) => !taken.has(x));
    const busyLeft = busy.filter((x) => !taken.has(x));
    const fromQuiet = (random() < quietShare && quietLeft.length > 0) || busyLeft.length === 0;
    const pool = fromQuiet ? quietLeft : busyLeft;
    if (!pool.length) break;
    let r = fromQuiet ? random() * pool.length : random() * pool.reduce((t, x) => t + x.score, 0);
    let chosen = pool[pool.length - 1]!;
    for (const x of pool) {
      r -= fromQuiet ? 1 : x.score;
      if (r <= 0) {
        chosen = x;
        break;
      }
    }
    taken.add(chosen);
    out.push({ ...chosen, quiet: fromQuiet });
  }
  return out;
}
