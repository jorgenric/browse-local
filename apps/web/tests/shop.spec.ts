// Shop pages against the Riverton sample community, which CI loads before these tests.
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('an unclaimed shop shows its facts, hours and what it likely carries', async ({ page }) => {
  await page.goto('/shop/mill-hardware/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mill Hardware' })).toBeVisible();
  await expect(page.locator('.badge.unclaimed')).toHaveText('Unclaimed');
  await expect(page.getByText('Likely carries hardware, tools and building supplies.')).toBeVisible();
  await expect(page.locator('dl.hours')).toContainText('8am–6pm');
  await expect(page.locator('dl.hours')).toContainText('Closed');
  await expect(page.getByRole('link', { name: '← Back to Old Mill' })).toHaveAttribute('href', '/riverside/old-mill/');
  await expect(page.getByRole('link', { name: 'Directions' })).toHaveAttribute(
    'href',
    /openstreetmap\.org\/directions/,
  );
});

test('neighbors on the street link to their pages', async ({ page }) => {
  await page.goto('/shop/spice-shelf/');
  await expect(page.getByRole('heading', { name: 'Next door on Main St' })).toBeVisible();
  await page.getByRole('link', { name: 'Rust & Ribbon Antiques' }).click();
  await expect(page).toHaveURL(/\/shop\/rust-and-ribbon-antiques\/$/);
});

test('the private report form works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/shop/mill-hardware/');
  await page.getByText('Something wrong on this page?').click();
  await page.getByLabel('It moved').check();
  await page.getByLabel(/Anything that helps/).fill('Test report from the browser tests.');
  await page.getByRole('button', { name: 'Send privately' }).click();
  await expect(page).toHaveURL(/\?reported=1#report$/);
  await expect(page.getByRole('status')).toContainText('An admin will look at it');
  await context.close();
});

test('Like this store counts without confirming', async ({ page }) => {
  await page.goto('/shop/second-chapter-books/');
  const like = page.getByRole('button', { name: /Like this store/ });
  const posted = page.waitForResponse((r) => r.url().endsWith('/api/like') && r.ok());
  await like.click();
  await posted;
  await expect(page.getByRole('button', { name: /You like this store/ })).toHaveAttribute('aria-pressed', 'true');
});

test('shops waiting to be confirmed, and unknown shops, have no page', async ({ request }) => {
  expect((await request.get('/shop/fernworks/')).status()).toBe(404);
  expect((await request.get('/shop/corner-cafe/')).status()).toBe(404);
  expect((await request.get('/shop/no-such-shop/')).status()).toBe(404);
  expect((await request.post('/api/like', { data: { slug: 'mill-hardware', device: 'x' } })).status()).toBe(400);
});
