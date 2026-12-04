// What owners write in the storefront builder (B-30): limits, cleaning, and a safe renderer for the free text section.
// The web app saves whatever passes normalizeDraft and shows it as plain text, except the free text, which goes
// through renderFreeform: everything is escaped first, so no HTML, scripts or embeds get through.
import { fromOsmHours, toOsmHours, type DayHours } from './hours.ts';
import { THEMES, type ThemeKey } from './themes.ts';

export const CONTENT_LIMITS = {
  tagline: 120,
  storyParagraphs: 6,
  paragraph: 800,
  ownerLine: 200,
  listItems: 8,
  listItem: 60,
  moreItems: 200,
  moreItem: 80,
  visitField: 300,
  freeform: 3000,
  featuredItems: 12,
  itemTitle: 80,
  itemCaption: 160,
} as const;

export interface Draft {
  tagline: string;
  story: string[];
  ownerLine: string;
  knownFor: string[];
  unexpected: string[];
  moreItems: string[];
  visit: { parking: string; transit: string; access: string; calls: string };
  hours: DayHours[] | null;
  theme: ThemeKey;
  freeform: string;
}

// Control characters other than newline and tab are dropped: they can't be typed and only cause trouble.
const str = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v : '')
    .replace(/\r/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '')
    .trim()
    .slice(0, max);

/**
 * One item per line, as pasted from anywhere: keeps the first cell of a spreadsheet row, strips bullets and numbering,
 * drops blanks and duplicates (ignoring case), shortens long lines at a word, and keeps at most `max` items.
 */
export function cleanList(input: unknown, max: number, maxLength: number): string[] {
  const lines = Array.isArray(input) ? input.map(String) : typeof input === 'string' ? input.split(/\n/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of lines) {
    let item = raw
      .split('\t')[0]!
      .replace(/^\s*(?:[-*•·◦▪]|\d+[.)]|[a-z][.)](?=\s))\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (item.length > maxLength)
      item =
        item
          .slice(0, maxLength)
          .replace(/\s+\S*$/, '')
          .trim() || item.slice(0, maxLength);
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

/** Paragraphs from text with blank lines between them, or from a list. */
export function paragraphs(input: unknown): string[] {
  const text = Array.isArray(input) ? input.map(String).join('\n\n') : typeof input === 'string' ? input : '';
  return text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, CONTENT_LIMITS.paragraph),
    )
    .filter(Boolean)
    .slice(0, CONTENT_LIMITS.storyParagraphs);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function cleanHours(input: unknown): DayHours[] | null {
  if (!Array.isArray(input) || input.length !== 7) return null;
  const days = input.map((d) => {
    const o = (d ?? {}) as Record<string, unknown>;
    const open = typeof o.open === 'string' && TIME.test(o.open) ? o.open : '';
    const close = typeof o.close === 'string' && (TIME.test(o.close) || o.close === '24:00') ? o.close : '';
    const closed = o.closed === true || !open || !close || close <= open;
    return closed ? { open: '', close: '', closed: true } : { open, close, closed: false };
  });
  return days.every((d) => d.closed) ? null : days;
}

/** Any input (a form, autosaved JSON, an old draft) as a valid draft. */
export function normalizeDraft(input: unknown): Draft {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const v = (o.visit && typeof o.visit === 'object' ? o.visit : {}) as Record<string, unknown>;
  const L = CONTENT_LIMITS;
  return {
    tagline: str(o.tagline, L.tagline).replace(/\s+/g, ' '),
    story: paragraphs(o.story),
    ownerLine: str(o.ownerLine, L.ownerLine)
      .replace(/\s+/g, ' ')
      .replace(/^["“]|["”]$/g, ''),
    knownFor: cleanList(o.knownFor, L.listItems, L.listItem),
    unexpected: cleanList(o.unexpected, L.listItems, L.listItem),
    moreItems: cleanList(o.moreItems, L.moreItems, L.moreItem),
    visit: {
      parking: str(v.parking, L.visitField),
      transit: str(v.transit, L.visitField),
      access: str(v.access, L.visitField),
      calls: str(v.calls, L.visitField),
    },
    hours: cleanHours(o.hours),
    theme: THEMES.some((t) => t.key === o.theme) ? (o.theme as ThemeKey) : 'classic',
    freeform: str(o.freeform, L.freeform),
  };
}

/** A starting draft from what's already published, plus the shop's stored hours. */
export function draftFrom(
  content: (Partial<Omit<Draft, 'hours' | 'theme'>> & { theme?: unknown }) | null,
  hours: string | null,
): Draft {
  return normalizeDraft({
    ...content,
    theme: (content?.theme as { key?: string } | undefined)?.key ?? content?.theme,
    hours: fromOsmHours(hours),
  });
}

export const draftHours = (d: Draft): string | null => (d.hours ? toOsmHours(d.hours) : null);

export type Step = 'basics' | 'front' | 'inside' | 'who' | 'carry' | 'visit' | 'style';
export const STEPS: Step[] = ['basics', 'front', 'inside', 'who', 'carry', 'visit', 'style'];

/** What's still missing, for the builder's progress meter. Nothing is required to publish except a tagline. */
export function missing(
  d: Draft,
  has: { storefront: boolean; interior: boolean; owner: boolean; items: number },
): Array<{ step: Step; key: string }> {
  const out: Array<{ step: Step; key: string }> = [];
  if (!d.tagline) out.push({ step: 'basics', key: 'tagline' });
  if (!d.hours) out.push({ step: 'basics', key: 'hours' });
  if (!has.storefront) out.push({ step: 'front', key: 'storefront' });
  if (!has.interior) out.push({ step: 'inside', key: 'interior' });
  if (!d.story.length) out.push({ step: 'who', key: 'story' });
  if (!has.owner) out.push({ step: 'who', key: 'owner' });
  if (!d.knownFor.length) out.push({ step: 'carry', key: 'knownFor' });
  if (has.items === 0) out.push({ step: 'carry', key: 'items' });
  if (!d.visit.access) out.push({ step: 'visit', key: 'access' });
  return out;
}

export const canPublish = (d: Draft): boolean => d.tagline.length > 0;

// ---- Free text ------------------------------------------------------------------------------------------------------
// A small set of marks, shown on the builder's toolbar: ## heading, **bold**, *italic*, "- " lists, "1. " numbered
// lists, [link text](https://…). Links must be http(s), and open in a new tab without passing on the page.

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function inline(s: string): string {
  let out = esc(s);
  out = out.replace(
    /\[([^\]]{1,120})\]\((https?:\/\/[^\s)"'<>]{1,300})\)/g,
    (_m, text: string, href: string) => `<a href="${href}" target="_blank" rel="noopener nofollow ugc">${text}</a>`,
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out;
}

export function renderFreeform(src: string): string {
  const lines = src.slice(0, CONTENT_LIMITS.freeform).replace(/\r/g, '').split('\n');
  const html: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) html.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) html.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = /^#{1,3}\s+(.*)$/.exec(line);
    const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      html.push(`<h3>${inline(h[1]!)}</h3>`);
    } else if (ul || ol) {
      flushPara();
      const tag = ul ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push((ul ?? ol)![1]!);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return html.join('');
}
