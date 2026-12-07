// Categories (decision 0027): stable ids, with old ids and labels kept as aliases so renames don't break anything.
// Each instance keeps its categories in its database; these helpers work on whatever list the caller loads.

export interface Category {
  id: string;
  label: string;
  aliases: string[];
}

/** A category id from an id, an old id or a label (any case); null when nothing matches. */
export function resolveCategory(key: string | null | undefined, categories: Category[]): string | null {
  if (!key) return null;
  const k = key.trim().toLowerCase();
  const hit =
    categories.find((c) => c.id === key) ??
    categories.find(
      (c) => c.id.toLowerCase() === k || c.label.toLowerCase() === k || c.aliases.some((a) => a.toLowerCase() === k),
    );
  return hit?.id ?? null;
}
