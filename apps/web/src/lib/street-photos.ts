// Street-level photos for shops without one (B-47). Google's terms forbid storing Street View images, so stored photos
// come from Mapillary, whose contributors license their photos CC BY-SA 4.0 and whose terms allow downloading
// individual images through its API and serving them from our own servers, with the Mapillary logo, a link back and
// the photographer credited (Mapillary Terms, sections 3 and 11). An admin picks the photo that really shows the shop;
// owners' own photos always come first. Needs MAPILLARY_TOKEN, a client token for a registered Mapillary app.
import { appendLog, photos, setting, shops } from '@browse-local/db';
import { and, eq } from 'drizzle-orm';
import { getDb } from './db.ts';
import { refresh } from './owner.ts';
import { addPhoto, MAX_UPLOAD_BYTES } from './photos.ts';

export interface StreetPhoto {
  id: string;
  thumbUrl: string; // a small preview, loaded from Mapillary for the admin's choice
  capturedAt: string | null;
  author: string;
  metres: number;
  facing: number; // degrees between where the camera points and the shop; small is better
}

interface MapillaryImage {
  id: string;
  geometry?: { coordinates: [number, number] };
  computed_geometry?: { coordinates: [number, number] };
  compass_angle?: number;
  computed_compass_angle?: number;
  captured_at?: number;
  creator?: { username?: string };
  thumb_256_url?: string;
  thumb_2048_url?: string;
}

const API = 'https://graph.mapillary.com';
export const streetPhotosAvailable = (): boolean => !!setting('MAPILLARY_TOKEN');

const toRad = (d: number) => (d * Math.PI) / 180;
/** Initial bearing from one point to another, in degrees from north. */
export function bearing(from: { lat: number; lon: number }, to: { lat: number; lon: number }): number {
  const y = Math.sin(toRad(to.lon - from.lon)) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(toRad(to.lon - from.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
const angleBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const metresBetween = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lon - b.lon) * Math.cos(toRad(a.lat)), a.lat - b.lat) * 111_000;

/** Ranks photos near a shop: cameras pointing at it first, then nearer, then newer. Pure, so it's tested. */
export function rankStreetPhotos(shop: { lat: number; lon: number }, images: MapillaryImage[]): StreetPhoto[] {
  return (
    images
      .flatMap((img) => {
        const coords = (img.computed_geometry ?? img.geometry)?.coordinates;
        const angle = img.computed_compass_angle ?? img.compass_angle;
        if (!coords || angle == null || !img.thumb_256_url) return [];
        const at = { lon: coords[0], lat: coords[1] };
        const facing = angleBetween(angle, bearing(at, shop));
        return [
          {
            id: img.id,
            thumbUrl: img.thumb_256_url,
            capturedAt: img.captured_at ? new Date(img.captured_at).toISOString().slice(0, 10) : null,
            author: img.creator?.username ?? 'a Mapillary contributor',
            metres: Math.round(metresBetween(at, shop)),
            facing: Math.round(facing),
          },
        ];
      })
      .filter((p) => p.facing <= 70) // a camera looking away won't show the storefront
      // One score, lower is better: degrees off the shop, plus half a point a metre, plus five a year of age.
      .map((p) => ({
        p,
        score:
          p.facing + p.metres / 2 + (p.capturedAt ? (Date.now() - Date.parse(p.capturedAt)) / (365 * 864e5) : 10) * 5,
      }))
      .sort((a, b) => a.score - b.score)
      .map(({ p }) => p)
      .slice(0, 6)
  );
}

export async function findStreetPhotos(
  shop: { lat: number; lon: number },
  fetchImpl: typeof fetch = fetch,
): Promise<StreetPhoto[]> {
  const token = setting('MAPILLARY_TOKEN');
  if (!token) return [];
  const url = new URL(`${API}/images`);
  url.search = new URLSearchParams({
    access_token: token,
    fields: 'id,geometry,computed_geometry,compass_angle,computed_compass_angle,captured_at,creator,thumb_256_url',
    lat: String(shop.lat),
    lng: String(shop.lon),
    radius: '50',
    limit: '50',
  }).toString();
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Mapillary answered ${res.status}`);
  const body = (await res.json()) as { data?: MapillaryImage[] };
  return rankStreetPhotos(shop, body.data ?? []);
}

export type UseResult = 'ok' | 'has-photo' | 'missing' | 'unavailable' | 'not-image';

/** Downloads one chosen Mapillary image and makes it the shop's storefront photo, credited, unless it has one already. */
export async function useStreetPhoto(
  admin: { id: string; name: string; role: string },
  slug: string,
  imageId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UseResult> {
  const token = setting('MAPILLARY_TOKEN');
  if (!token) return 'unavailable';
  if (!/^\d+$/.test(imageId)) return 'missing';
  const db = getDb()!;
  const [shop] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!shop) return 'missing';
  const [existing] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.shopId, shop.id), eq(photos.kind, 'storefront')));
  if (existing) return 'has-photo';
  const meta = await fetchImpl(
    `${API}/${imageId}?access_token=${encodeURIComponent(token)}&fields=id,creator,thumb_2048_url`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!meta.ok) return 'missing';
  const info = (await meta.json()) as MapillaryImage;
  if (!info.thumb_2048_url) return 'missing';
  const img = await fetchImpl(info.thumb_2048_url, { signal: AbortSignal.timeout(30_000) });
  if (!img.ok) return 'missing';
  const bytes = new Uint8Array(await img.arrayBuffer());
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return 'not-image';
  const author = info.creator?.username ?? 'a Mapillary contributor';
  const r = await addPhoto(shop.id, 'storefront', bytes, null, {
    author,
    license: 'CC BY-SA 4.0',
    sourceUrl: `https://www.mapillary.com/app/?pKey=${imageId}`,
  });
  if ('error' in r) return 'not-image';
  await db.transaction((tx) =>
    appendLog(tx, {
      actorId: admin.id,
      actorName: admin.name,
      role: admin.role,
      action: 'Added a street-level photo',
      target: shop.slug,
      targetName: shop.name,
      after: `Mapillary image ${imageId} by ${author} (CC BY-SA 4.0)`,
      reason: 'No storefront photo yet',
      kind: 'notice',
    }),
  );
  await refresh(shop.slug);
  return 'ok';
}
