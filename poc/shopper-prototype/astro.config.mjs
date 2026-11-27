import { defineConfig } from 'astro/config';

// Static output: every region and shop page is generated from src/data at build time.
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
