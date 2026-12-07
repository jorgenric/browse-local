// Checks where shoppers start (decision 0029) for each kind of community. Run: node scripts/test-nav.ts
import assert from 'node:assert/strict';
import { browseRoot, levelShown, type NavTree } from '../src/lib/nav.ts';

const d = (slug: string, hoods: string[], named = true) => ({ slug, named, hoods });
const cases: [string, NavTree, Partial<ReturnType<typeof browseRoot>>, Record<string, boolean>][] = [
  ['one city, several districts', { city: 'portland', districts: [d('se', ['a', 'b']), d('ne', ['c'])], streets: ['stark'] },
    { level: 'city', city: 'portland', showDistricts: true }, { city: true, district: true, neighborhood: true, street: true }],
  ['one city, no districts', { city: 'bend', districts: [d('neighborhoods', ['a', 'b', 'c'], false)], streets: [] },
    { level: 'city', city: 'bend', showDistricts: false }, { city: true, district: false, neighborhood: true }],
  ['one city, one district', { city: 'portland', districts: [d('east-portland', ['a', 'b'])], streets: [] },
    { level: 'district', district: 'east-portland' }, { city: false, district: true, neighborhood: true }],
  ['one neighborhood', { city: 'portland', districts: [d('se', ['montavilla'])], streets: ['stark'] },
    { level: 'neighborhood', hood: 'montavilla' }, { city: false, district: false, neighborhood: true, street: true }],
  ['only one street', { city: 'portland', districts: [], streets: ['se-stark'] },
    { level: 'street', street: 'se-stark' }, { city: false, district: false, neighborhood: false, street: true }],
  ['districts with empty ones', { city: 'portland', districts: [d('se', ['a', 'b']), d('nw', [])], streets: [] },
    { level: 'district', district: 'se' }, { city: false, district: true }],
];
for (const [name, tree, want, shown] of cases) {
  const root = browseRoot(tree);
  for (const [k, v] of Object.entries(want)) assert.equal((root as any)[k], v, `${name}: ${k}`);
  for (const [lvl, v] of Object.entries(shown)) assert.equal(levelShown(root, lvl as any), v, `${name}: ${lvl} shown`);
  console.log(`ok  ${name} → starts at ${root.level}${` (${[root.city, root.district, root.hood, root.street].filter(Boolean).join(' / ')})`}`);
}
