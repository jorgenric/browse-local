import { describe, expect, it } from 'vitest';
import {
  canPublish,
  cleanList,
  draftFrom,
  draftHours,
  missing,
  normalizeDraft,
  paragraphs,
  renderFreeform,
} from './content.ts';
import { THEMES, contrast, themeStyle } from './themes.ts';

describe('cleanList', () => {
  it('cleans a pasted list', () => {
    const pasted = '- Sock yarn\n• Knitting needles\n1. Pattern books\n2) sock yarn\n\nCrochet hooks\t$4.99\tSKU-1';
    expect(cleanList(pasted, 10, 60)).toEqual(['Sock yarn', 'Knitting needles', 'Pattern books', 'Crochet hooks']);
  });
  it('keeps at most the limit and shortens long lines at a word', () => {
    expect(cleanList(['a', 'b', 'c'], 2, 60)).toEqual(['a', 'b']);
    expect(cleanList('Hand-dyed merino wool from local farms', 1, 20)).toEqual(['Hand-dyed merino']);
  });
  it('ignores things that are not lists', () => {
    expect(cleanList(42, 5, 10)).toEqual([]);
  });
});

describe('paragraphs', () => {
  it('splits on blank lines and drops empty ones', () => {
    expect(paragraphs('We opened in 1998.\n\n\nMy aunt   started it.\n')).toEqual([
      'We opened in 1998.',
      'My aunt started it.',
    ]);
  });
});

describe('normalizeDraft', () => {
  it('gives a valid draft from nothing', () => {
    const d = normalizeDraft(undefined);
    expect(d.theme).toBe('classic');
    expect(d.hours).toBeNull();
    expect(canPublish(d)).toBe(false);
  });
  it('trims, limits and rejects unknown themes', () => {
    const d = normalizeDraft({
      tagline: '  Yarn\nfor   everyone ',
      theme: 'neon',
      ownerLine: '“Come say hi”',
      knownFor: 'a\nb',
    });
    expect(d.tagline).toBe('Yarn for everyone');
    expect(d.theme).toBe('classic');
    expect(d.ownerLine).toBe('Come say hi');
    expect(d.knownFor).toEqual(['a', 'b']);
    expect(normalizeDraft({ tagline: 'x'.repeat(500) }).tagline).toHaveLength(120);
  });
  it('keeps valid hours and treats bad days as closed', () => {
    const day = (open: string, close: string) => ({ open, close, closed: false });
    const d = normalizeDraft({
      hours: [
        day('09:00', '17:00'),
        day('09:00', '17:00'),
        day('25:00', '17:00'),
        day('17:00', '09:00'),
        day('10:00', '24:00'),
        { closed: true },
        {},
      ],
    });
    expect(d.hours!.map((h) => h.closed)).toEqual([false, false, true, true, false, true, true]);
    expect(draftHours(d)).toBe('Mo-Tu 09:00-17:00; We-Th off; Fr 10:00-24:00; Sa-Su off');
  });
  it('treats a week with no open days as no hours', () => {
    expect(normalizeDraft({ hours: Array(7).fill({ closed: true }) }).hours).toBeNull();
  });
});

describe('draftFrom', () => {
  it('starts from published content and stored hours', () => {
    const d = draftFrom({ tagline: 'Books', story: ['One', 'Two'], theme: { key: 'harbor' } }, 'Mo-Sa 10:00-18:00');
    expect(d.tagline).toBe('Books');
    expect(d.story).toEqual(['One', 'Two']);
    expect(d.theme).toBe('harbor');
    expect(d.hours![6]!.closed).toBe(true);
    expect(draftFrom(null, null).hours).toBeNull();
  });
});

describe('missing', () => {
  it('lists what a page still needs, by step', () => {
    const d = normalizeDraft({ tagline: 'Yarn' });
    const m = missing(d, { storefront: false, interior: true, owner: true, items: 2 });
    expect(m.map((x) => x.key)).toEqual(['hours', 'storefront', 'story', 'knownFor', 'access']);
  });
});

describe('renderFreeform', () => {
  it('escapes everything first', () => {
    const html = renderFreeform('<script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });
  it('allows only http links, opening in a new tab', () => {
    expect(renderFreeform('[Our zine](https://example.org/zine)')).toBe(
      '<p><a href="https://example.org/zine" target="_blank" rel="noopener nofollow ugc">Our zine</a></p>',
    );
    expect(renderFreeform('[x](javascript:alert(1))')).not.toContain('href');
    expect(renderFreeform('[x](https://e.org/" onclick="y)')).not.toContain('onclick="');
  });
  it('renders headings, lists, emphasis and paragraphs', () => {
    expect(
      renderFreeform('## Classes\n- **Mondays**: beginners\n- *Thursdays*: socks\n\nAsk at the till.\nOr call.'),
    ).toBe(
      '<h3>Classes</h3><ul><li><strong>Mondays</strong>: beginners</li><li><em>Thursdays</em>: socks</li></ul><p>Ask at the till.<br>Or call.</p>',
    );
    expect(renderFreeform('1. One\n2. Two')).toBe('<ol><li>One</li><li>Two</li></ol>');
  });
});

describe('themes', () => {
  it('keep body and secondary text readable on every surface', () => {
    for (const t of THEMES) {
      for (const bg of [t.vars.bg, t.vars.surface, t.vars.surface2]) {
        expect(contrast(t.vars.ink, bg), `${t.key} ink`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.vars.ink2, bg), `${t.key} ink-2`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(t.vars.accentInk, t.vars.accent), `${t.key} accent`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('sets custom properties, falling back to Classic', () => {
    expect(themeStyle('nope')).toContain('--accent:#b5532a');
    expect(themeStyle('night')).toContain('--bg:#1c1a20');
  });
});
