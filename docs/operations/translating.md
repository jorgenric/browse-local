# Translating Browse Local

Every word shoppers, owners and admins read comes from one message file, [packages/messages/src/en.json](../../packages/messages/src/en.json), so a community can run its site in another language without changing any code ([decision 0036](../decisions/0036-build-defaults.md), TODO B-49). Each instance has one language, set by `locale` in its setup file, such as `"locale": "es"`. A translation can be partial: anything not translated yet shows in English.

## Translating, without writing code

1. Someone with the code exports a spreadsheet for your language:

   ```sh
   npm run messages -w @browse-local/messages -- export es > es.csv
   ```

2. Open `es.csv` in any spreadsheet. It has three columns: `key` (leave it alone), `english`, and `translation`. Fill in the translation column; leave a row empty to keep it in English.
   - Keep anything in curly brackets exactly as it is, such as `{shop}` or `{date}`: the site puts names and dates there. Move it within the sentence as your language needs.
   - Keep the tone plain and friendly, and keep messages about as short as the English: many sit on buttons and small screens.
3. Save as CSV and send it back. They import it, which checks it first:

   ```sh
   npm run messages -w @browse-local/messages -- import es es.csv
   ```

   The import refuses a file with unknown keys or changed `{placeholders}`, and says which.

## Adding the language to the code

The first time a language is imported, add one line to [packages/messages/src/locales/index.ts](../../packages/messages/src/locales/index.ts) so it's included:

```ts
import es from './es.json' with { type: 'json' };
export const LOCALES: Record<string, Catalog> = { es };
```

The tests check every shipped translation on each change, and `npm run messages -w @browse-local/messages -- check` reports how much of each language is translated.

## Keeping up with new text

New features add English messages. Run `check` to see what's still in English, then `export` again: rows already translated keep their translation, so translators only fill in the new ones.

## What isn't translated by these files

- Content people write: owners' pages, admins' intros, shop names. Those stay in whatever language they were written in.
- Category labels and the "likely carries" lines live in the instance's setup file and are edited on the admin pages, so write them in the instance's language there.
- Dates use the international format (2026-12-05) everywhere for now.
