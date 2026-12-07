// Checking and exchanging translations (B-49): a translation may only use English's keys and must keep each message's
// {placeholders}; missing keys fall back to English. Translators who don't code can work in a spreadsheet: export a CSV
// (key, English, translation), fill in the last column, and import it back.

export interface CheckResult {
  unknownKeys: string[];
  placeholderProblems: Array<{ key: string; missing: string[]; extra: string[] }>;
  missing: string[];
  coverage: number; // 0 to 1
}

const placeholders = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!));

export function checkCatalog(source: Record<string, string>, catalog: Record<string, string>): CheckResult {
  const unknownKeys = Object.keys(catalog).filter((k) => !(k in source));
  const placeholderProblems: CheckResult['placeholderProblems'] = [];
  for (const [key, text] of Object.entries(catalog)) {
    if (!(key in source) || !text) continue;
    const want = placeholders(source[key]!);
    const have = placeholders(text);
    const missing = [...want].filter((p) => !have.has(p));
    const extra = [...have].filter((p) => !want.has(p));
    if (missing.length || extra.length) placeholderProblems.push({ key, missing, extra });
  }
  const missing = Object.keys(source).filter((k) => !catalog[k]?.trim());
  const total = Object.keys(source).length;
  return { unknownKeys, placeholderProblems, missing, coverage: total ? (total - missing.length) / total : 1 };
}

const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(source: Record<string, string>, catalog: Record<string, string>): string {
  return (
    [
      'key,english,translation',
      ...Object.keys(source).map((k) => [k, source[k]!, catalog[k] ?? ''].map(esc).join(',')),
    ].join('\n') + '\n'
  );
}

/** Reads a CSV made by toCsv (after a spreadsheet has been through it). Empty translations are left out. */
export function fromCsv(csv: string): Record<string, string> {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i]!;
    if (quoted) {
      if (c === '"' && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && csv[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [header, ...body] = rows;
  const ki = header?.indexOf('key') ?? -1;
  const ti = header?.indexOf('translation') ?? -1;
  if (ki < 0 || ti < 0) throw new Error('The CSV needs "key" and "translation" columns.');
  const out: Record<string, string> = {};
  for (const r of body) if (r[ki] && r[ti]?.trim()) out[r[ki]!] = r[ti]!;
  return out;
}
