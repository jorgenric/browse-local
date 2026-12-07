// Point in polygon, for placing shops in neighborhoods.
export interface Feature {
  type: 'Feature';
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] };
  properties: Record<string, unknown>;
}
export interface FeatureCollection {
  type: 'FeatureCollection';
  features: Feature[];
}

const inRing = ([x, y]: [number, number], ring: number[][]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inPolygon = (pt: [number, number], rings: number[][][]) =>
  inRing(pt, rings[0]!) && !rings.slice(1).some((h) => inRing(pt, h));

export const inFeature = (pt: [number, number], f: Feature): boolean =>
  f.geometry.type === 'Polygon'
    ? inPolygon(pt, f.geometry.coordinates as number[][][])
    : (f.geometry.coordinates as number[][][][]).some((p) => inPolygon(pt, p));

/** South, west, north, east of every feature, for the OpenStreetMap query. */
export function bboxOf(features: Feature[]): [number, number, number, number] {
  const pts = features.flatMap((f) =>
    (f.geometry.type === 'Polygon'
      ? (f.geometry.coordinates as number[][][])
      : (f.geometry.coordinates as number[][][][]).flat()
    ).flat(),
  );
  return pts.reduce<[number, number, number, number]>(
    (b, [x, y]) => [Math.min(b[0], y!), Math.min(b[1], x!), Math.max(b[2], y!), Math.max(b[3], x!)],
    [90, 180, -90, -180],
  );
}
