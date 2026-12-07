// The street view against the Riverton sample community, which CI loads before these tests.
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('a neighborhood street view loads, draws storefronts and moves with the arrows', async ({ page }) => {
  await page.goto('/riverside/old-mill/');
  const walk = page.locator('[data-walk]');
  await expect(walk.locator('.street-sign')).toHaveCount(1);
  await expect(walk.locator('.street-sign')).toContainText('★Main St');
  await expect(walk.locator('.front')).toHaveCount(6);
  await expect(walk.locator('.front.active .visual svg')).toBeVisible();
  await expect(walk.locator('[data-pos]')).toHaveText('1 of 6');
  await expect(walk.locator('[data-detail] h3')).toHaveText('Mill Hardware');
  await walk.getByRole('button', { name: 'Next shop' }).click();
  await expect(walk.locator('[data-pos]')).toHaveText('2 of 6');
  await expect(walk.locator('[data-detail] h3')).toHaveText('Second Chapter Books');
  await expect(walk.locator('[data-detail] a')).toHaveAttribute('href', '/shop/second-chapter-books/');
  await expect(walk.locator('[data-key]')).toBeVisible();
});

test('a district street view goes neighborhood by neighborhood, and the picker narrows it', async ({ page }) => {
  await page.goto('/riverside/');
  const walk = page.locator('[data-walk]');
  await expect(walk.locator('.hood-sign')).toHaveCount(2);
  await expect(walk.locator('[data-pos]')).toHaveText('1 of 9');
  await walk.locator('[data-pick]').selectOption({ label: 'All Harbor Heights (3)' });
  await expect(walk.locator('[data-pos]')).toHaveText('1 of 3');
  await expect(walk.locator('.front:not([hidden])')).toHaveCount(3);
});

test('?at= starts the street view at a shop', async ({ page }) => {
  await page.goto('/riverside/old-mill/?at=spice-shelf');
  await expect(page.locator('[data-walk] [data-detail] h3')).toHaveText('Spice Shelf');
});

test('the street view data refuses unknown scopes', async ({ request }) => {
  expect((await request.get('/api/walk?scope=hood:nowhere')).status()).toBe(404);
  expect((await request.get('/api/walk?scope=bogus')).status()).toBe(404);
  const city = await (await request.get('/api/walk?scope=city')).json();
  // Riverton lists 12 shops; the add-a-shop test may list more while this runs.
  expect(city.groups.reduce((n: number, g: { shops: unknown[] }) => n + g.shops.length, 0)).toBeGreaterThanOrEqual(12);
});
