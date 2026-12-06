// The server's way to fix an instance setting without signing in (config.ts): for when a change on /admin/settings/ stops
// sign-in emails arriving, or nobody who can sign in is around. Changes are logged as made by "Server".
//
//   browse-local config list              what each setting is set to (secrets masked) and where it comes from
//   browse-local config restore <KEY>     puts back the value before the current one
//   browse-local config clear <KEY>       empties the page's value, so the server's environment variable is used
import { createDb } from './client.ts';
import {
  CONFIG_KEYS,
  configKey,
  loadConfig,
  maskSecret,
  previousConfig,
  restoreConfig,
  setConfig,
  type ConfigActor,
} from './config.ts';

const USAGE = 'Usage: config list | config restore <KEY> | config clear <KEY>';
const SERVER: ConfigActor = { id: null, name: 'Server command', role: 'Server' };

export function parseConfigArgs(argv: string[]): { command: 'list' } | { command: 'restore' | 'clear'; key: string } {
  const [command, key, ...rest] = argv;
  if (command === 'list' && !key) return { command };
  if ((command === 'restore' || command === 'clear') && key && !rest.length) {
    if (!configKey(key))
      throw new Error(`"${key}" isn't a setting. Settings: ${CONFIG_KEYS.map((k) => k.key).join(', ')}`);
    return { command, key };
  }
  throw new Error(USAGE);
}

async function main() {
  const args = parseConfigArgs(process.argv.slice(2));
  const { db, close } = createDb();
  try {
    if (args.command === 'list') {
      const page = await loadConfig(db);
      for (const k of CONFIG_KEYS) {
        const v = page[k.key] ?? process.env[k.key];
        const from = page[k.key] ? 'settings page' : process.env[k.key] ? 'server' : 'not set';
        console.log(`${k.key.padEnd(30)} ${from.padEnd(14)} ${v ? (k.secret ? maskSecret(v) : v) : ''}`);
      }
      return;
    }
    const reason = 'Fixed from the server';
    const r =
      args.command === 'clear'
        ? await setConfig(db, SERVER, args.key, '', reason)
        : await (async () => {
            const before = await previousConfig(db, args.key);
            if (!before) throw new Error(`${args.key} has no earlier value; use "config clear ${args.key}" instead.`);
            return restoreConfig(db, SERVER, before, reason);
          })();
    if (!r.ok) throw new Error(`Not changed (${r.error}).`);
    console.log(
      args.command === 'clear'
        ? `${args.key}: cleared; the server's value is used (within 30 seconds).`
        : `${args.key}: earlier value restored (within 30 seconds).`,
    );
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
