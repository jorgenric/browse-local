// Suggesting a new shop's neighborhood from its street address (decision 0022): look the address up to get a
// map point, then find which neighborhood boundary contains it. Without boundaries the neighborhood stays a
// choice, but the map point is still kept.
// Prototype: OpenStreetMap's Nominatim, at most one lookup a second, once per address (results cached for the
// session), never as-you-type. Production should use the city's address service or a self-hosted geocoder.
// Only storefront addresses are looked up; studio and home addresses are never sent anywhere.

type Geometry = { type: string; coordinates: any };
type Boundaries = { community: { name: string; region: string; country: string }; neighborhoods: { slug: string; name: string; geometry: Geometry }[] };
let boundaries: Promise<Boundaries> | null = null;
const loadBoundaries = () => (boundaries ??= fetch('/neighborhood-boundaries.json').then((r) => r.json()));

const inRing = ([x, y]: number[], ring: number[][]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inPolygon = (pt: number[], rings: number[][][]) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h));
const contains = (g: Geometry, pt: number[]) => (g.type === 'Polygon' ? inPolygon(pt, g.coordinates) : g.coordinates.some((p: number[][][]) => inPolygon(pt, p)));

let lastCall = 0;
async function nominatim(q: string, viewbox: string | null, country: string) {
  const key = `ww:geo:${q}`;
  try { const hit = sessionStorage.getItem(key); if (hit) return JSON.parse(hit); } catch {}
  const wait = 1100 - (Date.now() - lastCall);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const params = new URLSearchParams({ q, format: 'jsonv2', limit: '1', countrycodes: country, addressdetails: '0' });
  if (viewbox) { params.set('viewbox', viewbox); params.set('bounded', '1'); }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
  const json = await res.json();
  const out = json[0] ? { lat: Number(json[0].lat), lon: Number(json[0].lon), display: json[0].display_name as string } : null;
  try { sessionStorage.setItem(key, JSON.stringify(out)); } catch {}
  return out;
}

export interface Suggestion { lat: number; lon: number; display: string; hood: { slug: string; name: string } | null }
// Returns null when the address can't be found.
export async function suggestNeighborhood(streetLine: string): Promise<Suggestion | null> {
  const b = await loadBoundaries();
  const pts = b.neighborhoods.flatMap((n) => (n.geometry.type === 'Polygon' ? n.geometry.coordinates : n.geometry.coordinates.flat()).flat()) as number[][];
  const viewbox = pts.length ? (() => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs) - 0.01, Math.max(...ys) + 0.01, Math.max(...xs) + 0.01, Math.min(...ys) - 0.01].join(',');
  })() : null;
  const hit = await nominatim(`${streetLine}, ${b.community.name}, ${b.community.region}`, viewbox, b.community.country);
  if (!hit) return null;
  const n = b.neighborhoods.find((x) => contains(x.geometry, [hit.lon, hit.lat]));
  return { ...hit, hood: n ? { slug: n.slug, name: n.name } : null };
}

// Wires the lookup into a form: when one of the address inputs is finished (its change event, so never
// as-you-type), looks the address up, pre-selects the neighborhood unless the person already chose one, and
// shows a short note. `address()` returns null when there's nothing that should be looked up (for example a
// studio or home address). `point()` gives the found map point, or null.
export function attachHoodSuggest(opts: { inputs: HTMLInputElement[]; address: () => string | null; select: HTMLSelectElement; note: HTMLElement; notFound?: string }) {
  let found: { lat: number; lon: number } | null = null;
  let chosenByHand = false;
  let suggested = '';
  let seq = 0;
  opts.select.addEventListener('change', () => { chosenByHand = opts.select.value !== suggested; });
  const say = (t: string, kind = '') => { opts.note.textContent = t; opts.note.dataset.kind = kind; opts.note.hidden = !t; };
  const run = async () => {
    const q = opts.address();
    found = null;
    if (!q) return say('');
    const mine = ++seq;
    say('Looking up the address…');
    try {
      const s = await suggestNeighborhood(q);
      if (mine !== seq) return;
      if (!s) return say(opts.notFound ?? "We couldn't find that address on the map. Choose the neighborhood yourself.", 'warn');
      found = { lat: s.lat, lon: s.lon };
      if (!s.hood) return say("That address isn't inside a neighborhood we list yet. Choose the closest one, and an admin will check.", 'warn');
      const has = [...opts.select.options].some((o) => o.value === s.hood!.slug);
      if (!has) return say(`Looks like ${s.hood.name}, from the address.`, 'ok');
      if (chosenByHand && opts.select.value !== s.hood.slug) {
        return say(`The address looks like it's in ${s.hood.name}. You chose ${opts.select.selectedOptions[0]?.text}; change it if that was a mistake.`, 'warn');
      }
      suggested = s.hood.slug;
      opts.select.value = s.hood.slug;
      chosenByHand = false;
      say(`Looks like ${s.hood.name}, from the address. Change it if that's wrong.`, 'ok');
    } catch {
      if (mine === seq) say("The address lookup isn't available right now. Choose the neighborhood yourself.", 'warn');
    }
  };
  for (const i of opts.inputs) i.addEventListener('change', run);
  return { point: () => found, rerun: run };
}
