import { describe, expect, it } from 'vitest';
import { bearing, findStreetPhotos, rankStreetPhotos } from './street-photos.ts';

const shop = { lat: 45.5, lon: -122.6 };
// A point ~20 m south of the shop: from there the shop is due north (bearing 0).
const south = { lon: -122.6, lat: 45.5 - 20 / 111_000 };

describe('street-level photos', () => {
  it('works out bearings', () => {
    expect(Math.round(bearing(south, shop))).toBe(0);
    expect(Math.round(bearing(shop, south))).toBe(180);
  });

  it('prefers cameras pointing at the shop, and drops those looking away', () => {
    const img = (id: string, angle: number, at = south, year = 2025) => ({
      id,
      computed_geometry: { coordinates: [at.lon, at.lat] as [number, number] },
      computed_compass_angle: angle,
      captured_at: Date.UTC(year, 5, 1),
      creator: { username: `user${id}` },
      thumb_256_url: `https://img.example/${id}.jpg`,
    });
    const ranked = rankStreetPhotos(shop, [
      img('away', 180),
      img('slightly', 40),
      img('straight', 2),
      img('old-straight', 0, south, 2014),
    ]);
    // A twelve-year-old photo may show whatever shop was there before, so a recent one a little off-angle wins.
    expect(ranked.map((r) => r.id)).toEqual(['straight', 'slightly', 'old-straight']);
    expect(ranked[0]).toMatchObject({ author: 'userstraight', metres: 20, facing: 2, capturedAt: '2025-06-01' });
  });

  it('asks Mapillary for images within 50 m of the shop', async () => {
    process.env.MAPILLARY_TOKEN = 'MLY|test';
    let asked = '';
    const fake = (async (url: URL) => {
      asked = String(url);
      return new Response(JSON.stringify({ data: [] }));
    }) as unknown as typeof fetch;
    expect(await findStreetPhotos(shop, fake)).toEqual([]);
    const u = new URL(asked);
    expect(u.origin + u.pathname).toBe('https://graph.mapillary.com/images');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      lat: '45.5',
      lng: '-122.6',
      radius: '50',
      access_token: 'MLY|test',
    });
    delete process.env.MAPILLARY_TOKEN;
  });
});
