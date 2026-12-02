import { defineConfig } from 'astro/config';

// Static output: every region and shop page is generated from src/data at build time. Each instance is one
// community, no larger than a city (decision 0029).
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
