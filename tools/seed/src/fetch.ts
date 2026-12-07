// Downloads a community's neighborhood boundaries and the OpenStreetMap shops, crafts and markets inside them (B-41,
// from poc/parkrose-seed-data fetch.mjs). Overpass servers are often busy, so several are tried with growing waits.
import { readFileSync } from 'node:fs';
import { DEFAULT_OVERPASS, type SeedConfig } from './config.ts';
import { bboxOf, type FeatureCollection } from './geo.ts';
import type { OsmElement } from './build.ts';
import { areaFeatures } from './build.ts';

export const USER_AGENT = 'browse-local-seed/1 (community shop directory; facts only)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchBoundaries(config: SeedConfig): Promise<FeatureCollection> {
  if (config.boundaries.file) return JSON.parse(readFileSync(config.boundaries.file, 'utf8')) as FeatureCollection;
  const res = await fetch(config.boundaries.url!, { headers: { 'user-agent': USER_AGENT } });
  if (!res.ok) throw new Error(`boundaries: HTTP ${res.status}`);
  const fc = (await res.json()) as FeatureCollection;
  if (!Array.isArray(fc.features)) throw new Error('boundaries: not a GeoJSON FeatureCollection');
  return fc;
}

/** The names in the configured area that the boundary layer doesn't have: usually a typo in the config. */
export function missingFromArea(config: SeedConfig, fc: FeatureCollection): string[] {
  const names = new Set(fc.features.map((f) => String(f.properties[config.boundaries.nameField] ?? '').toUpperCase()));
  return (config.area ?? []).filter((a) => !names.has(a.toUpperCase()));
}

export async function fetchOsm(
  config: SeedConfig,
  boundaries: FeatureCollection,
  log = console.log,
): Promise<OsmElement[]> {
  const [s, w, n, e] = bboxOf(areaFeatures(config, boundaries)).map((v) => v.toFixed(4));
  const bbox = `${s},${w},${n},${e}`;
  const query = `[out:json][timeout:120];\n(\n  nwr["shop"](${bbox});\n  nwr["craft"](${bbox});\n  nwr["amenity"="marketplace"](${bbox});\n);\nout center tags;`;
  let wait = 10_000;
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const endpoint of config.overpass ?? DEFAULT_OVERPASS) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'user-agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(130_000),
        });
        const json = (await res.json()) as { elements?: OsmElement[] };
        if (!Array.isArray(json.elements)) throw new Error('no elements');
        log(`osm: ${json.elements.length} places from ${endpoint}`);
        return json.elements;
      } catch (err) {
        log(`osm: ${endpoint} failed (${String((err as Error).message).slice(0, 60)})`);
      }
    }
    log(`osm: waiting ${wait / 1000}s before trying again`);
    await sleep(wait);
    wait *= 2;
  }
  throw new Error('osm: every Overpass server failed');
}
