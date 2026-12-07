// Turns fetched data into browse-local-seed/1 files (B-41, ported from poc/parkrose-seed-data build.mjs and
// to-seed-file.mjs). Each OpenStreetMap place is put in a neighborhood by its point, sorted into a fit tier by the rules
// package, corrected by hand overrides, filled in with facts from its own website, and de-duplicated. Shops that fit
// (core, and review flagged as low confidence) go into one file per district. Pure: no network, so it's tested.
import {
  KIND,
  SEED_FORMAT,
  categoryForOsm,
  classifyOsm,
  type FitTier,
  type SeedFile,
  type SeedShop,
} from '@browse-local/rules';
import type { SeedConfig } from './config.ts';
import { inFeature, type Feature, type FeatureCollection } from './geo.ts';

export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface WebFacts {
  status?: string;
  phone?: string | null;
  address?: string | null;
  openingHours?: string | null;
  hoursText?: string | null;
  compromised?: boolean;
}

export type Overrides = Record<string, { fit?: FitTier; reason?: string; drop?: boolean; website?: string }>;

export interface BuildInput {
  config: SeedConfig;
  boundaries: FeatureCollection;
  osm: OsmElement[];
  enrichment?: Record<string, WebFacts>;
  overrides?: Overrides;
}

export interface BuiltShop {
  id: string;
  name: string | null;
  fit: FitTier;
  reason: string;
  chain: boolean;
  osmKind: string | null;
  category: string | null;
  neighborhood: string;
  district: string | null;
  address: string | null;
  postcode: string | null;
  lat: number;
  lon: number;
  hours: string | null;
  phone: string | null;
  website: string | null;
  websiteReached: boolean;
  notes: string[];
  osmUrl: string;
}

/**
 * Kinds left out of seed files (from the prototype's export): what the fit guide says doesn't fit (tobacco, vape,
 * liquor, adult shops) and kinds that aren't places to browse (convenience stores, tyres, malls, opticians).
 */
export const DEFAULT_SKIP_KINDS = [
  'convenience',
  'tobacco',
  'e-cigarette',
  'alcohol',
  'erotic',
  'cannabis',
  'tyres',
  'mall',
  'optician',
  'mobile_industrial_equipment',
];

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/'S\b/g, "'s");

export function neighborhoodName(config: SeedConfig, f: Feature): string {
  const raw = String(f.properties[config.boundaries.nameField] ?? '');
  const sep = config.boundaries.sharedSeparator;
  const first = sep ? raw.split(sep)[0]! : raw;
  return config.boundaries.titleCase ? titleCase(first) : first;
}

export function districtName(config: SeedConfig, f: Feature): string | null {
  const raw = String(f.properties[config.boundaries.nameField] ?? '').toUpperCase();
  const exception = Object.entries(config.boundaries.districtByName ?? {}).find(([n]) => n.toUpperCase() === raw)?.[1];
  if (exception) return exception;
  const field = config.boundaries.districtField;
  if (!field) return null;
  const code = String(f.properties[field] ?? '');
  return code ? (config.boundaries.districtNames?.[code] ?? code) : null;
}

/** The neighborhoods to cover: the configured area, or all; shared-area polygons when every part is covered. */
export function areaFeatures(config: SeedConfig, fc: FeatureCollection): Feature[] {
  const area = (config.area ?? []).map((a) => a.toUpperCase());
  const sep = config.boundaries.sharedSeparator;
  const covered = (name: string) =>
    !area.length || (sep ? name.split(sep) : [name]).every((p) => area.includes(p.toUpperCase()));
  const features = fc.features.filter((f) => covered(String(f.properties[config.boundaries.nameField] ?? '')));
  // Single neighborhoods win over shared areas when a point falls in both.
  return sep
    ? features.sort(
        (a, b) =>
          Number(String(a.properties[config.boundaries.nameField]).includes(sep)) -
          Number(String(b.properties[config.boundaries.nameField]).includes(sep)),
      )
    : features;
}

export function buildShops({ config, boundaries, osm, enrichment = {}, overrides = {} }: BuildInput): BuiltShop[] {
  const hoods = areaFeatures(config, boundaries);
  const shops: BuiltShop[] = [];
  for (const el of osm) {
    const t = el.tags ?? {};
    const lon = el.lon ?? el.center?.lon;
    const lat = el.lat ?? el.center?.lat;
    if (lon == null || lat == null) continue;
    const hood = hoods.find((f) => inFeature([lon, lat], f));
    if (!hood) continue; // in the bounding box but outside the area
    const id = `osm-${el.type}-${el.id}`;
    const override = overrides[id];
    if (override?.drop) continue;
    const classified = classifyOsm(t);
    const { chain } = classified;
    let { fit, reason } = classified;
    if (override?.fit) {
      fit = override.fit;
      reason = `${override.reason ?? 'Corrected by hand'} (manual)`;
    }
    const web = enrichment[id] ?? {};
    const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    const osmWebsite = t.website || t['contact:website'] || null;
    const website = web.compromised ? null : (osmWebsite ?? override?.website ?? null);
    const osmKind = t.shop?.split(';')[0]?.trim() ?? (t.craft ? t.craft : null);
    const notes: string[] = [];
    if (fit === 'review') notes.push(`Flagged for review: ${reason}`);
    if (web.compromised) notes.push('The website listed in OpenStreetMap appears to be taken over by spam');
    const websiteReached = !!website && /^ok/.test(web.status ?? '');
    if (website && !websiteReached) notes.push('Website not reached');
    shops.push({
      id,
      name: t.name ?? null,
      fit,
      reason,
      chain,
      osmKind,
      category: t.amenity === 'marketplace' ? 'food' : categoryForOsm(t.shop, t.craft, config.categoryKinds),
      neighborhood: neighborhoodName(config, hood),
      district: districtName(config, hood),
      address: street || web.address || null,
      postcode: t['addr:postcode'] ?? null,
      lat: +lat.toFixed(6),
      lon: +lon.toFixed(6),
      hours: t.opening_hours || web.openingHours || web.hoursText || null,
      phone: t.phone || t['contact:phone'] || web.phone || null,
      website,
      websiteReached,
      notes,
      osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    });
  }
  // The same name mapped twice within 150 m (a point and a building outline): keep the one with more facts.
  const filled = (s: BuiltShop) => [s.address, s.hours, s.phone, s.website].filter(Boolean).length;
  const metres = (a: BuiltShop, b: BuiltShop) =>
    Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111_000;
  const norm = (n: string | null) => n?.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dropped = new Set<string>();
  for (const a of shops)
    for (const b of shops) {
      if (a === b || !a.name || dropped.has(a.id) || dropped.has(b.id)) continue;
      if (norm(a.name) === norm(b.name) && metres(a, b) < 150) dropped.add(filled(a) >= filled(b) ? b.id : a.id);
    }
  return shops.filter((s) => !dropped.has(s.id));
}

/** One seed file per district (or one for the whole area), with the shops that fit and have a name and category. */
export function toSeedFiles(
  config: SeedConfig,
  boundaries: FeatureCollection,
  shops: BuiltShop[],
): Array<{ name: string; file: SeedFile }> {
  const hoods = areaFeatures(config, boundaries).filter(
    (f) =>
      !config.boundaries.sharedSeparator ||
      !String(f.properties[config.boundaries.nameField]).includes(config.boundaries.sharedSeparator),
  );
  const groups = new Map<string, Feature[]>();
  for (const f of hoods) {
    const d = districtName(config, f) ?? '';
    groups.set(d, [...(groups.get(d) ?? []), f]);
  }
  const notes = [
    'Neighborhoods from the official boundary layer; shops from OpenStreetMap, each checked against its own website where one was listed (facts only).',
    config.registry ? `Confirm independence with ${config.registry.name}: ${config.registry.url}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const out: Array<{ name: string; file: SeedFile }> = [];
  for (const [district, features] of groups) {
    const names = [...new Set(features.map((f) => neighborhoodName(config, f)))].sort();
    const skip = new Set(config.skipKinds ?? DEFAULT_SKIP_KINDS);
    const list = shops.filter(
      (s) =>
        s.fit !== 'out' &&
        s.name &&
        s.category &&
        names.includes(s.neighborhood) &&
        !(s.osmKind && skip.has(s.osmKind)),
    );
    const file: SeedFile = {
      format: SEED_FORMAT,
      community: {
        name: config.community.name,
        region: config.community.region,
        notes: district ? `${district}. ${notes}` : notes,
      },
      districts: district ? [{ name: district, source: config.boundaries.source }] : [],
      neighborhoods: names.map((n) => ({
        name: n,
        ...(district ? { district } : {}),
        source: config.boundaries.source,
      })),
      shops: list.map((s): SeedShop => {
        const sources = [s.osmUrl, s.websiteReached ? s.website : null].filter((x): x is string => !!x);
        const shop: SeedShop = {
          name: s.name!,
          neighborhood: s.neighborhood,
          category: s.category!,
          sources,
          presence: 'storefront',
          lat: s.lat,
          lon: s.lon,
          independent: !s.chain,
          fit_reason: s.reason,
          confidence: s.fit === 'review' ? 'low' : sources.length >= 2 ? 'high' : 'medium',
        };
        if (s.address) shop.address = s.address;
        if (config.community.city) shop.city = config.community.city;
        if (config.community.regionCode) shop.region = config.community.regionCode;
        if (s.postcode) shop.postcode = s.postcode;
        if (s.osmKind && KIND[s.osmKind]) shop.kind = KIND[s.osmKind];
        if (s.website) shop.website = s.website;
        if (s.phone) shop.phone = s.phone;
        if (s.hours) shop.hours = s.hours;
        if (s.notes.length) shop.notes = s.notes.join('; ');
        return shop;
      }),
    };
    const slug = (district || config.community.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    out.push({ name: `${slug}.json`, file });
  }
  return out;
}

/** The area's boundaries as the setup command reads them (--boundaries): a "name" property on each feature. */
export function boundariesForSetup(config: SeedConfig, boundaries: FeatureCollection): FeatureCollection {
  const sep = config.boundaries.sharedSeparator;
  return {
    type: 'FeatureCollection',
    features: areaFeatures(config, boundaries)
      .filter((f) => !sep || !String(f.properties[config.boundaries.nameField]).includes(sep))
      .map((f) => ({ ...f, properties: { name: neighborhoodName(config, f), district: districtName(config, f) } })),
  };
}
