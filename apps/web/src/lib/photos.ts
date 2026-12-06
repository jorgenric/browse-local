// Photos (B-32, decision 0036): uploads are checked, turned upright, stripped of location and camera data, and saved in
// a few fixed widths as WebP. The original file is never kept. Storefront and logo photos replace the previous one.
import { fileReport, photos, type FiledReport, type PhotoCredit } from '@browse-local/db';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import sharp from 'sharp';
import { getDb } from './db.ts';
import { getStorage } from './storage.ts';

export const PHOTO_WIDTHS = [480, 960, 1600] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_GALLERY = 12;
export const OWNER_KINDS = ['storefront', 'interior', 'owner', 'logo'] as const;
export type OwnerKind = (typeof OWNER_KINDS)[number];
const SINGLE: readonly string[] = ['storefront', 'logo'];
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'avif', 'gif', 'tiff']);

export const photoUrl = (storageKey: string, width: (typeof PHOTO_WIDTHS)[number] = 960) =>
  `/media/${storageKey}-${width}.webp`;
export const photoUrls = (storageKey: string) => PHOTO_WIDTHS.map((w) => photoUrl(storageKey, w));
export const photoSrcset = (storageKey: string, maxWidth?: number) =>
  PHOTO_WIDTHS.filter((w) => !maxWidth || w <= maxWidth)
    .map((w) => `${photoUrl(storageKey, w)} ${w}w`)
    .join(', ');

export type UploadError = 'too-big' | 'not-image' | 'too-many';

/** Resize and strip one image; the outputs carry no EXIF, GPS, XMP or ICC data beyond the sRGB conversion. */
export async function processImage(
  input: Uint8Array,
): Promise<{ width: number; height: number; files: { width: number; data: Uint8Array }[] } | null> {
  const meta = await sharp(input, { limitInputPixels: 50_000_000 })
    .metadata()
    .catch(() => null);
  if (!meta?.format || !ACCEPTED.has(meta.format)) return null;
  const upright = sharp(input, { limitInputPixels: 50_000_000, animated: false }).rotate();
  const files = [];
  let size = { width: 0, height: 0 };
  for (const width of PHOTO_WIDTHS) {
    const { data, info } = await upright
      .clone()
      .resize({ width, withoutEnlargement: true })
      .toColorspace('srgb')
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    files.push({ width, data: new Uint8Array(data) });
    size = { width: info.width, height: info.height };
  }
  return { ...size, files };
}

export async function addPhoto(
  shopId: string,
  kind: OwnerKind | 'item',
  file: Uint8Array,
  caption: string | null,
  credit: PhotoCredit | null = null,
): Promise<{ id: string; replaced: string[] } | { error: UploadError }> {
  if (file.byteLength > MAX_UPLOAD_BYTES) return { error: 'too-big' };
  const db = getDb()!;
  if (!SINGLE.includes(kind) && kind !== 'item') {
    const existing = await db
      .select({ id: photos.id })
      .from(photos)
      .where(and(eq(photos.shopId, shopId), inArray(photos.kind, ['interior', 'owner'])));
    if (existing.length >= MAX_GALLERY) return { error: 'too-many' };
  }
  const image = await processImage(file);
  if (!image) return { error: 'not-image' };
  const id = crypto.randomUUID();
  const key = `photos/${shopId}/${id}`;
  const storage = getStorage();
  for (const f of image.files) await storage.put(`${key}-${f.width}.webp`, f.data, 'image/webp');
  const old = SINGLE.includes(kind)
    ? await db
        .select()
        .from(photos)
        .where(and(eq(photos.shopId, shopId), eq(photos.kind, kind)))
    : [];
  await db.insert(photos).values({
    id,
    shopId,
    kind,
    storageKey: key,
    width: image.width,
    height: image.height,
    caption: caption?.trim().slice(0, 140) || null,
    credit, // an openly licensed photo (B-47): who took it, its license and where it came from
  });
  const replaced: string[] = [];
  for (const p of old) if (await removePhoto(shopId, p.id)) replaced.push(...photoUrls(p.storageKey));
  return { id, replaced };
}

/** Deletes the photo and its files; returns the URLs it was served at, to clear from the CDN. */
export async function removePhoto(shopId: string, id: string): Promise<string[] | null> {
  const db = getDb()!;
  const [photo] = await db
    .delete(photos)
    .where(and(eq(photos.id, id), eq(photos.shopId, shopId)))
    .returning();
  if (!photo) return null;
  const storage = getStorage();
  for (const w of PHOTO_WIDTHS) await storage.remove(`${photo.storageKey}-${w}.webp`);
  return photoUrls(photo.storageKey);
}

export async function photosFor(shopId: string, opts: { includeHidden?: boolean } = {}) {
  return getDb()!
    .select()
    .from(photos)
    .where(
      and(
        eq(photos.shopId, shopId),
        ne(photos.kind, 'item'),
        ...(opts.includeHidden ? [] : [eq(photos.status, 'live')]),
      ),
    )
    .orderBy(asc(photos.sortOrder), asc(photos.createdAt));
}

/** A shopper's "report this photo": goes to the admins with the photo attached; the photo stays up until they act. */
export async function reportPhoto(shopId: string, photoId: string, reporterHash: string): Promise<FiledReport | null> {
  const db = getDb()!;
  const [photo] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.shopId, shopId), eq(photos.status, 'live')));
  if (!photo) return null;
  return fileReport(db, { shopId, kind: 'photo', note: null, reporterHash, photoId });
}
