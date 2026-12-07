#!/usr/bin/env -S npx tsx
// Translation tools (B-49):
//   npm run messages -w @browse-local/messages -- check  [code]          check one translation, or all of them
//   npm run messages -w @browse-local/messages -- export <code> > es.csv a spreadsheet for translators
//   npm run messages -w @browse-local/messages -- import <code> es.csv   writes src/locales/<code>.json
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { checkCatalog, fromCsv, toCsv } from './check.ts';
import en from './en.json' with { type: 'json' };

const dir = new URL('./locales/', import.meta.url);
const file = (code: string) => new URL(`${code}.json`, dir);
const read = (code: string): Record<string, string> =>
  existsSync(file(code)) ? JSON.parse(readFileSync(file(code), 'utf8')) : {};
const [command, code, input] = process.argv.slice(2);

if (command === 'check') {
  const codes = code
    ? [code]
    : readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5));
  let ok = true;
  for (const c of codes) {
    const r = checkCatalog(en, read(c));
    console.log(`${c}: ${Math.round(r.coverage * 100)}% translated, ${r.missing.length} in English`);
    for (const k of r.unknownKeys) console.log(`  unknown key: ${k}`);
    for (const p of r.placeholderProblems)
      console.log(`  ${p.key}: missing {${p.missing.join('}, {')}} extra {${p.extra.join('}, {')}}`);
    if (r.unknownKeys.length || r.placeholderProblems.length) ok = false;
  }
  if (!codes.length) console.log('No translations yet.');
  process.exit(ok ? 0 : 1);
} else if (command === 'export' && code) {
  process.stdout.write(toCsv(en, read(code)));
} else if (command === 'import' && code && input) {
  const imported = fromCsv(readFileSync(input, 'utf8'));
  const r = checkCatalog(en, imported);
  if (r.unknownKeys.length || r.placeholderProblems.length) {
    console.error('Not imported: fix these first.');
    for (const k of r.unknownKeys) console.error(`  unknown key: ${k}`);
    for (const p of r.placeholderProblems)
      console.error(`  ${p.key}: missing {${p.missing.join('}, {')}} extra {${p.extra.join('}, {')}}`);
    process.exit(1);
  }
  writeFileSync(file(code), JSON.stringify(imported, null, 2) + '\n');
  console.log(`${code}: ${Math.round(r.coverage * 100)}% translated. Add it to src/locales/index.ts if it's new.`);
} else {
  console.error('Usage: messages check [code] | export <code> | import <code> <file.csv>');
  process.exit(1);
}
