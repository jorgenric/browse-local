// Sets up an instance (decision 0033, TODO B-42): runs the migrations, imports the setup file (settings, districts,
// neighborhoods, categories, first super admins), then any boundary and seed files. Safe to run again: imports update
// what's there, and seed shops already present are skipped as duplicates.
//
//   browse-local setup setup.json [--boundaries neighborhoods.geojson [--name-property NAME]] [--seed file.json ...]
//     [--other-locations]
import { readFileSync } from 'node:fs';
import { createDb } from './client.ts';
import { checkSetup, importBoundaries, importSeed, importSetup, type SetupFile } from './io.ts';
import { runMigrations } from './migrate.ts';

const USAGE =
  'Usage: setup <setup.json> [--boundaries <file.geojson> [--name-property <prop>]] [--seed <file.json> ...] [--other-locations]';

export function parseArgs(argv: string[]) {
  const out = { setup: '', boundaries: '', nameProperty: 'name', seeds: [] as string[], otherLocations: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--boundaries') out.boundaries = argv[++i] ?? '';
    else if (a === '--name-property') out.nameProperty = argv[++i] ?? 'name';
    else if (a === '--seed') out.seeds.push(argv[++i] ?? '');
    else if (a === '--other-locations') out.otherLocations = true;
    else if (!a.startsWith('--') && !out.setup) out.setup = a;
    else throw new Error(`Unknown argument "${a}". ${USAGE}`);
  }
  if (!out.setup) throw new Error(USAGE);
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const file = JSON.parse(readFileSync(args.setup, 'utf8')) as SetupFile;
  const problems = checkSetup(file);
  if (problems.length) throw new Error(`The setup file has problems:\n- ${problems.join('\n- ')}`);
  await runMigrations();
  const { db, close } = createDb();
  try {
    const r = await importSetup(db, file);
    console.log(
      `setup: ${r.districts} districts, ${r.neighborhoods} neighborhoods, ${r.categories} categories, ${file.superAdmins?.length ?? 0} super admins`,
    );
    if (args.boundaries) {
      const b = await importBoundaries(db, JSON.parse(readFileSync(args.boundaries, 'utf8')), args.nameProperty);
      console.log(
        `boundaries: ${b.matched.length} matched${b.unmatched.length ? `; not in the neighborhood list: ${b.unmatched.join(', ')}` : ''}`,
      );
    }
    for (const seed of args.seeds) {
      const s = await importSeed(db, readFileSync(seed, 'utf8'), { otherLocations: args.otherLocations });
      console.log(
        `seed ${seed}: ${s.listed} listed, ${s.unconfirmed} waiting to be confirmed; skipped ${s.skipped.duplicate} possible duplicates, ${s.skipped.notFit} likely not a fit, ${s.skipped.incomplete} missing details`,
      );
    }
  } finally {
    await close();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
