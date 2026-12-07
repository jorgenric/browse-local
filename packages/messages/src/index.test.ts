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

describe('translations', async () => {
  const { checkCatalog, fromCsv, toCsv } = await import('./check.ts');
  const { registerCatalog, setLocale, currentLocale } = await import('./index.ts');

  it('uses the instance language, with English for anything missing', () => {
    registerCatalog('xx', { 'site.home': 'Inicio', 'home.lede': 'Las tiendas de {community}.' });
    setLocale('xx');
    expect(t('site.home')).toBe('Inicio');
    expect(t('home.lede', { community: 'Riverton' })).toBe('Las tiendas de Riverton.');
    expect(t('nav.signin')).toBe(en['nav.signin']);
    setLocale('nope');
    expect(currentLocale()).toBe('en');
    setLocale('en');
  });

  it('flags unknown keys and changed placeholders, and counts what is translated', () => {
    const source = { a: 'Hello {name}', b: 'Bye', c: 'In {place}' };
    const r = checkCatalog(source, { a: 'Hola {nombre}', b: 'Adiós', z: 'extra' });
    expect(r.unknownKeys).toEqual(['z']);
    expect(r.placeholderProblems).toEqual([{ key: 'a', missing: ['name'], extra: ['nombre'] }]);
    expect(r.missing).toEqual(['c']);
    expect(r.coverage).toBeCloseTo(2 / 3);
  });

  it('round-trips a spreadsheet, quotes and line breaks included', () => {
    const source = { a: 'Say "hi", {name}', b: 'Line one\nline two', c: 'Untranslated' };
    const csv = toCsv(source, { a: 'Di "hola", {name}', b: 'Línea uno\nlínea dos' });
    expect(fromCsv(csv)).toEqual({ a: 'Di "hola", {name}', b: 'Línea uno\nlínea dos' });
    expect(fromCsv(csv.replace(/\n/g, '\r\n').replace('Línea uno\r\nlínea dos', 'Línea uno\nlínea dos'))).toMatchObject(
      { a: 'Di "hola", {name}' },
    );
  });

  it('keeps every shipped translation valid', async () => {
    const { LOCALES } = await import('./locales/index.ts');
    for (const [code, catalog] of Object.entries(LOCALES)) {
      const r = checkCatalog(en, catalog as Record<string, string>);
      expect(r.unknownKeys, code).toEqual([]);
      expect(r.placeholderProblems, code).toEqual([]);
    }
  });
});
