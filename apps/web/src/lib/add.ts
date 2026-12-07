// Adding a shop after launch (decision 0013, B-25). An owner adds their own shop and verifies it the way a claim is
// verified (an emailed code at the website's own domain, or another way an admin arranges); once verified it's listed
// at once as a claimed page and an admin reviews it afterward. "Not sure we fit" waits for an admin instead. A shopper's
// suggestion waits for a steward or admin to confirm it. Both check for duplicates first: the same name anywhere in the
// community, or the same street address.
import { appendLog, categories, neighborhoods, shops, suggestions } from '@browse-local/db';
import { normAddress, slugify } from '@browse-local/rules';
import { asc, eq, ne } from 'drizzle-orm';
import { requestAnotherWay, shopDomain, startClaim, type OtherMethod } from './claims.ts';
import { getDb } from './db.ts';
import { locate, neighborhoodPoint, splitAddress } from './geocode.ts';

export const PRESENCES = ['storefront', 'market', 'studio'] as const;
export type Presence = (typeof PRESENCES)[number];
export const OTHER_WAYS: OtherMethod[] = ['vouch', 'postcard', 'registry'];

export async function formOptions() {
  const db = getDb()!;
  const cats = await db
    .select({ id: categories.id, label: categories.label })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.label));
  const hoods = await db
    .select({ id: neighborhoods.id, name: neighborhoods.name })
    .from(neighborhoods)
    .orderBy(asc(neighborhoods.name));
  return { categories: cats, neighborhoods: hoods };
}

export interface Duplicate {
  slug: string;
  name: string;
  listed: boolean;
}

export async function findDuplicates(name: string, address: string | null): Promise<Duplicate[]> {
  const db = getDb()!;
  const rows = await db
    .select({
      slug: shops.slug,
      name: shops.name,
      number: shops.streetNumber,
      street: shops.street,
      review: shops.reviewStatus,
    })
    .from(shops)
    .where(ne(shops.reviewStatus, 'dismissed'));
  const key = slugify(name);
  const addr = address ? normAddress(address) : null;
  return rows
    .filter(
      (r) =>
        slugify(r.name) === key ||
        (addr && r.number != null && r.street && normAddress(`${r.number} ${r.street}`) === addr),
    )
    .map((r) => ({ slug: r.slug, name: r.name, listed: r.review === 'listed' }));
}

async function uniqueSlug(name: string): Promise<string> {
  const db = getDb()!;
  const base = slugify(name) || 'shop';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const [hit] = await db.select({ id: shops.id }).from(shops).where(eq(shops.slug, slug));
    if (!hit) return slug;
  }
}

export interface AddInput {
  name: string;
  presence: Presence;
  address: string; // a street address for storefronts; where to find them for markets and studios
  neighborhoodId: string;
  categoryId: string;
  kind: string;
  phone: string;
  website: string;
  notSure: boolean;
  method: 'domain-email' | OtherMethod;
  localPart: string;
}

export type AddError =
  'name' | 'address' | 'category' | 'website' | 'method' | 'local-part' | 'limit' | 'duplicate' | 'full';

const cleanUrl = (u: string): string | null => {
  const v = u.trim();
  if (!v) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
};

export async function addShop(
  user: { id: string; email: string },
  input: AddInput,
  opts: { allowDuplicate: boolean },
): Promise<
  { ok: true; slug: string; claimId: string; code: boolean } | { ok: false; error: AddError; duplicates?: Duplicate[] }
> {
  const db = getDb()!;
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, 100);
  const address = input.address.trim().replace(/\s+/g, ' ').slice(0, 200);
  if (name.length < 2) return { ok: false, error: 'name' };
  if (address.length < 3) return { ok: false, error: 'address' };
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, input.categoryId));
  if (!cat) return { ok: false, error: 'category' };
  const website = input.website.trim() ? cleanUrl(input.website) : null;
  if (input.website.trim() && !website) return { ok: false, error: 'website' };
  if (input.method === 'domain-email' && !shopDomain(website)) return { ok: false, error: 'method' };
  if (input.method !== 'domain-email' && !OTHER_WAYS.includes(input.method)) return { ok: false, error: 'method' };
  if (input.method === 'domain-email' && !/^[a-z0-9._%+-]{1,64}$/i.test(input.localPart.trim()))
    return { ok: false, error: 'local-part' };

  const storefront = input.presence === 'storefront';
  const dupes = await findDuplicates(name, storefront ? address : null);
  if (dupes.length && !opts.allowDuplicate) return { ok: false, error: 'duplicate', duplicates: dupes };

  // Only storefront addresses are looked up; others get a point inside their neighborhood.
  const [hood] = input.neighborhoodId
    ? await db.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.id, input.neighborhoodId))
    : [];
  let point: { lat: number; lon: number } | null = null;
  let hoodId: string | null = hood?.id ?? null;
  if (storefront) {
    const found = await locate(address);
    if (found) {
      point = { lat: found.lat, lon: found.lon };
      hoodId ??= found.neighborhood?.id ?? null;
    }
  }
  if (!point && hoodId) point = await neighborhoodPoint(hoodId);
  const { streetNumber, street } = storefront ? splitAddress(address) : { streetNumber: null, street: null };

  const slug = await uniqueSlug(name);
  const [shop] = await db
    .insert(shops)
    .values({
      slug,
      name,
      source: 'owner',
      reviewStatus: 'unconfirmed',
      pageStatus: 'stub',
      presence: input.presence,
      categoryId: cat.id,
      kind: input.kind.trim().slice(0, 60) || null,
      neighborhoodId: hoodId,
      streetNumber,
      street,
      place: storefront && streetNumber != null ? null : address,
      lat: point?.lat ?? null,
      lon: point?.lon ?? null,
      phone: input.phone.trim().slice(0, 30) || null,
      website,
      independent: true,
      fit: input.notSure ? 'review' : 'core',
      fitReason: input.notSure ? "The owner wasn't sure it fits" : 'The owner attested it fits',
      factSources: { name: 'owner', address: 'owner', phone: 'owner', website: 'owner' } as never,
    })
    .returning({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      phone: shops.phone,
      website: shops.website,
      pageStatus: shops.pageStatus,
    });
  await db.transaction((tx) =>
    appendLog(tx, {
      actorId: user.id,
      actorName: user.email,
      role: 'Owner',
      action: 'Shop added',
      target: shop!.slug,
      targetName: shop!.name,
      after: input.notSure ? 'Waiting for an admin: not sure it fits' : 'Listed once verified',
      reason: dupes.length
        ? `Added despite possible duplicates: ${dupes.map((d) => d.slug).join(', ')}`
        : 'Added by its owner',
    }),
  );
  const r =
    input.method === 'domain-email'
      ? await startClaim(user, shop!, 'domain-email', 'new', input.localPart.trim())
      : await requestAnotherWay(user, shop!, input.method, 'new');
  if (!r.ok) return { ok: false, error: r.reason };
  return { ok: true, slug: shop!.slug, claimId: r.claimId, code: input.method === 'domain-email' };
}

// ---- Suggestions ----------------------------------------------------------------------------------------------------

export interface SuggestInput {
  name: string;
  where: string;
  neighborhoodId: string;
  sells: string;
  howKnown: string;
  website: string;
}

export async function suggestShop(
  input: SuggestInput,
  reporterHash: string,
): Promise<{ ok: true } | { ok: false; error: 'name' | 'address' | 'duplicate'; duplicates?: Duplicate[] }> {
  const db = getDb()!;
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, 100);
  const where = input.where.trim().replace(/\s+/g, ' ').slice(0, 200);
  if (name.length < 2) return { ok: false, error: 'name' };
  if (where.length < 3) return { ok: false, error: 'address' };
  const dupes = (await findDuplicates(name, where)).filter((d) => d.listed);
  if (dupes.length) return { ok: false, error: 'duplicate', duplicates: dupes };
  const [hood] = input.neighborhoodId
    ? await db.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.id, input.neighborhoodId))
    : [];
  const found = splitAddress(where).streetNumber != null ? await locate(where) : null;
  await db.insert(suggestions).values({
    name,
    where,
    neighborhoodId: hood?.id ?? found?.neighborhood?.id ?? null,
    lat: found?.lat ?? null,
    lon: found?.lon ?? null,
    sells: input.sells.trim().slice(0, 300) || null,
    howKnown: input.howKnown.trim().slice(0, 300) || null,
    website: cleanUrl(input.website),
    reporterHash,
  });
  return { ok: true };
}
