// Search with filters, sorting and paging (B-23). With a query, shops are ranked by what they carry (names only as a
// labeled last resort); without one, the filters list shops by name or street. Pure, so it's tested on its own.
import { search, type Result } from '@browse-local/rules';
import type { IndexedShop } from './search-index.ts';

export type Sort = 'best' | 'name' | 'street';
export interface FindQuery {
  q: string;
  /** "district:<slug>", "hood:<slug>" or "" for everywhere. */
  place: string;
  category: string;
  sort: Sort;
  page: number;
}
export interface FindResult {
  results: Array<Result & { entry: IndexedShop }>;
  total: number;
  page: number;
  pages: number;
}

export const PAGE_SIZE = 20;

export function parseFindQuery(params: URLSearchParams): FindQuery {
  const sort = params.get('sort');
  const place = params.get('in') ?? '';
  return {
    q: (params.get('q') ?? '').trim().slice(0, 120),
    place: /^(district|hood):[a-z0-9-]+$/.test(place) ? place : '',
    category: /^[a-z0-9-]{1,40}$/.test(params.get('category') ?? '') ? params.get('category')! : '',
    sort: sort === 'name' || sort === 'street' ? sort : 'best',
    page: Math.max(1, Math.min(500, Number(params.get('page')) || 1)),
  };
}

export function find(
  index: IndexedShop[],
  query: FindQuery,
  hoodsInDistrict: (district: string) => string[],
): FindResult {
  const [kind, slug] = query.place.split(':');
  const hoods = kind === 'district' ? new Set(hoodsInDistrict(slug!)) : kind === 'hood' ? new Set([slug!]) : null;
  const pool = index.filter(
    (s) => (!hoods || (s.hoodSlug && hoods.has(s.hoodSlug))) && (!query.category || s.category === query.category),
  );
  let results: Array<Result & { entry: IndexedShop }> = query.q
    ? (search(pool, query.q) as Array<Result & { entry: IndexedShop }>)
    : pool.map((entry) => ({ entry, score: 0, reasons: [], nameOnly: false }));
  const byName = (a: { entry: IndexedShop }, b: { entry: IndexedShop }) => a.entry.name.localeCompare(b.entry.name);
  const byStreet = (a: { entry: IndexedShop }, b: { entry: IndexedShop }) =>
    (a.entry.street ? 0 : 1) - (b.entry.street ? 0 : 1) ||
    (a.entry.street ?? '').localeCompare(b.entry.street ?? '') ||
    (a.entry.number ?? 0) - (b.entry.number ?? 0) ||
    byName(a, b);
  if (query.sort === 'name' || (!query.q && query.sort === 'best')) results = [...results].sort(byName);
  else if (query.sort === 'street') results = [...results].sort(byStreet);
  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  return { results: results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: results.length, page, pages };
}
