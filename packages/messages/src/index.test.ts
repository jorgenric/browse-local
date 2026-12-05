import { describe, expect, it } from 'vitest';
import en from './en.json' with { type: 'json' };
import { t } from './index.ts';

describe('messages', () => {
  it('fills placeholders', () => {
    expect(t('home.lede', { community: 'Riverton' })).toBe(
      'The independent shops of Riverton, before you order online.',
    );
  });
  it('leaves unknown placeholders as written', () => {
    expect(t('home.lede')).toBe('The independent shops of {community}, before you order online.');
  });
  it('has no empty messages', () => {
    expect(Object.entries(en).filter(([, v]) => !v.trim())).toEqual([]);
  });
});
