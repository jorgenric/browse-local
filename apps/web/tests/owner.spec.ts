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
    await page
      .locator('#photos input[type=file]')
      .setInputFiles({ name: 'shop.jpg', mimeType: 'image/jpeg', buffer: jpeg });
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
  await expect(page.getByRole('status')).toContainText('will look at that photo');
});

test('the storefront builder saves a draft, previews it, and publishes', async ({ page, browser }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  await signIn(page, owner, TOOLS);
  await page.getByRole('link', { name: 'Edit your storefront' }).click();
  await expect(page.getByRole('heading', { name: 'Storefront builder for Harbor Yarn Co' })).toBeVisible();
  await page.getByLabel(/One line about your shop/).fill('Hand-dyed yarn and a big table for knitting together');
  await page.getByLabel('Monday Opens').fill('10:00');
  await page.getByLabel('Monday Closes').fill('18:00');
  await page.getByLabel('Monday Closed').uncheck();
  await page.getByRole('button', { name: 'Copy Monday to weekdays' }).click();
  await page.getByLabel(/^Known for/).fill('- Sock yarn\n- Hand-dyed wool\n- sock yarn');
  await page.getByRole('radio', { name: /Harbor/ }).check();
  await page.getByLabel(/Your own section/).fill('## Classes\n- **Mondays**: beginners\n<script>alert(1)</script>');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByRole('status')).toContainText('Draft saved');

  // Shoppers don't see the draft; the owner's preview does.
  const anon = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const shopper = await anon.newPage();
  await shopper.goto(`${SHOP}?preview=draft`);
  await expect(shopper.getByText('Hand-dyed yarn and a big table')).toHaveCount(0);
  await page.goto(`${SHOP}?preview=draft`);
  await expect(page.getByText('Preview: only you see this draft')).toBeVisible();
  await expect(page.locator('.tagline')).toHaveText('Hand-dyed yarn and a big table for knitting together');

  // Publish, then add a featured item with a photo.
  await page.goto(`${SHOP}build/`);
  await expect(page.getByLabel('Wednesday Opens')).toHaveValue('10:00');
  await expect(page.getByLabel('Saturday Closed')).toBeChecked();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('status')).toContainText('Published');
  const jpeg = await sharp({ create: { width: 900, height: 700, channels: 3, background: '#2b5d8a' } })
    .jpeg()
    .toBuffer();
  await page.getByLabel(/^Item/).fill('Harbor Fog sock yarn');
  await page.getByLabel('Label (optional)').selectOption('Local maker');
  await page
    .locator('.items input[type=file]')
    .setInputFiles({ name: 'item.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await page.getByRole('button', { name: 'Add the item' }).click();
  await expect(page.getByRole('status')).toContainText('Item added');

  await shopper.goto(SHOP);
  await expect(shopper.locator('.tagline')).toHaveText('Hand-dyed yarn and a big table for knitting together');
  await expect(shopper.locator('.pills li')).toHaveText(['Sock yarn', 'Hand-dyed wool']);
  await expect(shopper.getByRole('heading', { name: 'Classes' })).toBeVisible();
  await expect(shopper.locator('.freeform strong')).toHaveText('Mondays');
  await expect(shopper.locator('.freeform script')).toHaveCount(0);
  await expect(shopper.locator('.shop-page.themed')).toHaveAttribute('style', /--accent:#1f4e79/);
  await expect(shopper.locator('.hours')).toContainText('Friday');
  await expect(shopper.locator('ul.items li')).toContainText('Harbor Fog sock yarn');
  await expect(shopper.locator('ul.items img')).toHaveCount(1);
  await anon.close();
});

test('published owner content reaches lists, search and the street walk', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'runs after the builder test');
  const hood = await page.request.get('/api/walk?scope=city');
  const walk = (await hood.json()) as { groups: { shops: { slug: string; photo: string | null }[] }[] };
  const yarn = walk.groups.flatMap((g) => g.shops).find((s) => s.slug === 'harbor-yarn-co');
  expect(yarn?.photo).toMatch(/^\/media\/photos\/.+-480\.webp$/);
  await page.goto('/search/?q=sock+yarn');
  await expect(page.locator('.results')).toContainText('Harbor Yarn Co');
});

test('"Still right" confirms the page is current', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  await signIn(page, owner, TOOLS);
  const card = page.locator('#confirm');
  await expect(card).toContainText('Is your page still right?');
  await card.getByRole('button', { name: 'Still right' }).click();
  await expect(page.getByRole('status')).toContainText('Thanks: confirmed');
  await expect(page.locator('#confirm')).toContainText(`Last confirmed ${new Date().toISOString().slice(0, 10)}`);
});

test("a shopper's report on an owner page goes to the owners first", async ({ page, browser }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  const anon = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const shopper = await anon.newPage();
  await shopper.goto(SHOP);
  await shopper.locator('#report summary').click();
  await shopper.getByLabel('Wrong hours, phone or address').check();
  await shopper.getByLabel(/Anything that helps/).fill('Closed Mondays now');
  await shopper.getByRole('button', { name: 'Send privately' }).click();
  await expect(shopper.getByRole('status')).toContainText('Reports are private');
  await anon.close();
  expect((await lastMessage(page, owner))!.text).toContain('reported "Wrong hours, phone or address"');

  await signIn(page, owner, TOOLS);
  const row = page.locator('#reports li').filter({ hasText: 'Closed Mondays now' });
  await row.getByRole('button', { name: 'Fixed' }).click();
  await expect(page.getByRole('status')).toContainText('Marked fixed');
  await expect(page.locator('#reports li').filter({ hasText: 'Closed Mondays now' })).toHaveCount(0);
});
