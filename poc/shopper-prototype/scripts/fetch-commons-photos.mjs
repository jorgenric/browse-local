// Finds openly licensed storefront photos on Wikimedia Commons for the prototype's shops.
//   1. For each shop: Commons files geotagged within 120 m, plus a text search for the shop's name.
//   2. Keeps files whose title names the shop and whose license allows reuse (CC BY, CC BY-SA, CC0, public domain).
//   3. Downloads an 800 px version to public/photos/ and records attribution in src/data/photos.json.
// Corridor street scenes (geotagged photos near a corridor whose title names the street or neighborhood)
// go to src/data/street-scenes.json. Every match should be checked by eye; reject bad ones in
// src/data/photo-rejects.json and re-run.
// Usage: node scripts/fetch-commons-photos.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'browse-local-poc/0.1 (community shop-local prototype; private use)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const seed = JSON.parse(readFileSync(here('../src/data/shops.json'), 'utf8')).shops.filter((s) => s.fit !== 'out' && s.name);
const rejects = new Set(existsSync(here('../src/data/photo-rejects.json')) ? JSON.parse(readFileSync(here('../src/data/photo-rejects.json'), 'utf8')) : []);
// Hand-chosen primary photo per shop (checked by eye), so re-runs keep the best storefront first.
const picks = existsSync(here('../src/data/photo-picks.json')) ? JSON.parse(readFileSync(here('../src/data/photo-picks.json'), 'utf8')) : {};
mkdirSync(here('../public/photos/'), { recursive: true });

async function api(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v);
  for (let i = 0; i < 5; i++) {
    const res = await fetch(u, { headers: { 'User-Agent': UA } });
    if (res.ok) return res.json();
    // Respect rate limits: wait as long as the server asks, or back off.
    const wait = Number(res.headers.get('retry-after')) || 10 * 2 ** i;
    console.log(`  rate limited (${res.status}); waiting ${wait}s`);
    await sleep(wait * 1000);
  }
  throw new Error(`Commons API failed: ${u}`);
}

const STOP = new Set(['the', 'and', 'of', 'inc', 'llc', 'co', 'pdx', 'portland', 'oregon', 'store', 'shop', 'shoppe']);
const words = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

// A title names the shop when it contains every significant word of the name.
// Single-word names must also be geotagged nearby, since words like "Kirby" match too much.
function names(title, shop, nearby) {
  const t = new Set(words(title.replace(/^File:/, '').replace(/\.\w+$/, '')));
  const w = words(shop.name);
  if (!w.length) return false;
  if (w.length === 1 && (!nearby || w[0].length < 5)) return false;
  return w.every((x) => t.has(x));
}

const LICENSE_OK = /^(cc[ -]by(-sa)?[ -]?\d|cc0|public domain|pd)/i;
const stripHtml = (s = '') => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function imageInfo(titles) {
  const out = [];
  for (let i = 0; i < titles.length; i += 40) {
    const r = await api({ action: 'query', prop: 'imageinfo', titles: titles.slice(i, i + 40).join('|'), iiprop: 'url|extmetadata|size|mime', iiurlwidth: '800' });
    for (const p of r.query?.pages ?? []) {
      const ii = p.imageinfo?.[0];
      if (!ii || !/image\/(jpeg|png|webp)/.test(ii.mime)) continue;
      const m = ii.extmetadata ?? {};
      const license = stripHtml(m.LicenseShortName?.value);
      if (!LICENSE_OK.test(license)) continue;
      out.push({
        title: p.title, thumb: ii.thumburl, width: ii.thumbwidth, height: ii.thumbheight,
        author: stripHtml(m.Artist?.value) || 'Unknown', license, licenseUrl: m.LicenseUrl?.value ?? null,
        sourceUrl: ii.descriptionurl, date: stripHtml(m.DateTimeOriginal?.value).slice(0, 10) || null,
      });
    }
    await sleep(300);
  }
  return out;
}

async function download(url, file) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`download ${res.status}`);
  writeFileSync(here(`../public/photos/${file}`), Buffer.from(await res.arrayBuffer()));
}

// ---- All geotagged files in the study area ---------------------------------------
// A few wide searches (radius up to 10 km is allowed) instead of one per shop, to stay well
// inside Wikimedia's rate limits. Each hit keeps its coordinates for the "nearby" check.
const geoFiles = new Map();
const lats = seed.map((s) => s.lat), lons = seed.map((s) => s.lon);
const [s0, s1, w0, w1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
for (let lat = s0; lat <= s1 + 0.004; lat += 0.009) {
  for (let lon = w0; lon <= w1 + 0.006; lon += 0.013) {
    const r = await api({ action: 'query', list: 'geosearch', gscoord: `${lat.toFixed(5)}|${lon.toFixed(5)}`, gsradius: '800', gsnamespace: '6', gslimit: '500' });
    for (const g of r.query?.geosearch ?? []) geoFiles.set(g.title, [g.lat, g.lon]);
    await sleep(1200);
  }
}
console.log(`${geoFiles.size} geotagged Commons files in the study area`);
const metres = ([a, b], [c, d]) => Math.hypot((b - d) * Math.cos((a * Math.PI) / 180), a - c) * 111000;

// ---- Shops -------------------------------------------------------------------
const photos = {};
let checked = 0;
for (const shop of seed) {
  const nearTitles = new Set([...geoFiles].filter(([, p]) => metres(p, [shop.lat, shop.lon]) < 150).map(([t]) => t));
  // Name searches are slower, so only for shops with a distinctive multi-word name.
  let searched = [];
  if (words(shop.name).length >= 2) {
    const found = await api({ action: 'query', list: 'search', srsearch: `intitle:"${shop.name.replace(/"/g, '')}" Portland`, srnamespace: '6', srlimit: '20' });
    searched = (found.query?.search ?? []).map((s) => s.title);
    await sleep(1200);
  }
  const candidates = [...new Set([...nearTitles, ...searched])]
    .filter((t) => !rejects.has(t) && names(t, shop, nearTitles.has(t)));
  checked++;
  if (!candidates.length) continue;
  // Prefer uncropped originals over their crops, and keep at most three.
  const pick = picks[shop.id];
  const infos = (await imageInfo(candidates))
    .sort((a, b) => (b.title === pick) - (a.title === pick) || /cropped/i.test(a.title) - /cropped/i.test(b.title))
    .slice(0, 3);
  if (!infos.length) continue;
  const slug = slugify(shop.name);
  photos[shop.id] = [];
  for (const [i, info] of infos.entries()) {
    const file = `${slug}-${i + 1}.jpg`;
    await download(info.thumb, file);
    photos[shop.id].push({ file, ...info, thumb: undefined });
    await sleep(300);
  }
  console.log(`${shop.name}: ${infos.length} photo(s)`);
}
writeFileSync(here('../src/data/photos.json'), JSON.stringify({ source: 'Wikimedia Commons', fetchedAt: new Date().toISOString(), photos }, null, 2));
console.log(`Checked ${checked} shops; ${Object.keys(photos).length} have photos`);

// ---- Corridor street scenes -----------------------------------------------------
const CORRIDORS = [
  { slug: 'se-stark', points: [[45.5193, -122.5800]], match: /montavilla|stark/i },
  { slug: 'ne-sandy', points: [[45.5530, -122.6010], [45.5580, -122.5880], [45.5620, -122.5810]], match: /sandy|roseway|rose city park/i },
  { slug: 'ne-halsey', points: [[45.5340, -122.5560], [45.5340, -122.5400]], match: /halsey|gateway/i },
];
const scenes = {};
for (const c of CORRIDORS) {
  const titles = new Set([...geoFiles]
    .filter(([t, p]) => c.points.some((q) => metres(p, q) < 500) && c.match.test(t) && !/cropped/i.test(t) && !rejects.has(t))
    .map(([t]) => t));
  const infos = (await imageInfo([...titles])).slice(0, 6);
  scenes[c.slug] = [];
  for (const [i, info] of infos.entries()) {
    const file = `scene-${c.slug}-${i + 1}.jpg`;
    await download(info.thumb, file);
    scenes[c.slug].push({ file, ...info, thumb: undefined });
    await sleep(300);
  }
  console.log(`Scenes for ${c.slug}: ${infos.length}`);
}
writeFileSync(here('../src/data/street-scenes.json'), JSON.stringify({ source: 'Wikimedia Commons', fetchedAt: new Date().toISOString(), scenes }, null, 2));
