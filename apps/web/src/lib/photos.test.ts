import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PHOTO_WIDTHS, photoSrcset, processImage } from './photos.ts';

const photoWithGps = () =>
  sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#b65a3c' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Make: 'PhoneCo', Model: 'Phone 12' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 31/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '122/1 40/1 0/1' },
    })
    .toBuffer();

describe('processImage', () => {
  it('starts from a photo that has camera, location and orientation data', async () => {
    const meta = await sharp(await photoWithGps()).metadata();
    expect(meta.orientation).toBe(6);
    expect(meta.exif?.includes(Buffer.from('PhoneCo'))).toBe(true);
  });

  it('saves fixed widths as WebP with no camera or location data', async () => {
    const out = await processImage(new Uint8Array(await photoWithGps()));
    expect(out).not.toBeNull();
    expect(out!.files.map((f) => f.width)).toEqual([...PHOTO_WIDTHS]);
    for (const f of out!.files) {
      const meta = await sharp(f.data).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
    }
  });

  it('turns photos upright from their orientation tag before stripping it', async () => {
    const out = await processImage(new Uint8Array(await photoWithGps()));
    // Orientation 6 means the camera was turned: the 2400×1800 image is really portrait.
    const largest = await sharp(out!.files.at(-1)!.data).metadata();
    expect(largest.height).toBeGreaterThan(largest.width!);
  });

  it('never enlarges small images', async () => {
    const small = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();
    const out = await processImage(new Uint8Array(small));
    for (const f of out!.files) expect((await sharp(f.data).metadata()).width).toBe(300);
  });

  it('rejects files that are not images', async () => {
    expect(await processImage(new TextEncoder().encode('<svg onload="alert(1)"></svg>'))).toBeNull();
    expect(await processImage(new TextEncoder().encode('not a photo'))).toBeNull();
  });
});

describe('photoSrcset', () => {
  it('lists each width', () => {
    expect(photoSrcset('photos/a/b')).toBe(
      '/media/photos/a/b-480.webp 480w, /media/photos/a/b-960.webp 960w, /media/photos/a/b-1600.webp 1600w',
    );
  });
});
