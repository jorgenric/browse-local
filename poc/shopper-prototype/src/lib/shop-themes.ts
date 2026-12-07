// Owner page styling (T-19): a choice of color themes, a logo, and a free text section, all within the
// fixed page structure. A theme only sets colors and the heading font on the owner's part of the page; the
// layout and the standard sections (hours, what they carry, how to visit, accessibility) never change.

export type ThemeKey = 'classic' | 'harbor' | 'orchard' | 'ember' | 'blossom' | 'studio' | 'sunshine' | 'night';

export interface ShopTheme {
  key: ThemeKey;
  name: string;
  note: string;       // what it suits, shown in the builder
  vars: { bg: string; surface: string; surface2: string; ink: string; ink2: string; line: string; accent: string; accentInk: string };
  heading: string;    // font for the shop name and section headings
}

const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SLAB = "Rockwell, 'Roboto Slab', 'Courier New', Georgia, serif";
const ROUND = "'Trebuchet MS', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";

export const THEMES: ShopTheme[] = [
  { key: 'classic', name: 'Classic', note: "Browse Local's own warm colors", heading: SERIF,
    vars: { bg: '#f7f2ea', surface: '#fffdf9', surface2: '#efe7da', ink: '#2b2723', ink2: '#5d564e', line: '#ddd2c2', accent: '#b5532a', accentInk: '#ffffff' } },
  { key: 'harbor', name: 'Harbor', note: 'Navy and sand: hardware, marine, outdoor', heading: SLAB,
    vars: { bg: '#eef1f4', surface: '#ffffff', surface2: '#dfe5ec', ink: '#14243a', ink2: '#4a5a6e', line: '#c9d3de', accent: '#1f4e79', accentInk: '#ffffff' } },
  { key: 'orchard', name: 'Orchard', note: 'Leaf green and cream: plants, groceries, garden', heading: SERIF,
    vars: { bg: '#f3f5ec', surface: '#fffef8', surface2: '#e4ead6', ink: '#1f2a1c', ink2: '#56634f', line: '#d2dbc2', accent: '#3d7a3a', accentInk: '#ffffff' } },
  { key: 'ember', name: 'Ember', note: 'Brick red and warm brown: bakeries, kitchens, records', heading: SLAB,
    vars: { bg: '#f8efe9', surface: '#fffaf6', surface2: '#f0dfd3', ink: '#2e1a14', ink2: '#6b4d42', line: '#e3cbbd', accent: '#a83224', accentInk: '#ffffff' } },
  { key: 'blossom', name: 'Blossom', note: 'Rose and plum: gifts, beauty, flowers', heading: SERIF,
    vars: { bg: '#fbf0f3', surface: '#ffffff', surface2: '#f5dde4', ink: '#2c1622', ink2: '#6d4d5c', line: '#ecc9d4', accent: '#a3376a', accentInk: '#ffffff' } },
  { key: 'studio', name: 'Studio', note: 'Black and white, plain type: design, art, fashion', heading: SANS,
    vars: { bg: '#f4f4f2', surface: '#ffffff', surface2: '#e8e8e5', ink: '#111111', ink2: '#555555', line: '#d4d4d0', accent: '#111111', accentInk: '#ffffff' } },
  { key: 'sunshine', name: 'Sunshine', note: 'Yellow and teal, friendly type: toys, games, crafts', heading: ROUND,
    vars: { bg: '#fff8dc', surface: '#fffdf2', surface2: '#fbeeb8', ink: '#1d2b2b', ink2: '#4f6262', line: '#efdf9f', accent: '#0f7f7a', accentInk: '#ffffff' } },
  { key: 'night', name: 'Night market', note: 'Dark with gold: vintage, bars, music, curiosities', heading: SERIF,
    vars: { bg: '#1c1a20', surface: '#26232b', surface2: '#322e38', ink: '#f4ede2', ink2: '#bfb5a8', line: '#3f3a46', accent: '#e0b14a', accentInk: '#1c1a20' } },
];

export const themeOf = (key?: string): ShopTheme => THEMES.find((t) => t.key === key) ?? THEMES[0];

// The theme as CSS custom properties, set on the owner page's wrapper so every style inside picks it up.
export const themeStyle = (key?: string) => {
  const t = themeOf(key), v = t.vars;
  return `--bg:${v.bg};--surface:${v.surface};--surface-2:${v.surface2};--ink:${v.ink};--ink-2:${v.ink2};--line:${v.line};--accent:${v.accent};--accent-ink:${v.accentInk};--op-heading:${t.heading};`;
};

// ---- Free text ---------------------------------------------------------------------------------
// Owners write with a small set of marks, shown on the toolbar: ## heading, **bold**, *italic*, "- " lists,
// "1. " numbered lists, [link text](https://…). Everything is escaped first, so no HTML, scripts or embeds
// get through; links must be http(s) and open in a new tab.
export const FREEFORM_MAX = 3000;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function inline(s: string): string {
  let out = esc(s);
  out = out.replace(/\[([^\]]{1,120})\]\((https?:\/\/[^\s)]{1,300})\)/g, (_m, text, href) => `<a href="${href}" target="_blank" rel="noopener nofollow">${text} ↗</a>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out;
}
export function renderFreeform(src: string): string {
  const lines = src.slice(0, FREEFORM_MAX).replace(/\r/g, '').split('\n');
  const html: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null, para: string[] = [];
  const flushPara = () => { if (para.length) { html.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const flushList = () => { if (list) { html.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^#{1,3}\s+(.*)$/), ul = line.match(/^\s*[-*•]\s+(.*)$/), ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (h) { flushPara(); flushList(); html.push(`<h3>${inline(h[1])}</h3>`); continue; }
    if (ul || ol) {
      flushPara();
      const tag = ul ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push((ul ?? ol)![1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return html.join('');
}
