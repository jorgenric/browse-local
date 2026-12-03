// Unit tests for the web app's own helpers; browser tests are in tests/ and run with Playwright.
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
