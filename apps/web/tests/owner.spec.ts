// Owner tools against the Riverton sample community (CI): updates, status, editors and closing. These change data, so
// they run once, on desktop, on a shop no other test uses.
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { codeIn, lastMessage, signIn } from './helpers.ts';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');
test.describe.configure({ mode: 'serial' });

const SHOP = '/shop/harbor-yarn-co/';
const TOOLS = `${SHOP}owner/`;
const DOMAIN_ADDRESS = 'hello@harboryarnco.example.org';
const owner = `owner-${Date.now()}@example.org`;
const editor = `editor-${Date.now()}@example.org`;

test('owner tools are for members only', async ({ page }) => {
  await page.goto(TOOLS);
  await expect(page).toHaveURL(/\/signin\//);
  await signIn(page, `stranger-${Date.now()}@example.org`, TOOLS);
  expect((await page.request.get(TOOLS)).status()).toBe(404);
});

test('an owner posts an update, sets status, invites an editor and closes', async ({ page, browser }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  await signIn(page, owner, `${SHOP}claim/`);
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByLabel(/A code by email/).check();
  await page.getByPlaceholder('e.g. hello').fill('hello');
  await page.getByRole('button', { name: 'Send the code' }).click();
  await page.getByLabel(/Code/).fill(codeIn((await lastMessage(page, DOMAIN_ADDRESS))!.text));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('link', { name: 'You run this page. Open your owner tools.' }).click();
  await expect(page.getByRole('heading', { name: 'Owner tools for Harbor Yarn Co' })).toBeVisible();

  // A store update shows at the top of the page.
  await page.getByLabel(/^Update/).fill('Speckled sock yarn just in');
  await page.getByLabel('Kind (optional)').selectOption('New stock');
  await page.getByRole('button', { name: 'Post the update' }).click();
  await expect(page.getByRole('status')).toContainText('Posted');
  await page.goto(SHOP);
  await expect(page.locator('.updates')).toContainText('New stock: Speckled sock yarn just in');

  // Closed for now: a banner, and no "open now" badge.
  await page.goto(TOOLS);
  await page.getByRole('radio', { name: 'Closed for now' }).check();
  await page.getByLabel(/Back on/).fill('2099-01-15');
  await page.getByLabel(/Note for shoppers/).fill('Away at the wool festival.');
  await page.getByRole('button', { name: 'Save the status' }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
  await page.goto(SHOP);
  await expect(page.locator('.status-banner')).toContainText('Closed for now, back 2099-01-15');
  await expect(page.locator('.status-banner')).toContainText('Away at the wool festival.');
  await expect(page.locator('.open-status')).toHaveCount(0);

  // An editor is invited, accepts with the invited address, and can post but not invite.
  await page.goto(TOOLS);
  await page.getByLabel(/Invite by email/).fill(editor);
  await page.getByRole('button', { name: 'Send the invite' }).click();
  await expect(page.getByRole('status')).toContainText('Invite sent');
  const link = new URL((await lastMessage(page, editor))!.text.match(/https?:\/\/\S+/)![0]);
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const ep = await other.newPage();
  await signIn(ep, editor, link.pathname + link.search);
  await ep.getByRole('button', { name: 'Accept the invite' }).click();
  await expect(ep.getByRole('status')).toContainText('Welcome to the team');
  await expect(ep.getByText("You're an editor.")).toBeVisible();
  await expect(ep.getByLabel(/Invite by email/)).toHaveCount(0);
  await other.close();
  await page.reload();
  await expect(page.locator('#editors')).toContainText(editor);

  // Closing for good waits for a code sent to the address that verified the claim.
  await page.getByRole('radio', { name: 'Closing for good' }).check();
  await page.getByLabel(/Last day open/).fill('2099-02-01');
  await page.getByLabel(/Where to find you now/).fill('Online at our website');
  await page.getByRole('button', { name: 'Save the status' }).click();
  await expect(page.getByText(`we sent a 6-digit code to ${DOMAIN_ADDRESS}`)).toBeVisible();
  await page.getByLabel(/Code/).fill(codeIn((await lastMessage(page, DOMAIN_ADDRESS))!.text));
  await page.getByRole('button', { name: 'Confirm closing' }).click();
  await expect(page.getByRole('status')).toContainText('Confirmed');
  await page.goto(SHOP);
  await expect(page.locator('.status-banner')).toContainText('Closing for good after 2099-02-01');
  await expect(page.locator('.status-banner')).toContainText('Find them now: Online at our website');

  // Back to open, so the shop stays in the sample's lists.
  await page.goto(TOOLS);
  await page.getByRole('radio', { name: 'Open as usual' }).check();
  await page.getByRole('button', { name: 'Save the status' }).click();
  await page.goto(SHOP);
  await expect(page.locator('.status-banner')).toHaveCount(0);
});

test('photos: uploaded without location data, shown on the page, and reportable', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  const jpeg = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: '#4a7c59' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 31/1 0/1' } })
    .toBuffer();
  await signIn(page, owner, TOOLS);
  for (const [kind, caption] of [
    ['The storefront, from the street', ''],
    ['Inside the shop', 'The yarn wall'],
  ] as const) {
    await page.getByLabel(/^Photo/).setInputFiles({ name: 'shop.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await page.getByLabel('What it shows').selectOption({ label: kind });
    await page.getByLabel('Caption (optional)').fill(caption);
    await page.getByRole('button', { name: 'Add the photo' }).click();
    await expect(page.getByRole('status')).toContainText('Photo added');
  }
  await expect(page.locator('#photos li')).toHaveCount(2);

  await page.goto(SHOP);
  const src = await page.locator('img.facade-photo').getAttribute('src');
  expect(src).toMatch(/^\/media\/photos\/.+-960\.webp$/);
  const res = await page.request.get(src!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/webp');
  expect((await sharp(await res.body()).metadata()).exif).toBeUndefined();
  await expect(page.getByRole('img', { name: 'The yarn wall' })).toBeVisible();

  await page.getByRole('button', { name: 'Report this photo' }).click();
  await expect(page.getByRole('status')).toContainText('An admin will look at that photo');
});
