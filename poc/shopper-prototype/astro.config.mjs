import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';

// Each instance covers one state, so the state code isn't part of page addresses (decision 0025).
// Old addresses that started with it (/or/portland/...) redirect to the new ones.
const instance = JSON.parse(readFileSync(new URL('./src/data/instance.json', import.meta.url), 'utf8'));
const st = instance.state.code;

// Static output: every region and shop page is generated from src/data at build time.
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  redirects: {
    [`/${st}`]: '/',
    [`/${st}/[city]`]: '/[city]',
    [`/${st}/[city]/[area]`]: '/[city]/[area]',
    [`/${st}/[city]/[area]/[hood]`]: '/[city]/[area]/[hood]',
    [`/${st}/[city]/streets/[street]`]: '/[city]/streets/[street]',
  },
});
