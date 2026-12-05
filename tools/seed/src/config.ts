// The seed tool's settings (B-41): everything about one community lives here, so any city can run it. A config file is
// JSON; see examples/ and the README.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface SeedConfig {
  community: { name: string; region: string; regionCode?: string; city?: string };
  boundaries: {
    /** A GeoJSON FeatureCollection of neighborhoods: a URL (an ArcGIS query with f=geojson works) or a local file. */
    url?: string;
    file?: string;
    /** The property with each neighborhood's name. */
    nameField: string;
    /** Optional: the property that groups neighborhoods into districts, and plain names for its values. */
    districtField?: string;
    districtNames?: Record<string, string>;
    /** Exceptions by neighborhood name (as the layer spells it), e.g. downtown split from its coalition. */
    districtByName?: Record<string, string>;
    /** Shown as each neighborhood's source in the seed files. */
    source: string;
    /** "PARKROSE HEIGHTS" → "Parkrose Heights". */
    titleCase?: boolean;
    /** Some layers add shared-area polygons named "A/B"; they lose to single neighborhoods and count as their first. */
    sharedSeparator?: string;
  };
  /** Neighborhood names to cover, as they appear in the layer; empty or missing for all of them. */
  area?: string[];
  /** The business registry admins use to confirm independence (noted in the files for them). */
  registry?: { name: string; url: string };
  /** Hand corrections, keyed by OSM id ("osm-node-123"): { fit, reason } / { drop: true } / { website }. */
  overrides?: string;
  /** Area codes for spotting a phone number in a website's text when it isn't marked up. */
  phoneAreaCodes?: string[];
  /** The instance's categories as OpenStreetMap kinds, when they differ from the defaults (decision 0027). */
  categoryKinds?: Record<string, string[]>;
  /** OpenStreetMap kinds never written to seed files; the defaults (DEFAULT_SKIP_KINDS) when missing. */
  skipKinds?: string[];
  /** Overpass servers to try, in order. */
  overpass?: string[];
}

export const DEFAULT_OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export function checkConfig(c: unknown): string[] {
  const f = c as Partial<SeedConfig> | null;
  const e: string[] = [];
  if (!f?.community?.name) e.push('"community.name" is missing.');
  if (!f?.community?.region) e.push('"community.region" is missing.');
  if (!f?.boundaries?.url && !f?.boundaries?.file) e.push('"boundaries.url" or "boundaries.file" is needed.');
  if (!f?.boundaries?.nameField)
    e.push('"boundaries.nameField" is missing (the property with each neighborhood\'s name).');
  if (!f?.boundaries?.source) e.push('"boundaries.source" is missing (a link people can check).');
  return e;
}

/** Loads a config; relative paths in it are resolved against the config's own folder. */
export function loadConfig(path: string): { config: SeedConfig; dir: string } {
  const config = JSON.parse(readFileSync(path, 'utf8')) as SeedConfig;
  const errors = checkConfig(config);
  if (errors.length) throw new Error(`${path}:\n  ${errors.join('\n  ')}`);
  const dir = dirname(resolve(path));
  if (config.boundaries.file) config.boundaries.file = resolve(dir, config.boundaries.file);
  if (config.overrides) config.overrides = resolve(dir, config.overrides);
  return { config, dir };
}
