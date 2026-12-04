// Adding and suggesting shops against the Riverton sample community (CI), with the stand-in geocoder. These change
// data, so they run once, on desktop, away from the neighborhoods other tests count.
import { expect, test } from '@playwright/test';
import { codeIn, lastMessage, signIn } from './helpers.ts';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');
test.describe.configure({ mode: 'serial' });

const once = () => test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');

test('the stand-in geocoder places sample addresses', async ({ request }) => {
  const res = await request.get('/api/test/geocode?q=88%20harbor%20hill%20rd%2C%20riverton');
  expect(res.status()).toBe(200);
  expect(await res.json()).toHaveLength(1);
});

test('a shopper suggests a shop without an account, and the address picks the neighborhood', async ({ page }) => {
  once();
  await page.goto('/');
  await page.getByRole('link', { name: "Know a shop we're missing? Suggest one" }).click();
  await page.getByLabel('Shop name').fill('Tidewater Kites');
  const where = page.getByLabel(/Where is it/);
  await where.fill('88 Harbor Hill Rd');
  const lookup = page.waitForResponse((r) => r.url().includes('/api/locate'));
  await where.blur();
  const located = await (await lookup).json();
  // The sample's boundary file calls Harbor Heights by its other name, Harbor Hill.
  expect(located).toMatchObject({ found: true, neighborhood: { name: 'Harbor Heights' } });
  await expect(page.getByText('Looks like Harbor Heights, from the address')).toBeVisible();
  await expect(page.getByLabel('Neighborhood')).toHaveValue(/[0-9a-f-]{36}/);
  await page.getByLabel(/What does it sell/).fill('Kites and wind toys');
  await page.getByRole('button', { name: 'Send the suggestion' }).click();
  await expect(page.getByRole('status')).toContainText('A local volunteer will check it');
});

test('suggesting a shop that is already listed points to it', async ({ page }) => {
  once();
  await page.goto('/suggest/');
  await page.getByLabel('Shop name').fill('Mill Hardware');
  await page.getByLabel(/Where is it/).fill('Main St');
  await page.getByRole('button', { name: 'Send the suggestion' }).click();
  await expect(page.getByRole('alert')).toContainText('We already list a shop like that');
  await expect(page.getByRole('link', { name: 'Mill Hardware' })).toHaveAttribute('href', '/shop/mill-hardware/');
});

test('an owner adds their shop, confirms it by email, and lands in the builder', async ({ page, browser }) => {
  once();
  await signIn(page, `potter-${Date.now()}@example.org`, '/add/');
  await expect(page.getByRole('heading', { name: 'Add your shop' })).toBeVisible();
  await page.getByLabel('Shop name').fill('Gull Point Ceramics');
  const address = page.getByLabel(/Address, or where to find you/);
  await address.fill('15 Market Square Ln');
  await address.blur();
  await expect(page.getByText('Looks like Market Square, from the address')).toBeVisible();
  await page.getByLabel(/Closest category/).selectOption({ label: 'Crafts' });
  await page.getByLabel(/^Website/).fill('gullpointceramics.example.org');
  for (const k of ['I own or run', "It's independent", 'It sells goods', 'I agree to the terms'])
    await page.getByLabel(new RegExp(k)).check();
  await page.getByPlaceholder('e.g. hello').fill('hello');
  await page.getByRole('button', { name: 'Add the shop' }).click();
  await expect(page.getByText('We sent a 6-digit code to hello@gullpointceramics.example.org.')).toBeVisible();

  // Not listed until confirmed.
  const anon = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const shopper = await anon.newPage();
  // A plain request, so the browser doesn't keep the short-lived cached 404 for the visit below.
  expect((await anon.request.get('/shop/gull-point-ceramics/')).status()).toBe(404);

  await page.getByLabel(/Code/).fill(codeIn((await lastMessage(page, 'hello@gullpointceramics.example.org'))!.text));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL(/\/shop\/gull-point-ceramics\/build\/\?done=added/);
  await expect(page.getByRole('status')).toContainText('Your shop is listed');

  // Page details from an owner who added the shop wait for a local admin (decision 0023).
  await expect(page.getByText('a local admin looks over your page details once')).toBeVisible();
  await page.getByLabel(/One line about your shop/).fill('Stoneware mugs and bowls, thrown in the back room');
  await page.getByRole('button', { name: 'Send to a local admin' }).click();
  await expect(page.getByRole('status')).toContainText('Sent to a local admin');

  await shopper.goto('/shop/gull-point-ceramics/');
  await expect(shopper.getByRole('heading', { level: 1, name: 'Gull Point Ceramics' })).toBeVisible();
  await expect(shopper.locator('.badge.claimed')).toHaveText('Owner page');
  await expect(shopper.locator('.eyebrow')).toContainText('Market Square');
  await expect(shopper.getByText('Stoneware mugs and bowls')).toHaveCount(0);
  await expect(shopper.getByRole('heading', { name: 'What they carry' })).toBeVisible();
  await anon.close();
});

test('adding a shop that looks like one already listed offers to claim it instead', async ({ page }) => {
  once();
  await signIn(page, `dupe-${Date.now()}@example.org`, '/add/');
  await page.getByLabel('Shop name').fill('Mill  hardware');
  await page.getByLabel(/Address, or where to find you/).fill('1 Somewhere St');
  for (const k of ['I own or run', "It's independent", 'It sells goods', 'I agree to the terms'])
    await page.getByLabel(new RegExp(k)).check();
  await page.getByLabel(/A postcard with a code/).check();
  await page.getByRole('button', { name: 'Add the shop' }).click();
  await expect(page.getByRole('alert')).toContainText('These look like the same shop');
  await expect(page.getByRole('link', { name: 'Claim this page' })).toHaveAttribute(
    'href',
    '/shop/mill-hardware/claim/',
  );
  await expect(page.getByRole('button', { name: 'Mine is different: add it anyway' })).toBeVisible();
});

test("an owner who isn't sure it fits waits for an admin after confirming", async ({ page }) => {
  once();
  await signIn(page, `maybe-${Date.now()}@example.org`, '/add/');
  await page.getByLabel('Shop name').fill('Driftwood Bike Fix');
  await page.getByLabel(/Address, or where to find you/).fill('9 Quiet Corner Way');
  await page.getByLabel(/^Website/).fill('https://driftwoodbikefix.example.org');
  for (const k of [
    'I own or run',
    "It's independent",
    'It sells goods',
    'I agree to the terms',
    "I'm not sure it fits",
  ])
    await page.getByLabel(new RegExp(k)).check();
  await page.getByPlaceholder('e.g. hello').fill('shop');
  await page.getByRole('button', { name: 'Add the shop' }).click();
  await page.getByLabel(/Code/).fill(codeIn((await lastMessage(page, 'shop@driftwoodbikefix.example.org'))!.text));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status')).toContainText('a local admin will look it over before it');
  expect((await page.request.get('/shop/driftwood-bike-fix/')).status()).toBe(404);
});
