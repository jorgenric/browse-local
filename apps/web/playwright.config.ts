// Browser tests (decision 0036) against the built server, which also proves a fresh build starts.
// Locally, set PW_CHANNEL=chrome to use an installed Chrome instead of downloading Playwright's browsers.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4400;
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && node dist/server/entry.mjs',
    url: `http://localhost:${PORT}/health`,
    env: {
      // Sign-in mail goes to an in-memory outbox the tests can read (never set on a real instance).
      MAIL_DRIVER: 'outbox',
      // Every test request comes from one address; per-network rate limits are raised for them alone.
      NETWORK_LIMIT_SCALE: '20',
      // Address lookups go to a stand-in geocoder in the app itself (also test-only).
      GEOCODER_URL: `http://127.0.0.1:${PORT}/api/test/geocode`,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      ...(process.env.DATABASE_URL ? { DATABASE_URL: process.env.DATABASE_URL } : {}),
    },
    // Server errors show in the CI log next to the failing test.
    stderr: 'pipe',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
