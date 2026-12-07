import collectionData from '../data/collections.json';
import categoryData from '../data/categories.json';
// Shop categories (decision 0027): labels, awning colors, window-display glyphs and a "likely carries" line.
// They're for browsing only; who fits is decided by the rule, not by this list. The list lives in
// src/data/categories.json, edited by admins. Each category has a stable id, old labels as aliases, and a base
// category from the shared list below, so instances can rename or add categories and still be compared.
export interface Chip { label: string; color: string; glyphs: string[]; carries: string; base: string; aliases?: string[] }
export const BASE_CATEGORIES = ['books', 'tools', 'vintage', 'kids', 'kitchen', 'home', 'plants', 'crafts', 'style', 'outdoors', 'food', 'music', 'tech', 'pets', 'wellness'] as const;
export const MAX_CATEGORIES = 18;
const CATS = ((categoryData as any).categories ?? []) as ({ id: string } & Chip)[];
export const CHIPS: Record<string, Chip> = Object.fromEntries(CATS.map(({ id, ...c }) => [id, c]));

export type ChipKey = string;
export const CHIP_KEYS: ChipKey[] = CATS.map((c) => c.id); // in the admins' order
// Old labels and ids (after a rename or merge) still find their category.
const ALIAS = new Map<string, string>();
for (const c of CATS) for (const a of c.aliases ?? []) ALIAS.set(a.toLowerCase(), c.id);
export const resolveCategory = (k?: string | null): ChipKey | null => (!k ? null : CHIPS[k] ? k : ALIAS.get(k.toLowerCase()) ?? null);

// A chip's color as a CSS value. Palettes (see Base.astro) can override --chip-<key>;
// the original color is the fallback.
export const chipColor = (key: ChipKey) => `var(--chip-${key}, ${CHIPS[key]?.color ?? '#777777'})`;

// Curated collections: themes that pull shops by chip within whatever region is being viewed.
// Curated collections (the Collections section on region pages): src/data/collections.json, edited on the admin page's Content tab.
export interface Collection { slug: string; title: string; note: string; chips: string[]; scope: string }
export const COLLECTIONS: Collection[] = (collectionData as any).collections;
