import { describe, expect, it } from 'vitest';
import { buildSeedPrompt, exampleSeed } from './seed-prompt.ts';
import { parseSeed, screenShops } from './seed.ts';

const categories = [
  { id: 'tools', label: 'Tools', carries: 'tools and hardware' },
  { id: 'crafts', label: 'Crafts', carries: 'yarn, fabric and art supplies' },
];

describe('buildSeedPrompt', () => {
  it("uses the instance's own place, area and categories", () => {
    const p = buildSeedPrompt({
      community: 'Riverton',
      region: 'Oregon',
      area: 'Old Mill and Harbor Heights',
      known: 'Main St has a cluster',
      categories,
    });
    expect(p).toContain('Browse Local for Riverton, Oregon');
    expect(p).toContain('Old Mill and Harbor Heights.');
    expect(p).toContain('What the admins already know: Main St has a cluster');
    expect(p).toContain('- Crafts: yarn, fabric and art supplies');
    expect(p).toContain('"category": "One of: tools, crafts"');
    expect(p).toContain('Restaurants, cafés and bars');
    expect(p).not.toMatch(/Portland|Stark St|\(503\)/);
  });
  it('covers the whole community when no area is given', () => {
    expect(buildSeedPrompt({ community: 'Riverton', region: '', area: ' ', known: '', categories })).toContain(
      'all of Riverton.',
    );
  });
});

describe('exampleSeed', () => {
  it('parses, and screens as ready and missing a second source', () => {
    const { file, errors } = parseSeed(JSON.stringify(exampleSeed(categories)));
    expect(errors).toEqual([]);
    const screened = screenShops(file!, ['old-town', 'riverside'], ['tools', 'crafts'], []);
    expect(screened.map((s) => s.status)).toEqual(['ready', 'ready']);
  });
});
