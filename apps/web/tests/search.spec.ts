// Search against the Riverton sample community, which CI loads before these tests.
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

const names = (page: import('@playwright/test').Page) => page.locator('.results .name').allTextContents();

test('search finds shops by what they carry, with reasons', async ({ page }) => {
  await page.goto('/search/?q=drill');
  expect(await names(page)).toEqual(expect.arrayContaining(['Mill Hardware', 'Dockside Tool Library']));
  await expect(page.locator('.results li').first()).toContainText('Likely carries');
});

test('place and category filters narrow the results', async ({ page }) => {
  await page.goto('/search/?q=drill&in=hood:harbor-heights');
  expect(await names(page)).toEqual(['Dockside Tool Library']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find a shop in Harbor Heights');
  await page.goto('/search/?category=books');
  // Other tests may list more bookshops while this runs; the sample's two are there, and nothing from other categories.
  const books = await names(page);
  expect(books).toEqual(expect.arrayContaining(['Lighthouse Records & Books', 'Second Chapter Books']));
  expect(books).not.toContain('Mill Hardware');
  expect(books).not.toContain('Harbor Yarn Co');
});

test('a shop name only counts when nothing matches on stock, and says so', async ({ page }) => {
  await page.goto('/search/?q=mill');
  await expect(page.locator('.results li')).toHaveCount(1);
  await expect(page.locator('.results li')).toContainText('Name only');
});

test('no results offer to search everywhere', async ({ page }) => {
  await page.goto('/search/?q=drill&in=hood:quiet-corner');
  await expect(page.getByRole('link', { name: 'Search all of Riverton instead' })).toBeVisible();
});

test('the search form works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/search/');
  await page.getByLabel('What are you looking for?').fill('yarn');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/q=yarn/);
  expect(await names(page)).toContain('Harbor Yarn Co');
  await context.close();
});

test('Find a shop on a neighborhood page searches that neighborhood', async ({ page }) => {
  await page.goto('/riverside/old-mill/');
  await page.getByPlaceholder(/Search what 6 shops carry/).fill('paint');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/in=hood%3Aold-mill/);
  expect(await names(page)).toContain('Mill Hardware');
});

test('every page links to search', async ({ page }) => {
  await page.goto('/shop/mill-hardware/');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Search' })).toHaveAttribute(
    'href',
    '/search/',
  );
});
