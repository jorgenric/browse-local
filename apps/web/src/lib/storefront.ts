// Illustrated storefronts (from the shopper prototype), drawn from a small description so pages and the street view
// don't carry full SVG for every shop (decision 0031). The same description always draws the same building: the shop's
// id picks the walls, trim, roof, awning stripes, door side and brick. Claimed shops get lit windows. Runs on the
// server and in the browser.

export interface StorefrontDescription {
  /** A stable id (the shop's), which picks the building's look. */
  seed: string;
  name: string;
  /** The category's color, for the awning. */
  color: string;
  /** Up to three icons for the shop window. */
  glyphs: string[];
  /** Claimed shops have lit windows. */
  lit: boolean;
}

export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const WALLS = ['#e8d8c4', '#d9c2a6', '#c9d3d8', '#e3cfc7', '#d4dcc8', '#e6dcc0', '#cbbfb0', '#d8cbe0'];
const TRIMS = ['#5b4636', '#3e4a52', '#6b3f3f', '#40513b', '#4b3f5c', '#2f3b3f'];
const ROOFS = ['flat', 'cornice', 'gable', 'stepped'] as const;

// The sign: one line when the name fits at a readable size, otherwise a double-height sign with the name split into two
// balanced lines. Widths are estimated (bold Georgia runs about 0.6em a character); a line still too wide is squeezed
// to fit with textLength rather than spilling off the sign.
const SIGN_W = 156,
  CH = 0.6,
  SINGLE_MIN = 12.5,
  SIGN_MAX = 15;
const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const fitSize = (t: string, max: number) => Math.max(8.5, Math.min(max, SIGN_W / (t.length * CH)));
export function signLines(full: string): string[] {
  if (fitSize(full, SIGN_MAX) >= SINGLE_MIN || !full.includes(' ')) return [clip(full, 30)];
  const words = full.split(' ');
  let best: [string, string] = [full, ''];
  let worst = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(a.length, b.length);
    if (w < worst) {
      worst = w;
      best = [a, b];
    }
  }
  return best.map((t) => clip(t, 24));
}

export function storefrontSvg(d: StorefrontDescription, label = ''): string {
  const h = hash(d.seed);
  const pick = <T>(arr: readonly T[], salt: number) => arr[(h >>> salt) % arr.length]!;
  const wall = pick(WALLS, 1);
  const trim = pick(TRIMS, 5);
  const roof = pick(ROOFS, 9);
  const striped = (h >>> 13) % 2 === 0;
  const doorLeft = (h >>> 15) % 2 === 0;
  const brick = (h >>> 17) % 4 === 0;
  const id = `sf${h.toString(36)}`;
  const awning = esc(d.color);
  const winX = doorLeft ? 64 : 18,
    winW = 118,
    doorX = doorLeft ? 20 : 150;
  const lines = signLines(d.name);
  const double = lines.length > 1;
  const size = Math.min(...lines.map((t) => fitSize(t, double ? 13.5 : SIGN_MAX)));
  const signY = double ? 93 : 100,
    signH = double ? 33 : 24;
  const text = lines
    .map((t, i) => {
      const squeeze = t.length * CH * size > SIGN_W ? ` textLength="${SIGN_W}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<text x="100" y="${double ? signY + 14 + i * 14 : 116.5}" text-anchor="middle" font-size="${size.toFixed(2)}" font-family="Georgia, 'Times New Roman', serif" font-weight="700" fill="#fbf6ec" letter-spacing="0.3"${squeeze}>${esc(t)}</text>`;
    })
    .join('');
  const glass = d.lit
    ? '<stop offset="0" stop-color="#fff2c7"/><stop offset="1" stop-color="#f7d58a"/>'
    : '<stop offset="0" stop-color="#cfdde3"/><stop offset="1" stop-color="#9fb4bd"/>';
  const windows = [34, 86, 138]
    .map(
      (x) =>
        `<rect x="${x}" y="56" width="28" height="34" rx="2" fill="${d.lit ? '#f3dfa0' : '#b9c9cf'}" stroke="${trim}" stroke-width="3"/><line x1="${x + 14}" y1="56" x2="${x + 14}" y2="90" stroke="${trim}" stroke-width="2"/>`,
    )
    .join('');
  const glyphs = d.glyphs
    .slice(0, 3)
    .map(
      (g, i) =>
        `<text x="${winX + 22 + i * 37}" y="203" font-size="22" text-anchor="middle" opacity="${d.lit ? 1 : 0.8}">${esc(g)}</text>`,
    )
    .join('');
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true" focusable="false"';
  return (
    `<svg class="storefront" viewBox="0 0 200 230" preserveAspectRatio="xMidYMax meet" ${a11y}>` +
    `<defs><pattern id="${id}s" width="16" height="10" patternUnits="userSpaceOnUse"><rect width="8" height="10" fill="${awning}"/><rect x="8" width="8" height="10" fill="#f6efe4"/></pattern>` +
    `<pattern id="${id}b" width="20" height="10" patternUnits="userSpaceOnUse"><rect width="20" height="10" fill="${wall}"/><path d="M0 0H20M0 5H20M10 0V5M0 5V10M20 5V10" stroke="#00000018" stroke-width="1"/></pattern>` +
    `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1">${glass}</linearGradient></defs>` +
    (roof === 'gable' ? `<polygon points="6,52 100,8 194,52" fill="${trim}"/>` : '') +
    (roof === 'stepped' ? `<path d="M6 40 H40 V28 H70 V16 H130 V28 H160 V40 H194 V52 H6 Z" fill="${trim}"/>` : '') +
    `<rect x="10" y="40" width="180" height="190" fill="${brick ? `url(#${id}b)` : wall}"/>` +
    (roof === 'cornice' ? `<rect x="4" y="34" width="192" height="12" fill="${trim}"/>` : '') +
    (roof === 'flat' ? `<rect x="8" y="36" width="184" height="6" fill="${trim}"/>` : '') +
    windows +
    `<rect x="16" y="${signY}" width="168" height="${signH}" rx="3" fill="${trim}"/>${text}` +
    `<path d="M12 128 H188 L196 150 H4 Z" fill="${striped ? `url(#${id}s)` : awning}"/>` +
    `<path d="M4 150 Q14 158 24 150 Q34 158 44 150 Q54 158 64 150 Q74 158 84 150 Q94 158 104 150 Q114 158 124 150 Q134 158 144 150 Q154 158 164 150 Q174 158 184 150 Q190 155 196 150" fill="${awning}"/>` +
    `<rect x="${winX}" y="160" width="${winW}" height="56" rx="2" fill="url(#${id}g)" stroke="${trim}" stroke-width="4"/>` +
    `<line x1="${winX + winW / 2}" y1="160" x2="${winX + winW / 2}" y2="216" stroke="${trim}" stroke-width="2"/>${glyphs}` +
    (d.lit ? '' : `<rect x="${winX + 4}" y="164" width="${winW - 8}" height="6" fill="#ffffff55"/>`) +
    `<rect x="${doorX}" y="160" width="30" height="62" rx="2" fill="${trim}"/><rect x="${doorX + 5}" y="166" width="20" height="26" rx="1" fill="${d.lit ? '#f7d58a' : '#9fb4bd'}"/><circle cx="${doorX + 24}" cy="198" r="2" fill="#e9c46a"/>` +
    `<rect x="0" y="222" width="200" height="8" fill="#9a9187"/>` +
    (d.lit ? `<ellipse cx="${winX + winW / 2}" cy="226" rx="${winW / 2}" ry="4" fill="#f7d58a" opacity="0.55"/>` : '') +
    `</svg>`
  );
}
