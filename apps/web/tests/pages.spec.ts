// Every page type: it renders, passes automated accessibility checks, and stays within its size budget
// (decision 0036). Add each new page type to page-budgets.json and it's checked here.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const file = JSON.parse(readFileSync(new URL('../page-budgets.json', import.meta.url), 'utf8'));
// Pages that need data are checked only when there's a database with the sample community loaded (CI).
const budgets: Record<string, number> = { ...file.pages, ...(process.env.DATABASE_URL ? file.dataPages : {}) };

for (const [path, kb] of Object.entries(budgets)) {
  test.describe(`page ${path}`, () => {
    test('renders with a heading', async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(path === '/no-such-page/' ? 404 : 200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });

    test('has no automated accessibility violations', async ({ page }) => {
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      // Name the failing elements, so a failure points at what to fix.
      expect(
        violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`),
      ).toEqual([]);
    });

    test(`stays under ${kb}KB of HTML`, async ({ request }) => {
      const body = await (await request.get(path)).body();
      expect(body.byteLength / 1024).toBeLessThanOrEqual(kb);
    });
  });
}

test('health check answers', async ({ request }) => {
  const res = await request.get('/health');
  expect(res.ok()).toBe(true);
  expect(await res.json()).toMatchObject({ ok: true });
});

test('the first Tab reaches a visible skip link that moves focus to the main content', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'keyboard focus order is checked in Chromium');
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#main')).toBeFocused();
});

test('public pages are cacheable at the CDN, API data has its own rules', async ({ request }) => {
  expect((await request.get('/')).headers()['cache-control']).toContain('s-maxage=');
  expect((await request.get('/health')).headers()['cache-control']).toBe('no-store');
  expect((await request.get('/no-such-page/')).headers()['cache-control']).toContain('max-age=30');
});
