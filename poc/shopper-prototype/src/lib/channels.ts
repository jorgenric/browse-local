// "Stay in touch" and "Where else to find you": the shop's own channels, rather than a Browse Local
// follow feature. Shared by static shop pages, owner-built pages and the storefront builder.
// Review sites (Yelp, Google reviews) and wholesale platforms (Faire) are deliberately not offered:
// the concept has no public ratings, and wholesale isn't for shoppers.

export interface Channel { kind: string; label: string; url: string; handle?: string }
export interface LinkDraft { platform: string; url: string; label?: string }

export interface Platform {
  key: string; label: string; group: string;
  host?: RegExp;                 // what a link for this platform looks like; omitted = any site
  handle?: (h: string) => string; // turn "@name" into a link
  showHandle?: boolean;
  placeholder: string;
}

export const PLATFORM_GROUPS = ['Stay in touch', 'Social', 'Shop online', 'Local', 'Other'];

export const PLATFORMS: Platform[] = [
  { key: 'newsletter', label: 'Newsletter', group: 'Stay in touch', placeholder: 'https://yourshop.substack.com or your sign-up page' },
  { key: 'events', label: 'Events calendar', group: 'Stay in touch', placeholder: 'https://www.eventbrite.com/o/yourshop' },
  { key: 'instagram', label: 'Instagram', group: 'Social', host: /(^|\.)instagram\.com$/i, handle: (h) => `https://www.instagram.com/${h}`, showHandle: true, placeholder: '@yourshop or https://instagram.com/yourshop' },
  { key: 'facebook', label: 'Facebook', group: 'Social', host: /(^|\.)(facebook\.com|fb\.com)$/i, handle: (h) => `https://www.facebook.com/${h}`, placeholder: 'https://facebook.com/yourshop' },
  { key: 'tiktok', label: 'TikTok', group: 'Social', host: /(^|\.)tiktok\.com$/i, handle: (h) => `https://www.tiktok.com/@${h}`, showHandle: true, placeholder: '@yourshop' },
  { key: 'pinterest', label: 'Pinterest', group: 'Social', host: /(^|\.)pinterest\.[a-z.]+$/i, handle: (h) => `https://www.pinterest.com/${h}`, placeholder: 'https://pinterest.com/yourshop' },
  { key: 'youtube', label: 'YouTube', group: 'Social', host: /(^|\.)(youtube\.com|youtu\.be)$/i, handle: (h) => `https://www.youtube.com/@${h}`, placeholder: 'https://youtube.com/@yourshop' },
  { key: 'threads', label: 'Threads', group: 'Social', host: /(^|\.)threads\.(net|com)$/i, handle: (h) => `https://www.threads.net/@${h}`, showHandle: true, placeholder: '@yourshop' },
  { key: 'bluesky', label: 'Bluesky', group: 'Social', host: /(^|\.)bsky\.app$/i, handle: (h) => `https://bsky.app/profile/${h.includes('.') ? h : `${h}.bsky.social`}`, showHandle: true, placeholder: '@yourshop.bsky.social' },
  { key: 'store', label: 'Online store', group: 'Shop online', placeholder: 'https://yourshop.com/shop (Shopify, Square Online, Big Cartel…)' },
  { key: 'etsy', label: 'Etsy shop', group: 'Shop online', host: /(^|\.)etsy\.com$/i, handle: (h) => `https://www.etsy.com/shop/${h}`, placeholder: 'https://etsy.com/shop/YourShop' },
  { key: 'ebay', label: 'eBay store', group: 'Shop online', host: /(^|\.)ebay\.com$/i, handle: (h) => `https://www.ebay.com/str/${h}`, placeholder: 'https://ebay.com/str/yourshop' },
  { key: 'nextdoor', label: 'Nextdoor page', group: 'Local', host: /(^|\.)nextdoor\.com$/i, placeholder: 'https://nextdoor.com/pages/yourshop' },
  { key: 'other', label: 'Other link', group: 'Other', placeholder: 'https://…' },
];
export const MAX_LINKS = 8;
const byKey = new Map(PLATFORMS.map((p) => [p.key, p]));

// Share buttons, embeds, review sites and wholesale aren't the shop's own channel.
const SKIP = /sharer|share\.php|\/share|intent\/|plugins|dialog|\/tr\?|yelp\.|google\.|maps\.|faire\.com/i;

const withHttp = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
const hostOf = (u: string) => { try { return new URL(withHttp(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };
const handleOf = (url: string) => url.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()?.replace(/^@/, '') ?? '';

// Normalize what an owner typed: "@name" becomes a full link for platforms that have handles.
export function normalizeLink(platform: string, raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  const p = byKey.get(platform);
  // "@name", or a bare name with no dots or slashes, is a handle; anything else is a web address.
  const looksLikeHandle = v.startsWith('@') || /^[\w-]+$/.test(v);
  if (p?.handle && looksLikeHandle) return p.handle(v.replace(/^@/, ''));
  return withHttp(v);
}

// A short warning if a link doesn't look like the platform chosen (shown to the owner only).
export function checkLink(platform: string, raw: string): string | null {
  if (!raw.trim()) return null;
  const url = normalizeLink(platform, raw);
  const host = hostOf(url);
  if (!host || !host.includes('.')) return "That doesn't look like a web address.";
  if (SKIP.test(url)) return 'Review sites and share buttons aren\'t shown here.';
  const p = byKey.get(platform);
  if (p?.host && !p.host.test(host)) return `That doesn't look like ${/^[AEIOU]/i.test(p.label) ? 'an' : 'a'} ${p.label} link.`;
  return null;
}

// Sort found or typed URLs into platforms (for prefilling the builder from links found on the shop's website).
export function classify(url: string): LinkDraft | null {
  if (!url || SKIP.test(url)) return null;
  const host = hostOf(url);
  const p = PLATFORMS.find((x) => x.host && x.host.test(host));
  return p ? { platform: p.key, url: url.replace(/\/+$/, '') } : null;
}
export function linksFromUrls(urls: string[]): LinkDraft[] {
  const out: LinkDraft[] = [];
  for (const u of urls) {
    const l = classify(u);
    if (l && !out.some((x) => x.platform === l.platform)) out.push(l);
  }
  return out.slice(0, MAX_LINKS);
}

// The public list: newsletter and events first, then social, online shops, local, other, website last.
export function channels(opts: { website?: string | null; links?: LinkDraft[]; social?: string[] }): Channel[] {
  const links = [...(opts.links ?? []), ...linksFromUrls(opts.social ?? [])];
  const out: Channel[] = [];
  const seenUrl = new Set<string>();
  for (const l of links) {
    const p = byKey.get(l.platform);
    const url = normalizeLink(l.platform, l.url);
    if (!p || !url || checkLink(l.platform, l.url) || seenUrl.has(url.toLowerCase())) continue;
    if (!opts.links?.length && out.some((c) => c.kind === p.key)) continue; // one per platform for auto-found links
    seenUrl.add(url.toLowerCase());
    out.push({ kind: p.key, label: p.key === 'other' ? (l.label?.trim() || hostOf(url)) : p.label, url, handle: p.showHandle ? `@${handleOf(url)}` : undefined });
  }
  out.sort((a, b) => PLATFORM_GROUPS.indexOf(byKey.get(a.kind)!.group) - PLATFORM_GROUPS.indexOf(byKey.get(b.kind)!.group));
  const list = out.slice(0, MAX_LINKS);
  if (opts.website && !seenUrl.has(opts.website.toLowerCase())) list.push({ kind: 'website', label: 'Website', url: opts.website });
  return list;
}
