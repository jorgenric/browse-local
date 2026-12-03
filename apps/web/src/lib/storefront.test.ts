import { describe, expect, it } from 'vitest';
import { signLines, storefrontSvg } from './storefront.ts';

const d = { seed: 'shop-1', name: 'Mill Hardware', color: '#c0562e', glyphs: ['🔧', '🪚', '🔩'], lit: false };

describe('storefrontSvg', () => {
  it('draws the same building for the same shop', () => {
    expect(storefrontSvg(d)).toBe(storefrontSvg(d));
    expect(storefrontSvg({ ...d, seed: 'shop-2' })).not.toBe(storefrontSvg(d));
  });
  it('escapes names and colors', () => {
    const svg = storefrontSvg({ ...d, name: '<script>alert(1)</script>', color: '"><x' });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('"><x');
  });
  it('is hidden from screen readers unless given a label', () => {
    expect(storefrontSvg(d)).toContain('aria-hidden="true"');
    expect(storefrontSvg(d, 'Mill Hardware storefront')).toContain('role="img" aria-label="Mill Hardware storefront"');
  });
  it('lights claimed shops', () => {
    expect(storefrontSvg({ ...d, lit: true })).toContain('#f7d58a');
  });
});

describe('signLines', () => {
  it('keeps short names on one line and splits long ones evenly', () => {
    expect(signLines('Joe Bike')).toEqual(['Joe Bike']);
    expect(signLines('Portland Running Company')).toEqual(['Portland', 'Running Company']);
  });
});
