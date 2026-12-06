// Corrections to send back to OpenStreetMap (B-48). Shop facts come from OpenStreetMap under the ODbL, which asks for
// improvements to be shared back. This lists what admins and owners have verified that the map may not have: facts they
// corrected (name, address, phone, website, hours, position) and shops now closed. OpenStreetMap discourages automated
// edits, so it's a list for a person to work through in the map's own editor, not a bot; marking a shop as sent hides it
// until something changes again.
import { effectiveStatus, todayIn } from '@browse-local/rules';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import { shops } from './schema.ts';

/** Our columns as OpenStreetMap tags, for the facts admins (shop fixes) and owners (the builder) can correct. */
const TAGS: Array<{ field: string; tag: string; value: (s: typeof shops.$inferSelect) => string | null }> = [
  { field: 'name', tag: 'name', value: (s) => s.name },
  {
    field: 'streetNumber',
    tag: 'addr:housenumber',
    value: (s) => (s.streetNumber == null ? null : String(s.streetNumber)),
  },
  { field: 'street', tag: 'addr:street', value: (s) => s.street },
  { field: 'phone', tag: 'phone', value: (s) => s.phone },
  { field: 'website', tag: 'website', value: (s) => s.website },
  { field: 'hours', tag: 'opening_hours', value: (s) => s.hours },
];

export interface OsmCorrection {
  slug: string;
  name: string;
  osm: { type: 'node' | 'way' | 'relation'; id: string; url: string; editUrl: string };
  tags: Array<{ tag: string; value: string | null; by: 'admin' | 'owner' }>;
  moved: { lat: number; lon: number } | null;
  closed: boolean;
}

export function osmRef(url: string | null): OsmCorrection['osm'] | null {
  const m = url ? /openstreetmap\.org\/(node|way|relation)\/(\d+)/.exec(url) : null;
  if (!m) return null;
  const [, type, id] = m as unknown as [string, 'node' | 'way' | 'relation', string];
  return {
    type,
    id,
    url: `https://www.openstreetmap.org/${type}/${id}`,
    editUrl: `https://www.openstreetmap.org/edit?editor=id&${type}=${id}`,
  };
}

/** JSON with object keys sorted: Postgres's jsonb doesn't keep key order, so plain JSON text wouldn't compare. */
const stable = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(stable).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v);

const snapshot = (c: Pick<OsmCorrection, 'tags' | 'moved' | 'closed'>) => ({
  tags: c.tags,
  moved: c.moved,
  closed: c.closed,
});

export async function osmCorrections(db: Db, opts: { timeZone: string; now?: Date }): Promise<OsmCorrection[]> {
  const today = todayIn(opts.timeZone, opts.now);
  const rows = await db.select().from(shops).where(isNotNull(shops.osmUrl));
  const out: OsmCorrection[] = [];
  for (const s of rows) {
    const osm = osmRef(s.osmUrl);
    if (!osm) continue;
    const verified = (field: string) => {
      const by = s.factSources[field];
      return by === 'admin' || by === 'owner' ? by : null;
    };
    const tags = TAGS.flatMap((t) => {
      const by = verified(t.field);
      return by ? [{ tag: t.tag, value: t.value(s), by }] : [];
    });
    const moved =
      verified('lat') || verified('lon') ? (s.lat != null && s.lon != null ? { lat: s.lat, lon: s.lon } : null) : null;
    const closed = effectiveStatus(s.status, s.statusUntil, today) === 'closed';
    if (!tags.length && !moved && !closed) continue;
    // Already sent exactly this: nothing new for the map.
    if (s.osmExported && stable(s.osmExported) === stable(snapshot({ tags, moved, closed }))) continue;
    out.push({ slug: s.slug, name: s.name, osm, tags, moved, closed });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Marks a shop's corrections as sent to OpenStreetMap, by whoever applied them there. */
export async function markSentToOsm(
  db: Db,
  admin: { id: string; name: string; role: string },
  slug: string,
  opts: { timeZone: string },
): Promise<boolean> {
  const current = (await osmCorrections(db, opts)).find((c) => c.slug === slug);
  if (!current) return false;
  return db.transaction(async (tx) => {
    const [s] = await tx
      .update(shops)
      .set({ osmExportedAt: new Date(), osmExported: snapshot(current) })
      .where(and(eq(shops.slug, slug), isNotNull(shops.osmUrl)))
      .returning({ slug: shops.slug, name: shops.name });
    if (!s) return false;
    await appendLog(tx, {
      actorId: admin.id,
      actorName: admin.name,
      role: admin.role,
      action: 'Sent corrections to OpenStreetMap',
      target: s.slug,
      targetName: s.name,
      after: 'Applied in OpenStreetMap',
      reason: 'Sharing verified facts back (ODbL)',
      kind: 'notice',
    });
    return true;
  });
}

/** The list as CSV, for a mapper working outside the admin pages. */
export function correctionsCsv(list: OsmCorrection[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [['name', 'osm', 'closed', 'moved', 'tag', 'value', 'verified by'].join(',')];
  for (const c of list) {
    const base = [c.name, c.osm.url, c.closed ? 'yes' : '', c.moved ? `${c.moved.lat},${c.moved.lon}` : ''];
    if (!c.tags.length) lines.push([...base, '', '', ''].map(esc).join(','));
    for (const t of c.tags) lines.push([...base, t.tag, t.value ?? '(remove)', t.by].map(esc).join(','));
  }
  return lines.join('\n') + '\n';
}
