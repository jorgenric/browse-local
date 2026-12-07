// Featured places against the Riverton sample community, which CI loads before these tests.
import { expect, test } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('the city page features neighborhoods and shopping blocks, alternating', async ({ page }) => {
  await page.goto('/');
  const featured = page.locator('#featured');
  await expect(featured).toBeVisible();
  // Riverton has four neighborhoods with shops and one shopping block.
  await expect(featured.locator('li')).toHaveCount(5);
  await expect(featured.locator('li').nth(1)).toContainText('Shopping block');
  await expect(featured.locator('a[href="/streets/main-st-100/"]')).toHaveCount(1);
  await expect(featured.locator('li').first()).toContainText(/independent shop/);
});

test('a district features only its own places', async ({ page }) => {
  await page.goto('/riverside/');
  const featured = page.locator('#featured');
  await expect(featured).toBeVisible();
  await expect(featured.locator('li')).toHaveCount(3);
  await expect(featured.locator('a[href^="/uptown/"]')).toHaveCount(0);
});

test('the signals carry no like counts per shop, only place totals', async ({ request }) => {
  const { places } = await (await request.get('/api/featured')).json();
  expect(places.length).toBe(5);
  for (const p of places)
    expect(Object.keys(p.signals).sort()).toEqual(['likeWeights', 'recentAdds', 'recentUpdates', 'shopCount']);
});
