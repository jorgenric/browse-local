import { describe, expect, it } from 'vitest';
import { slugify } from './slug.ts';

describe('slugify', () => {
  it('joins words with hyphens', () => {
    expect(slugify('Parkrose Hardware')).toBe('parkrose-hardware');
  });
  it('drops apostrophes instead of splitting on them', () => {
    expect(slugify("Ed's House of Gems")).toBe('eds-house-of-gems');
    expect(slugify('Sullivan’s Gulch')).toBe('sullivans-gulch');
  });
  it('removes accents', () => {
    expect(slugify('St. Honoré Boulangerie')).toBe('st-honore-boulangerie');
  });
  it('spells out ampersands', () => {
    expect(slugify('Artist & Craftsman Supply')).toBe('artist-and-craftsman-supply');
  });
  it('collapses punctuation and trims hyphens', () => {
    expect(slugify('  Mt. Scott-Arleta!  ')).toBe('mt-scott-arleta');
  });
  it('gives an empty string when nothing usable is left', () => {
    expect(slugify('★ — ★')).toBe('');
  });
});
