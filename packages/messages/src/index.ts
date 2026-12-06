// Interface text (decision 0036), shared by the web app and the worker (emails): every string shoppers, owners and
// admins read comes from a message file, so a community can use another language without code changes (B-49). English
// (en.json) is the source; a translation in locales/<code>.json can leave keys out, and those show in English. Keys are
// type-checked: using a key that isn't in en.json fails the build. Each instance has one language, set in its settings.
import en from './en.json' with { type: 'json' };
import { LOCALES } from './locales/index.ts';

export type MessageKey = keyof typeof en;
export type Catalog = Partial<Record<MessageKey, string>>;
export const SOURCE: Record<MessageKey, string> = en;

const catalogs: Record<string, Catalog> = { en, ...LOCALES };
let current = 'en';

/** The instance's language, set once its settings are read; unknown codes fall back to English. */
export function setLocale(locale: string | null | undefined): void {
  current = locale && catalogs[locale] ? locale : 'en';
}
export const currentLocale = (): string => current;
export const availableLocales = (): string[] => Object.keys(catalogs);

/** Adds or replaces a language at run time (tests, and instances loading their own file). */
export function registerCatalog(locale: string, messages: Catalog): void {
  catalogs[locale] = messages;
}

/** The message for a key, with {name} placeholders filled in. Unknown placeholders are left as written. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}, locale = current): string {
  // Keys are checked when the app is built; one built from a query string can still miss, so show the key, not an error.
  const text: string = catalogs[locale]?.[key] || en[key] || key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
