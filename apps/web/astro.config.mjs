// Pages are rendered on the server and cached at the CDN (decision 0031), so the app runs as a Node server.
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'ignore',
});
