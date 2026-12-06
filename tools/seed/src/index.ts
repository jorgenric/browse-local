#!/usr/bin/env -S npx tsx
// The seed tool (B-41; decisions 0020 and 0036): an offline command-line tool that turns a community's neighborhood
// boundaries, OpenStreetMap shops and checks of shops' own websites into browse-local-seed/1 files. An admin imports
// them on the admin page (Seed with an LLM accepts them too), where shops arrive unconfirmed to be checked.
//
//   npm run seed -w @browse-local/seed -- fetch  <config.json>           boundaries and OpenStreetMap → data/
//   npm run seed -w @browse-local/seed -- enrich <config.json> [--refresh] facts from shops' websites → data/
//   npm run seed -w @browse-local/seed -- build  <config.json> <out-dir> seed files and a boundaries file → out-dir
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  boundariesForSetup,
  buildShops,
  toSeedFiles,
  type OsmElement,
  type Overrides,
  type WebFacts,
} from './build.ts';
import { loadConfig } from './config.ts';
import { checkSite } from './enrich.ts';
import { fetchBoundaries, fetchOsm, missingFromArea } from './fetch.ts';
import type { FeatureCollection } from './geo.ts';

const [command, configPath, outDir] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const refresh = process.argv.includes('--refresh');
const usage = 'Usage: seed fetch|enrich|build <config.json> [out-dir] [--refresh]';
if (!command || !configPath) {
  console.error(usage);
  process.exit(1);
}
const { config, dir } = loadConfig(configPath);
const data = join(dir, 'data');
mkdirSync(data, { recursive: true });
const read = <T>(name: string, fallback: T): T =>
  existsSync(join(data, name)) ? (JSON.parse(readFileSync(join(data, name), 'utf8')) as T) : fallback;
const write = (name: string, value: unknown) => writeFileSync(join(data, name), JSON.stringify(value, null, 2));

if (command === 'fetch') {
  const boundaries = await fetchBoundaries(config);
  const missing = missingFromArea(config, boundaries);
  if (missing.length) throw new Error(`Not in the boundary layer: ${missing.join(', ')}`);
  write('boundaries.geojson', boundaries);
  console.log(`boundaries: ${boundaries.features.length} polygons`);
  write('osm.json', await fetchOsm(config, boundaries));
} else if (command === 'enrich') {
  const boundaries = read<FeatureCollection | null>('boundaries.geojson', null);
  if (!boundaries) throw new Error('Run "fetch" first.');
  const overrides = config.overrides ? (JSON.parse(readFileSync(config.overrides, 'utf8')) as Overrides) : {};
  const store = read<Record<string, WebFacts & { fetchedAt?: string; website?: string }>>('enrichment.json', {});
  const shops = buildShops({ config, boundaries, osm: read<OsmElement[]>('osm.json', []), overrides }).filter(
    (s) => s.fit !== 'out' && s.website,
  );
  console.log(`${shops.length} fitting shops have a website`);
  for (const s of shops) {
    const prev = store[s.id];
    const fresh =
      prev?.fetchedAt && (Date.now() - Date.parse(prev.fetchedAt)) / 864e5 < 30 && prev.website === s.website;
    if (fresh && !refresh) continue;
    store[s.id] = await checkSite(s.website!, config.phoneAreaCodes);
    console.log(`${(s.name ?? s.id).padEnd(40)} ${store[s.id]!.status}`);
    write('enrichment.json', store);
    await new Promise((r) => setTimeout(r, 1000));
  }
} else if (command === 'build') {
  if (!outDir) throw new Error(usage);
  const boundaries = read<FeatureCollection | null>('boundaries.geojson', null);
  if (!boundaries) throw new Error('Run "fetch" first.');
  const overrides = config.overrides ? (JSON.parse(readFileSync(config.overrides, 'utf8')) as Overrides) : {};
  const shops = buildShops({
    config,
    boundaries,
    osm: read<OsmElement[]>('osm.json', []),
    enrichment: read('enrichment.json', {}),
    overrides,
  });
  mkdirSync(outDir, { recursive: true });
  for (const { name, file } of toSeedFiles(config, boundaries, shops)) {
    writeFileSync(join(outDir, name), JSON.stringify(file, null, 2) + '\n');
    const by = (c: string) => file.shops.filter((x) => x.confidence === c).length;
    console.log(
      `${name}: ${file.neighborhoods.length} neighborhoods, ${file.shops.length} shops (${by('high')} high, ${by('medium')} medium, ${by('low')} low)`,
    );
  }
  writeFileSync(join(outDir, 'boundaries.geojson'), JSON.stringify(boundariesForSetup(config, boundaries)) + '\n');
  console.log(`boundaries.geojson: for the setup command's --boundaries`);
} else {
  console.error(usage);
  process.exit(1);
}
