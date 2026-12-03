import { describe, expect, it } from 'vitest';
import { project } from './map.ts';

const square = (x: number, y: number, s: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x, y],
      [x + s, y],
      [x + s, y + s],
      [x, y + s],
      [x, y],
    ],
  ],
});

describe('project', () => {
  it('fits boundaries into the width and keeps north up', () => {
    const p = project([square(-121.03, 44, 0.01)], 600, 10)!;
    expect(p.x(-121.03)).toBeCloseTo(10);
    expect(p.x(-121.02)).toBeCloseTo(590);
    expect(p.y(44.01)).toBeCloseTo(10); // north at the top
    expect(p.y(44)).toBeGreaterThan(p.y(44.01));
  });
  it('corrects east-west scale for the map’s own latitude', () => {
    const near = project([square(0, 0, 1)], 600, 0)!;
    const far = project([square(0, 60, 1)], 600, 0)!;
    expect(far.height).toBeGreaterThan(near.height * 1.9); // a degree of longitude is half as wide at 60°
  });
  it('draws nothing without boundaries', () => {
    expect(project([])).toBeNull();
  });
});
