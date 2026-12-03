// Drawing small maps from neighborhood boundaries (decision 0018): no map tiles, just shape and spread. Coordinates are
// projected with the east-west scale corrected for the map's own latitude, so maps keep their proportions anywhere.
import type { Boundary } from './places.ts';

export interface Projection {
  width: number;
  height: number;
  x: (lon: number) => number;
  y: (lat: number) => number;
  path: (b: Boundary) => string;
}

/** Outer rings of a boundary's polygons; holes aren't drawn at this size. */
export const outerRings = (b: Boundary): number[][][] =>
  b.type === 'Polygon' ? [(b.coordinates as number[][][])[0]!] : (b.coordinates as number[][][][]).map((p) => p[0]!);

/** Fits the given boundaries into a map `width` wide; null when there's nothing to draw. */
export function project(frame: Boundary[], width = 600, pad = 14): Projection | null {
  const pts = frame.flatMap((b) => outerRings(b).flat()) as Array<[number, number]>;
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxX - minX) * k, 1e-6);
  const scale = (width - pad * 2) / spanX;
  const height = Math.round((maxY - minY) * scale + pad * 2);
  const x = (lon: number) => pad + (lon - minX) * k * scale;
  const y = (lat: number) => pad + (maxY - lat) * scale;
  const path = (b: Boundary) =>
    outerRings(b)
      .map((ring) => 'M' + ring.map(([lon, lat]) => `${x(lon!).toFixed(1)},${y(lat!).toFixed(1)}`).join('L') + 'Z')
      .join('');
  return { width, height, x, y, path };
}

/** District colors, shared by maps and district buttons so a district reads the same everywhere. */
export const DISTRICT_TINTS = ['#c98b4a', '#5f8fb0', '#8a6fb0', '#5f9b6a', '#b0605f', '#9b8f4a', '#4a9b94'];
export const districtTint = (index: number): string => DISTRICT_TINTS[Math.max(0, index) % DISTRICT_TINTS.length]!;
