// Slugs for page addresses and record keys (decision 0035): lowercase ASCII words joined by hyphens.
// Accents are dropped ("Café" → "cafe"), "&" becomes "and", apostrophes vanish ("Ed's" → "eds"), and any other
// run of punctuation or spaces becomes one hyphen. An input with no letters or digits gives an empty string.
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
