// Facts from shops' own websites (B-41, from poc/parkrose-seed-data enrich.mjs): phone, hours and street address,
// from structured data first, then phone links and the page text. Facts only: no copy or images are kept. robots.txt
// is respected, requests go one at a time, social platforms (whose terms ban scraping) are never fetched, and a site
// taken over by spam is marked so its link isn't used.
import type { WebFacts } from './build.ts';
import { USER_AGENT } from './fetch.ts';

const NO_FETCH = /(facebook|instagram|yelp|google|goo\.gl|tiktok|twitter|x\.com|linkedin|nextdoor|business\.site)\./i;
const SPAM = /\b(slot gacor|judi online|togel|situs slot|casino online|daftar)\b/i;
const DAY: Record<string, string> = {
  monday: 'Mo',
  tuesday: 'Tu',
  wednesday: 'We',
  thursday: 'Th',
  friday: 'Fr',
  saturday: 'Sa',
  sunday: 'Su',
};
const ORDER = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const HOURS_RE =
  /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?(\s*(-|–|—|to|through|&|,)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?)*\s*:?\s*(\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?\s*(-|–|—|to)\s*\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)|closed)/gi;

export const cleanText = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
    .replace(/&rsquo;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** schema.org openingHoursSpecification as opening_hours text, e.g. "Mo-Fr 10:00-18:00; Sa 10:00-16:00". */
export function osmHours(specs: unknown): string | null {
  const byTime = new Map<string, string[]>();
  for (const s of ([] as unknown[]).concat(specs) as Array<{ opens?: string; closes?: string; dayOfWeek?: unknown }>) {
    if (!s?.opens || !s?.closes) continue;
    const days = ([] as unknown[])
      .concat(s.dayOfWeek ?? [])
      .map((d) => DAY[String(d).split('/').pop()!.toLowerCase()])
      .filter((d): d is string => !!d);
    const opens = s.opens.slice(0, 5);
    const closes = s.closes.slice(0, 5);
    const time = opens === closes ? 'off' : `${opens}-${closes}`;
    byTime.set(time, [...(byTime.get(time) ?? []), ...days]);
  }
  const parts: string[] = [];
  for (const [time, days] of byTime) {
    const idx = [...new Set(days)].map((d) => ORDER.indexOf(d)).sort((a, b) => a - b);
    const runs: Array<[number, number]> = [];
    for (const i of idx) {
      const last = runs.at(-1);
      if (last && i === last[1] + 1) last[1] = i;
      else runs.push([i, i]);
    }
    parts.push(`${runs.map(([a, b]) => (a === b ? ORDER[a] : `${ORDER[a]}-${ORDER[b]}`)).join(',')} ${time}`);
  }
  return parts.join('; ') || null;
}

const formatPhone = (p: string) => {
  const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : null;
};

/** Facts on one page. `areaCodes` lets a phone number in plain text count, for North American numbers. */
export function extractFacts(html: string, areaCodes: string[] = []): WebFacts & { morePage?: string } {
  const found: WebFacts & { morePage?: string } = {};
  const blocks: Array<Record<string, unknown>> = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) n.forEach(walk);
        else if (n && typeof n === 'object') {
          blocks.push(n as Record<string, unknown>);
          if ((n as Record<string, unknown>)['@graph']) walk((n as Record<string, unknown>)['@graph']);
        }
      };
      walk(JSON.parse(m[1]!));
    } catch {
      // a malformed block
    }
  }
  for (const n of blocks) {
    if (n.telephone && !found.phone) found.phone = formatPhone(String(n.telephone));
    const a = (Array.isArray(n.address) ? n.address[0] : n.address) as { streetAddress?: string } | undefined;
    if (a?.streetAddress && !found.address) found.address = cleanText(String(a.streetAddress));
    if (n.openingHoursSpecification && !found.openingHours) found.openingHours = osmHours(n.openingHoursSpecification);
  }
  const tel = /href=["']tel:([^"']+)["']/i.exec(html);
  if (tel && !found.phone) found.phone = formatPhone(decodeURIComponent(tel[1]!));
  const text = cleanText(html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' '));
  if (!found.phone && areaCodes.length) {
    const m = new RegExp(`\\(?\\b(${areaCodes.join('|')})\\)?[\\s.-]?\\d{3}[\\s.-]?\\d{4}\\b`).exec(text);
    if (m) found.phone = formatPhone(m[0]);
  }
  const hours = [...new Set([...text.matchAll(HOURS_RE)].map((m) => m[0].replace(/\s+/g, ' ').trim()))].slice(0, 7);
  if (hours.length >= 2) found.hoursText = hours.join('; ');
  const more = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].find((m) =>
    /contact|hours|visit|location|find us|about/i.test(`${m[1]} ${cleanText(m[2]!)}`),
  );
  if (more) found.morePage = more[1];
  return found;
}

const robots = new Map<string, string[]>();
async function allowed(url: string): Promise<boolean> {
  const { origin, pathname } = new URL(url);
  if (!robots.has(origin)) {
    const rules: string[] = [];
    try {
      const r = await fetch(`${origin}/robots.txt`, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) {
        let applies = false;
        for (const raw of (await r.text()).split('\n')) {
          const line = raw.split('#')[0]!.trim();
          const [k, ...v] = line.split(':');
          const val = v.join(':').trim();
          if (/^user-agent$/i.test(k ?? '')) applies = val === '*' || /browse-local/i.test(val);
          else if (applies && /^disallow$/i.test(k ?? '') && val) rules.push(val);
          else if (applies && /^allow$/i.test(k ?? '') && val) rules.push(`!${val}`);
        }
      }
    } catch {
      // no robots.txt: allowed
    }
    robots.set(origin, rules);
  }
  const rules = robots.get(origin)!;
  const allow = rules.filter((r) => r.startsWith('!') && pathname.startsWith(r.slice(1)));
  const deny = rules.filter((r) => !r.startsWith('!') && pathname.startsWith(r));
  return deny.length === 0 || allow.some((a) => a.length - 1 >= Math.max(...deny.map((d) => d.length)));
}

/** Checks one shop's website, following one same-site link for contact or hours if needed. */
export async function checkSite(
  website: string,
  areaCodes: string[] = [],
): Promise<WebFacts & { fetchedAt: string; website: string }> {
  const rec: WebFacts & { fetchedAt: string; website: string } = { website, fetchedAt: new Date().toISOString() };
  try {
    const url = website.startsWith('http') ? website : `https://${website}`;
    if (NO_FETCH.test(new URL(url).hostname)) return { ...rec, status: 'skipped: platform terms ban scraping' };
    if (!(await allowed(url))) return { ...rec, status: 'skipped: robots.txt disallows' };
    const home = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!home.ok) return { ...rec, status: `error: HTTP ${home.status}` };
    const html = await home.text();
    if (SPAM.test(html)) return { ...rec, status: 'skipped: site appears taken over by spam', compromised: true };
    const f = extractFacts(html, areaCodes);
    if (f.morePage && (!f.phone || !(f.openingHours || f.hoursText))) {
      const next = new URL(f.morePage, home.url);
      if (next.origin === new URL(home.url).origin && (await allowed(next.href))) {
        await new Promise((r) => setTimeout(r, 1000));
        const page = await fetch(next, {
          headers: { 'user-agent': USER_AGENT },
          signal: AbortSignal.timeout(15_000),
        }).catch(() => null);
        if (page?.ok) {
          const g = extractFacts(await page.text(), areaCodes);
          for (const k of ['phone', 'address', 'openingHours', 'hoursText'] as const) f[k] ||= g[k];
        }
      }
    }
    return {
      ...rec,
      status: 'ok',
      phone: f.phone ?? null,
      address: f.address ?? null,
      openingHours: f.openingHours ?? null,
      hoursText: f.hoursText ?? null,
    };
  } catch (err) {
    return { ...rec, status: `error: ${(err as Error).name}` };
  }
}
