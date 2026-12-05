// Admin tools against the Riverton sample community (CI): the queue, actions through the action service, blocking and
// routing, scheduling, and confirming suggestions. These change data, so they run once, on desktop, on a shop no other
// test uses. Riverton's setup file gives it a moderator and a steward (home area: Uptown).
import { expect, test, type Page } from '@playwright/test';
import { signIn, signInAs } from './helpers.ts';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');
test.describe.configure({ mode: 'serial' });

const SHOP = '/shop/quiet-corner-frames/';
const once = () => test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');

async function report(page: Page, kind: string, note: string) {
  await page.goto(SHOP);
  await page.locator('#report summary').click();
  await page.getByLabel(kind).check();
  await page.getByLabel(/Anything that helps/).fill(note);
  await page.getByRole('button', { name: 'Send privately' }).click();
  await expect(page.getByRole('status')).toContainText('Reports are private');
}

const card = (page: Page, text: string) =>
  page.locator('li.item').filter({ hasText: 'Quiet Corner Frames' }).filter({ hasText: text });

test('admin tools are for admins only', async ({ page }) => {
  await page.goto('/admin/');
  await expect(page).toHaveURL(/\/signin\//);
  await signIn(page, `shopper-${Date.now()}@example.org`, '/');
  expect((await page.request.get('/admin/')).status()).toBe(404);
});

test('a moderator handles a report from the queue', async ({ page, browser }) => {
  once();
  const shopper = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await report(await shopper.newPage(), 'Wrong hours, phone or address', 'Open Sundays now');
  await shopper.close();

  await signInAs(page, 'moderator@riverton.example', '/admin/?tab=all');
  await expect(page.getByText('Sample Moderator · Moderator · home area: the whole community')).toBeVisible();
  const item = card(page, 'Open Sundays now');
  await expect(item).toContainText('Report: Wrong hours, phone or address');
  await item.getByLabel('Mark fixed').check();
  await item.getByLabel(/Reason/).fill('Updated the hours after calling the shop');
  await item.getByRole('button', { name: 'Do it' }).click();
  await expect(page.getByRole('status')).toContainText('Done: Mark fixed for quiet-corner-frames');
  await expect(card(page, 'Open Sundays now')).toHaveCount(0);
});

test("a steward can't close a shop: it's refused and routed; a moderator's closure waits 7 days", async ({
  page,
  browser,
}) => {
  once();
  const shopper = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await report(await shopper.newPage(), "It's closed for good", 'Windows papered over');
  await shopper.close();

  await signInAs(page, 'steward@riverton.example', '/admin/');
  // Quiet Corner is in Uptown, the steward's home area, so it's in their own queue.
  const mine = card(page, 'Windows papered over');
  await mine.getByLabel(/Mark permanently closed/).check();
  await mine.getByLabel(/Reason/).fill('Walked past: papered over');
  await mine.getByRole('button', { name: 'Do it' }).click();
  await expect(page.getByRole('status')).toContainText("Not done: Stewards can't mark permanently closed");
  await expect(page.getByRole('status')).toContainText("It's gone to");

  await signInAs(page, 'moderator@riverton.example', '/admin/?tab=all');
  const item = card(page, 'Windows papered over');
  await item.getByLabel(/Mark permanently closed/).check();
  await item.getByLabel(/Reason/).fill('Two reports and a steward visit');
  await item.getByRole('button', { name: 'Do it' }).click();
  await expect(page.getByRole('status')).toContainText('Scheduled: Mark permanently closed for quiet-corner-frames on');
  await page.getByRole('link', { name: 'Scheduled' }).click();
  await expect(page.locator('li.item').filter({ hasText: 'Quiet Corner Frames' })).toContainText(
    'Two reports and a steward visit',
  );
  // Still open until the week is up.
  await page.goto(SHOP);
  await expect(page.locator('.status-banner')).toHaveCount(0);
});

test("an admin confirms a shopper's suggestion with a second source, and it's listed", async ({ page, browser }) => {
  once();
  const shopper = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const sp = await shopper.newPage();
  await sp.goto('/suggest/');
  await sp.getByLabel('Shop name').fill('Lantern Paper Goods');
  await sp.getByLabel(/Where is it/).fill('5 Market Square Ln');
  await sp.getByRole('button', { name: 'Send the suggestion' }).click();
  await expect(sp.getByRole('status')).toContainText('A local volunteer will check it');
  await shopper.close();

  await signInAs(page, 'moderator@riverton.example', '/admin/?tab=all');
  const item = page.locator('li.item').filter({ hasText: "Shopper's suggestion: Lantern Paper Goods" });
  await item.getByLabel('Closest category').selectOption({ label: 'Crafts' });
  await item.getByLabel(/How you confirmed it/).fill('Its website and OpenStreetMap both list it');
  await item.getByRole('button', { name: 'Confirm and list it' }).click();
  await expect(page.getByRole('status')).toContainText('Listed Lantern Paper Goods');
  await page.goto('/shop/lantern-paper-goods/');
  await expect(page.getByRole('heading', { level: 1, name: 'Lantern Paper Goods' })).toBeVisible();
});

test('the log checks its own chain, and the public summary shows counts only', async ({ page, browser }) => {
  once();
  await signInAs(page, 'moderator@riverton.example', '/admin/?tab=log');
  await expect(page.locator('ol.log li').first()).toContainText('#');
  await page.getByRole('link', { name: 'Check the chain' }).click();
  await expect(page.getByRole('status')).toContainText('The chain is intact');
  await page.getByRole('link', { name: 'Flagged' }).click();
  await expect(page.getByText('Only the most damaging cases are flagged')).toBeVisible();

  const anon = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const shopper = await anon.newPage();
  await shopper.goto('/');
  await shopper.getByRole('link', { name: 'What admins did' }).click();
  await expect(shopper.getByRole('heading', { level: 1, name: 'What admins did' })).toBeVisible();
  await expect(shopper.locator('table').first()).toContainText('Mark fixed');
  // Counts only: no admin names or reasons.
  await expect(shopper.getByText('Sample Moderator')).toHaveCount(0);
  await expect(shopper.getByText('Updated the hours after calling the shop')).toHaveCount(0);
  await anon.close();
});

test("content edits: a moderator's apply at once; a steward's wait for another admin", async ({ page }) => {
  once();
  await signInAs(page, 'moderator@riverton.example', '/admin/');
  await page.getByRole('link', { name: 'Edit content' }).click();
  await page.getByRole('link', { name: 'Intro text' }).click();
  const city = page.locator('form').filter({ hasText: 'The city page' });
  await city.getByRole('textbox').first().fill('Riverton’s shops gather along Main St and around the market.');
  await city.getByLabel(/Reason/).fill('First intro');
  await city.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toContainText('Saved: Intro text for the city page');
  await page.goto('/');
  await expect(page.locator('.city-intro')).toHaveText('Riverton’s shops gather along Main St and around the market.');

  await signInAs(page, 'steward@riverton.example', '/admin/content/?tab=intros');
  const hood = page.locator('form').filter({ hasText: 'Quiet Corner' }).first();
  await hood.getByRole('textbox').first().fill('Frames, prints and a quiet lane.');
  await hood.getByLabel(/Reason/).fill('Walked the lane');
  await hood.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toContainText('Proposed: Intro text for a neighborhood');
  await page.goto('/uptown/quiet-corner/');
  await expect(page.getByText('Frames, prints and a quiet lane.')).toHaveCount(0);

  await signInAs(page, 'moderator@riverton.example', '/admin/content/?tab=proposals');
  const proposal = page.locator('form').filter({ hasText: 'Intro text for a neighborhood' });
  await proposal.getByLabel(/Reason/).fill('Reads well');
  await proposal.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status')).toContainText('Approved: Intro text for a neighborhood');
  await page.goto('/uptown/quiet-corner/');
  await expect(page.getByText('Frames, prints and a quiet lane.')).toBeVisible();
});

test('governance: the roster, and declaring an affiliation', async ({ page }) => {
  once();
  await signInAs(page, 'moderator@riverton.example', '/admin/');
  await page.getByRole('link', { name: 'Governance' }).click();
  await expect(page.locator('.roster').first()).toContainText('Sample Steward');
  // Moderators can't propose roster changes; region admins and super admins can.
  await expect(page.getByRole('button', { name: 'Propose' })).toHaveCount(0);
  await page.getByLabel(/Organization/).fill('Riverton Business Association');
  await page.getByLabel(/Your relationship/).fill('Board member');
  await page.getByRole('button', { name: 'Declare' }).click();
  await expect(page.getByRole('status')).toContainText('Affiliation declared');
  const row = page.locator('li').filter({ hasText: 'Riverton Business Association · Board member' });
  await row.getByRole('button', { name: 'End' }).click();
  await expect(page.getByRole('status')).toContainText('Affiliation ended');
});

test('an emergency hide applies at once with a reason category, and can be reversed in one step', async ({ page }) => {
  once();
  // Lantern Paper Goods was listed from a suggestion earlier in this file.
  await signInAs(page, 'moderator@riverton.example', '/admin/content/?tab=shops&slug=lantern-paper-goods');
  const form = page.locator('form').filter({ hasText: 'Status, hiding and closures' });
  await form.getByLabel('Emergency: hide listing').check();
  await form.getByLabel(/Reason category/).selectOption('scam-or-fraud');
  await form
    .getByLabel(/Reason/)
    .last()
    .fill('Page links to a fake checkout');
  await form.getByRole('button', { name: 'Do it' }).click();
  await expect(page.getByRole('status')).toContainText('Done: Emergency: hide listing for lantern-paper-goods');
  expect((await page.request.get('/shop/lantern-paper-goods/')).status()).toBe(404);

  await page.goto('/admin/?tab=log');
  const entry = page
    .locator('ol.log li')
    .filter({ hasText: 'Emergency: hide listing' })
    .filter({ hasText: 'Lantern Paper Goods' })
    .first();
  await expect(entry).toContainText('[Scam or fraud] Page links to a fake checkout');
  await entry.getByPlaceholder(/e.g. Checked/).fill('The link was the payment provider after all');
  await entry.getByRole('button', { name: 'Reverse in one step' }).click();
  await expect(page.getByRole('status')).toContainText('Done: Reverse the action for lantern-paper-goods');
  await page.goto('/shop/lantern-paper-goods/');
  await expect(page.getByRole('heading', { level: 1, name: 'Lantern Paper Goods' })).toBeVisible();
});

test('seed with an LLM: the prompt, checking a file, importing unconfirmed, and listing two-source shops', async ({
  page,
}) => {
  once();
  await signInAs(page, 'moderator@riverton.example', '/admin/content/');
  await page.getByRole('link', { name: 'Seed with an LLM' }).click();
  await page.getByLabel(/Area to cover/).fill('Quiet Corner');
  await page.getByRole('button', { name: 'Make the prompt' }).click();
  await expect(page.locator('#prompt')).toHaveValue(/Browse Local for Riverton, OR[\s\S]*Quiet Corner\./);

  const file = {
    format: 'browse-local-seed/1',
    community: { name: 'Riverton' },
    neighborhoods: [{ name: 'Quiet Corner' }],
    shops: [
      {
        // A bookshop: the search tests expect no tools in Quiet Corner.
        name: 'Lanternlight Books',
        address: '9 Lantern Lane',
        neighborhood: 'Quiet Corner',
        category: 'books',
        sources: ['https://example.org/osm/node/99', 'https://lanternlightbooks.example.org'],
      },
      { name: 'No Source Shop', neighborhood: 'Quiet Corner', category: 'tools', sources: [] },
    ],
  };
  await page.getByLabel(/Or paste it here/).fill('```json\n' + JSON.stringify(file) + '\n```');
  await page.getByRole('button', { name: 'Check it' }).click();
  await expect(page.locator('.results')).toContainText('1 ready');
  await expect(page.locator('.results')).toContainText('1 missing details');
  await page.getByRole('button', { name: 'Import the ready shops as unconfirmed' }).click();
  await expect(page.getByRole('status')).toContainText('Imported 1 shops, unconfirmed');
  expect((await page.request.get('/shop/lanternlight-books/')).status()).toBe(404);

  const list = page.locator('form').filter({ hasText: 'The bar for listing without an individual check' });
  await list.getByLabel(/Reason/).fill('Two independent sources each');
  await list.getByRole('button', { name: 'List every unconfirmed shop with two or more sources' }).click();
  await expect(page.getByRole('status')).toContainText('Listed');
  await page.goto('/shop/lanternlight-books/');
  await expect(page.getByRole('heading', { level: 1, name: 'Lanternlight Books' })).toBeVisible();
});

test('the OpenStreetMap corrections list opens for admins', async ({ page }) => {
  once();
  await signInAs(page, 'moderator@riverton.example', '/admin/');
  await page.getByRole('link', { name: 'OpenStreetMap corrections' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Corrections for OpenStreetMap' })).toBeVisible();
  const csv = await page.request.get('/api/admin/osm-corrections?format=csv');
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toMatch(/^name,osm,closed,moved,tag,value,verified by/);
});
