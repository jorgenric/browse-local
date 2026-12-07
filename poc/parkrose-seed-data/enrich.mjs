// Collects facts from fitting shops' own websites into data/enrichment.json.
// Facts only, per the concept's data rules: phone, hours, street address, links to the shop's
// other channels, and short product-category labels from site menus. No descriptive text or
// images are stored. robots.txt is respected, requests go one at a time, and social platforms
// (whose terms ban scraping) are linked to but never fetched.
// Usage: node enrich.mjs            (skips shops checked in the last 30 days)
//        node enrich.mjs --refresh  (re-checks everything)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const UA = 'browse-local-poc/0.1 (community shop-local prototype; facts only)';
const REFRESH = process.argv.includes('--refresh');
const MAX_AGE_DAYS = 30;

const shops = JSON.parse(readFileSync(here('./data/shops.json'), 'utf8')).shops;
const overrides = existsSync(here('./overrides.json')) ? JSON.parse(readFileSync(here('./overrides.json'), 'utf8')) : {};
const outFile = here('./data/enrichment.json');
const store = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : { shops: {} };

const NO_FETCH = /(facebook|instagram|yelp|google|goo\.gl|tiktok|twitter|x\.com|linkedin|nextdoor|business\.site)\./i;
const SOCIAL = [
  ['instagram', /instagram\.com\/[\w.]+/i], ['facebook', /facebook\.com\/[\w.-]+/i], ['etsy', /etsy\.com\/shop\/[\w-]+/i],
  ['tiktok', /tiktok\.com\/@[\w.]+/i], ['youtube', /youtube\.com\/(@|c\/|channel\/)[\w-]+/i], ['pinterest', /pinterest\.com\/[\w-]+/i],
];
const NAV_STOP = /^(home|about|about us|contact|contact us|cart|checkout|log ?in|sign ?in|sign ?up|account|my account|search|menu|blog|news|faq|faqs|events?|careers|jobs|privacy|terms|shipping|returns|gift cards?|locations?|hours|visit|visit us|our story|team|shop|shop all|all|all products|view all|see all|more|next|previous|back|skip to content|close|english|español|subscribe|newsletter|press|reviews?|testimonials|gallery|services|financing|wishlist|compare|sale|new|login|register|\d+)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&').replace(/&rsquo;/g, "'").replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ')
  .replace(/\s+/g, ' ').trim();
// Menu labels that are site furniture, not product categories.
const NAV_JUNK = /\b(shop now|continue shopping|order online|online order|curbside|delivery|pickup|donat|volunteer|hiring|application|apply|employment|policy|policies|how it works|why us|our services|services|upcoming|tastings|calendar|map|account|appointment|schedule|resources|articles|faq|how to|vendors?|sponsor|board|wholesale|find us|join|team|history|quote|credit|submittals|engineering|promotion|financing|synchrony|acima|affirm|klarna|share|email|facebook|instagram|youtube|twitter|tiktok|pinterest|what we|who we are|our friends|memberships|specialties|inventory|catalog|products?\/services|brands?|specials|daily special|closeouts|wish|welcome|introduction|description|privacy|market information|our roots|get involved|community|kids pop|ebt|return to shop|holiday orders|bar accounts|signature|bundles|shop by|shop all|commercial|login|daftar|slot|gacor|casino|togel)\b|\d{3}[-.)\s]\d{3}|\d+ products/i;
// Signs a site has been taken over by spam, in which case nothing from it is kept.
const SPAM = /\b(slot gacor|judi online|togel|situs slot|casino online|daftar)\b/i;

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(15_000) });
  return { ok: res.ok, status: res.status, url: res.url, text: res.ok ? await res.text() : '' };
}

// Minimal robots.txt check for the "*" group.
const robotsCache = new Map();
async function allowed(url) {
  const { origin, pathname } = new URL(url);
  if (!robotsCache.has(origin)) {
    let rules = [];
    try {
      const r = await get(`${origin}/robots.txt`);
      if (r.ok) {
        let applies = false;
        for (const raw of r.text.split('\n')) {
          const line = raw.split('#')[0].trim();
          const [k, ...v] = line.split(':'); const val = v.join(':').trim();
          if (/^user-agent$/i.test(k)) applies = val === '*' || /browse-local/i.test(val);
          else if (applies && /^disallow$/i.test(k) && val) rules.push(val);
          else if (applies && /^allow$/i.test(k) && val) rules.push('!' + val);
        }
      }
    } catch { /* no robots.txt: allowed */ }
    robotsCache.set(origin, rules);
  }
  const rules = robotsCache.get(origin);
  const allow = rules.filter((r) => r.startsWith('!') && pathname.startsWith(r.slice(1)));
  const deny = rules.filter((r) => !r.startsWith('!') && pathname.startsWith(r));
  return deny.length === 0 || allow.some((a) => a.length - 1 >= Math.max(...deny.map((d) => d.length)));
}

// ---- Extraction ------------------------------------------------------------
const DAY = { monday: 'Mo', tuesday: 'Tu', wednesday: 'We', thursday: 'Th', friday: 'Fr', saturday: 'Sa', sunday: 'Su' };
const ORDER = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
function osmHours(specs) {
  const byTime = new Map();
  for (const s of [].concat(specs)) {
    if (!s?.opens || !s?.closes) continue;
    const days = [].concat(s.dayOfWeek || []).map((d) => DAY[String(d).split('/').pop().toLowerCase()]).filter(Boolean);
    const opens = s.opens.slice(0, 5), closes = s.closes.slice(0, 5);
    const time = opens === closes ? 'off' : `${opens}-${closes}`; // "00:00-00:00" is how many sites mark a closed day
    byTime.set(time, [...(byTime.get(time) || []), ...days]);
  }
  const parts = [];
  for (const [time, days] of byTime) {
    const idx = [...new Set(days)].map((d) => ORDER.indexOf(d)).sort((a, b) => a - b);
    const runs = [];
    for (const i of idx) { const last = runs.at(-1); if (last && i === last[1] + 1) last[1] = i; else runs.push([i, i]); }
    parts.push(`${runs.map(([a, b]) => (a === b ? ORDER[a] : `${ORDER[a]}-${ORDER[b]}`)).join(',')} ${time}`);
  }
  return parts.join('; ') || null;
}

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n) => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { out.push(n); if (n['@graph']) walk(n['@graph']); } };
      walk(JSON.parse(m[1]));
    } catch { /* malformed block */ }
  }
  return out.filter((n) => n.telephone || n.address || n.openingHoursSpecification || n.openingHours);
}

const fmtPhone = (p) => { const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : null; };

// Hours written as text, e.g. "Mon–Fri 10am–6pm". Kept as a short fact string for a person to check.
const HOURS_RE = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?(\s*(-|–|—|to|through|&|,)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?)*\s*:?\s*(\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?\s*(-|–|—|to)\s*\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)|closed)/gi;

function extract(html, pageUrl) {
  const found = { social: new Set(), carries: new Set() };
  for (const n of jsonLd(html)) {
    if (n.telephone && !found.phone) found.phone = fmtPhone(String(n.telephone));
    const a = Array.isArray(n.address) ? n.address[0] : n.address;
    if (a?.streetAddress && !found.address) found.address = clean(String(a.streetAddress));
    if (n.openingHoursSpecification && !found.openingHours) found.openingHours = osmHours(n.openingHoursSpecification);
    if (n.openingHours && !found.openingHours) {
      const parts = [].concat(n.openingHours).join(',').split(',').map((p) => p.trim()).filter((p) => /\d/.test(p));
      if (parts.length) found.openingHours = parts.join('; ');
    }
    [].concat(n.sameAs || []).forEach((u) => typeof u === 'string' && found.social.add(u));
  }
  const tel = html.match(/href=["']tel:([^"']+)["']/i);
  if (tel && !found.phone) found.phone = fmtPhone(decodeURIComponent(tel[1]));

  const text = clean(html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' '));
  if (!found.phone) { const m = text.match(/\(?\b(503|971|360)\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/); if (m) found.phone = fmtPhone(m[0]); }
  const hours = [...new Set([...text.matchAll(HOURS_RE)].map((m) => m[0].replace(/\s+/g, ' ').trim()))].slice(0, 7);
  if (hours.length >= 2) found.hoursText = hours.join('; ');

  for (const m of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const href = m[1];
    for (const [name, re] of SOCIAL) { const s = href.match(re); if (s) found.social.add(`https://www.${s[0].replace(/^www\./, '')}`); }
  }

  // Product-category labels: link text in nav menus and links to collection/category pages.
  const navHtml = [...html.matchAll(/<nav[\s\S]*?<\/nav>/gi)].map((m) => m[0]).join(' ');
  const catLinks = [...html.matchAll(/<a[^>]+href=["'][^"']*(\/collections\/|\/product-category\/|\/category\/|\/shop\/|\/departments?\/)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => m[2]);
  const navLinks = [...navHtml.matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => m[1]);
  for (const raw of [...catLinks, ...navLinks]) {
    const label = clean(raw);
    if (label.length < 3 || label.length > 30 || label.split(' ').length > 4 || NAV_STOP.test(label) || NAV_JUNK.test(label) || /[@©|]|\.com|^\W/.test(label)) continue;
    const tidy = label === label.toUpperCase() ? label.toLowerCase() : label;
    found.carries.add(tidy.replace(/(^|\s)\w/g, (c) => c.toUpperCase()));
  }

  // A same-site page likely to list hours or contact details.
  const more = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .find((m) => /contact|hours|visit|location|find us|about/i.test(m[1] + ' ' + clean(m[2])));
  if (more) { try { const u = new URL(more[1], pageUrl); if (u.origin === new URL(pageUrl).origin) found.morePage = u.href; } catch { /* bad URL */ } }
  return found;
}

// ---- Run -------------------------------------------------------------------
const targets = shops.filter((s) => s.fit !== 'out').map((s) => ({ ...s, website: s.website || overrides[s.id]?.website })).filter((s) => s.website);
console.log(`${targets.length} fitting shops have a website`);
let done = 0;
for (const s of targets) {
  const prev = store.shops[s.id];
  if (!REFRESH && prev?.fetchedAt && (Date.now() - Date.parse(prev.fetchedAt)) / 864e5 < MAX_AGE_DAYS && prev.website === s.website) continue;
  const rec = { website: s.website, fetchedAt: new Date().toISOString(), pages: [] };
  try {
    let url = s.website.startsWith('http') ? s.website : `https://${s.website}`;
    if (NO_FETCH.test(new URL(url).hostname)) { rec.status = 'skipped: platform terms ban scraping'; rec.social = [url]; }
    else if (!(await allowed(url))) { rec.status = 'skipped: robots.txt disallows'; }
    else {
      const home = await get(url);
      if (!home.ok) rec.status = `error: HTTP ${home.status}`;
      else {
        rec.pages.push(home.url);
        if (SPAM.test(home.text)) {
          rec.status = 'skipped: site appears hijacked by spam; website link should not be used';
          rec.compromised = true;
          store.shops[s.id] = rec;
          console.log(`${(s.name || s.id).padEnd(40)} ${rec.status}`);
          continue;
        }
        const f = extract(home.text, home.url);
        if (f.morePage && (!f.phone || !(f.openingHours || f.hoursText)) && (await allowed(f.morePage))) {
          await sleep(1000);
          const page = await get(f.morePage).catch(() => ({ ok: false }));
          if (page.ok) {
            rec.pages.push(page.url);
            const g = extract(page.text, page.url);
            for (const k of ['phone', 'address', 'openingHours', 'hoursText']) f[k] ||= g[k];
            g.social.forEach((x) => f.social.add(x)); g.carries.forEach((x) => f.carries.add(x));
          }
        }
        Object.assign(rec, {
          status: 'ok', phone: f.phone || null, address: f.address || null,
          openingHours: f.openingHours || null, hoursText: f.hoursText || null,
          social: [...f.social].filter((u) => !u.includes(new URL(home.url).hostname)).slice(0, 6),
          carries: [...f.carries].slice(0, 15),
        });
      }
    }
  } catch (err) { rec.status = `error: ${err.cause?.code || err.name}`; }
  store.shops[s.id] = rec;
  console.log(`${(s.name || s.id).padEnd(40)} ${rec.status}${rec.phone ? ' phone' : ''}${rec.openingHours || rec.hoursText ? ' hours' : ''}${rec.carries?.length ? ` carries:${rec.carries.length}` : ''}`);
  done++;
  writeFileSync(outFile, JSON.stringify({ updatedAt: new Date().toISOString(), note: 'Facts gathered from shops\' own websites. No copy or images stored.', ...store, shops: store.shops }, null, 2));
  await sleep(1000);
}
console.log(`Checked ${done} sites`);
