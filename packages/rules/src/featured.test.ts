import { describe, expect, it } from 'vitest';
import { featuredReason, likeWeight, pickFeatured, placeScore } from './featured.ts';

// A small seeded random source (mulberry32) for repeatable picks.
const seeded = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('likes', () => {
  it('level off', () => {
    expect(likeWeight(0)).toBe(0);
    expect(likeWeight(10)).toBeCloseTo(0.33, 2);
    expect(likeWeight(30)).toBeCloseTo(0.7, 2);
    expect(likeWeight(1000) - likeWeight(100)).toBeLessThan(0.02);
    expect(likeWeight(-5)).toBe(0);
  });
});

describe('placeScore', () => {
  const base = { shopCount: 10, recentAdds: 0, recentUpdates: 0, likeWeights: 0 };
  it('grows with size, but each shop counts for less', () => {
    const perShop = (from: number, to: number) =>
      (placeScore({ ...base, shopCount: to }) - placeScore({ ...base, shopCount: from })) / (to - from);
    expect(placeScore({ ...base, shopCount: 60 })).toBeGreaterThan(placeScore({ ...base, shopCount: 10 }));
    expect(perShop(30, 60)).toBeLessThan(perShop(5, 10));
  });
  it('caps recent activity and likes', () => {
    expect(placeScore({ ...base, recentAdds: 50 })).toBe(placeScore({ ...base, recentAdds: 3 }));
    expect(placeScore({ ...base, likeWeights: 1000 }) - placeScore(base)).toBeLessThanOrEqual(3);
  });
  it('labels why a place came up', () => {
    expect(featuredReason({ ...base, recentAdds: 1 }, false)).toBe('New shops this month');
    expect(featuredReason(base, true)).toBe('A quiet pick: worth a look');
  });
});

describe('pickFeatured', () => {
  const places = Array.from({ length: 20 }, (_, i) => ({ place: `p${i}`, score: i + 1 }));

  it('picks distinct places', () => {
    const picks = pickFeatured(places, 8, { random: seeded(1) });
    expect(new Set(picks.map((p) => p.place)).size).toBe(8);
  });

  it('favors higher scores but gives the quiet pool about one pick in ten', () => {
    const random = seeded(42);
    let quiet = 0;
    let top = 0;
    let total = 0;
    for (let i = 0; i < 2000; i++) {
      for (const p of pickFeatured(places, 1, { random })) {
        total++;
        if (p.quiet) quiet++;
        if (p.score > 15) top++;
      }
    }
    expect(quiet / total).toBeGreaterThan(0.06);
    expect(quiet / total).toBeLessThan(0.14);
    expect(top / total).toBeGreaterThan(5 / 20); // the top quarter comes up more than its share
  });

  it('copes with fewer places than asked for', () => {
    expect(pickFeatured(places.slice(0, 3), 8, { random: seeded(3) })).toHaveLength(3);
    expect(pickFeatured([], 8)).toEqual([]);
  });
});
