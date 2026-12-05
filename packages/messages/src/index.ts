// Interface text (decision 0036), shared by the web app and the worker (emails): every string shoppers, owners and admins read comes from a message file, so a city
// can translate the site without code changes. English is the only language at launch. Keys are type-checked: using a
// key that isn't in en.json fails the build.
import en from './en.json' with { type: 'json' };

export type MessageKey = keyof typeof en;
const catalogs: Record<string, Record<MessageKey, string>> = { en };

/** The message for a key, with {name} placeholders filled in. Unknown placeholders are left as written. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}, locale = 'en'): string {
  // Keys are checked when the app is built; one built from a query string can still miss, so show the key, not an error.
  const text: string = (catalogs[locale] ?? en)[key] ?? en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
