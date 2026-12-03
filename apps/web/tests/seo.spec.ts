// Structured data, the sitemap and window posters, against the Riverton sample community (CI).
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('shop pages describe the store for search engines', async ({ page }) => {
  await page.goto('/shop/mill-hardware/');
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
  expect(data).toMatchObject({
    '@type': 'Store',
    name: 'Mill Hardware',
    address: { streetAddress: '120 Main Street', addressRegion: 'OR' },
  });
  expect(data.openingHoursSpecification.length).toBe(6);
});

test('the sitemap lists places and shops, and robots.txt points to it', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  for (const p of ['/riverside/', '/riverside/old-mill/', '/streets/main-st-100/', '/shop/mill-hardware/'])
    expect(xml).toContain(`${p}</loc>`);
  expect(xml).not.toContain('/shop/fernworks/');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: ');
});

test('a shop has a printable window poster with a QR code', async ({ page }) => {
  await page.goto('/shop/mill-hardware/poster/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mill Hardware' })).toBeVisible();
  await expect(page.getByRole('img', { name: /QR code for .*\/shop\/mill-hardware\// })).toBeVisible();
  expect((await page.request.get('/shop/fernworks/poster/')).status()).toBe(404);
});
