// Region pages against the Riverton sample community (samples/riverton), which CI loads before these tests.
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('the city page links every district and the shopping blocks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Riverton' })).toBeVisible();
  const districts = page.getByRole('navigation', { name: 'Districts' });
  await expect(districts.getByRole('link', { name: /Riverside/ })).toHaveAttribute('href', '/riverside/');
  await expect(districts.getByRole('link', { name: /Uptown/ })).toHaveAttribute('href', '/uptown/');
  await expect(page.locator('section.blocks').getByRole('link', { name: 'Main St, 100–600 blocks' })).toHaveAttribute(
    'href',
    '/streets/main-st-100/',
  );
  // Neighborhoods on the map are links too.
  await expect(page.locator('figure.minimap a[aria-label="Old Mill"]')).toHaveAttribute('href', '/riverside/old-mill/');
});

test('a district page lists its neighborhoods', async ({ page }) => {
  await page.goto('/riverside/');
  await expect(page.getByRole('heading', { level: 1, name: 'Riverside' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Old Mill' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Harbor Heights' }).first()).toBeVisible();
});

test('a neighborhood page lists its listed shops only', async ({ page }) => {
  await page.goto('/riverside/old-mill/');
  await expect(page.getByRole('heading', { level: 1, name: 'Old Mill' })).toBeVisible();
  const list = page.locator('.shop-list');
  await expect(list.locator('.shop-row')).toHaveCount(6);
  await expect(list).toContainText('Mill Hardware');
  await expect(page.getByText('6 independent shops.')).toBeVisible();
});

test('shops waiting to be confirmed and screened-out shops stay hidden', async ({ page }) => {
  await page.goto('/uptown/market-square/');
  await expect(page.locator('.shop-list')).toContainText('Pepper & Pantry');
  await expect(page.locator('.shop-list')).not.toContainText('Fernworks'); // one source: unconfirmed
  await expect(page.locator('.shop-list')).not.toContainText('Corner Café'); // screened out as a café
});

test('a shopping block lists its shops in house-number order', async ({ page }) => {
  await page.goto('/streets/main-st-100/');
  await expect(page.getByRole('heading', { level: 1, name: 'Main St, 100–600 blocks' })).toBeVisible();
  const names = await page.locator('.shop-list .name').allTextContents();
  expect(names[0]).toBe('Mill Hardware');
  expect(names.at(-1)).toBe('Thread & Thimble');
});

test('an old neighborhood name or the wrong district redirects to the current address', async ({ request }) => {
  const alias = await request.get('/riverside/harbor-hill/', { maxRedirects: 0 });
  expect(alias.status()).toBe(301);
  expect(alias.headers().location).toBe('/riverside/harbor-heights/');
  const wrong = await request.get('/uptown/old-mill/', { maxRedirects: 0 });
  expect(wrong.status()).toBe(301);
  expect(wrong.headers().location).toBe('/riverside/old-mill/');
});

test('unknown places get the not-found page', async ({ request }) => {
  expect((await request.get('/nowhere/')).status()).toBe(404);
  expect((await request.get('/riverside/nowhere/')).status()).toBe(404);
  expect((await request.get('/streets/nowhere/')).status()).toBe(404);
});
