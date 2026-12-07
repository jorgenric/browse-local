// Claiming pages against the Riverton sample community (CI). These change the data, so they run once, on desktop.
import { expect, test } from '@playwright/test';
import { codeIn, lastMessage, signIn } from './helpers.ts';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');
test.describe.configure({ mode: 'serial' });

const firstOwner = `maria-${Date.now()}@example.org`;

test('claiming needs a signed-in account', async ({ page }) => {
  await page.goto('/shop/seedling-garden-supply/claim/');
  await expect(page).toHaveURL(/\/signin\/\?next=%2Fshop%2Fseedling-garden-supply%2Fclaim%2F/);
});

test('claim by a code emailed to the shop’s own domain', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  await signIn(page, firstOwner, '/shop/seedling-garden-supply/claim/');
  await expect(page.getByRole('heading', { name: 'Claim Seedling Garden Supply' })).toBeVisible();
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page
    .getByLabel(/A code by email to an address at the shop's website, seedlinggardensupply\.example\.org/)
    .check();
  await page.getByPlaceholder('e.g. hello').fill('hello');
  await page.getByRole('button', { name: 'Send the code' }).click();
  await expect(page.getByText('We sent a 6-digit code to hello@seedlinggardensupply.example.org.')).toBeVisible();
  const code = codeIn((await lastMessage(page, 'hello@seedlinggardensupply.example.org'))!.text);
  await page.getByLabel(/Code/).fill(code === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('alert')).toContainText("didn't match");
  await page.getByLabel(/Code/).fill(code);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL(/\/shop\/seedling-garden-supply\/\?claimed=new/);
  await expect(page.getByRole('status')).toContainText('You run this page now');
  await expect(page.locator('.badge.claimed')).toHaveText('Owner page');
});

test('claim by a texted code to the shop’s phone', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  await signIn(page, `ed-${Date.now()}@example.org`, '/shop/second-chapter-books/claim/');
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByLabel(/A code by text or call to the shop's number on record, \(541\) •••-••05/).check();
  await page.getByRole('button', { name: 'Send the code' }).click();
  const code = codeIn((await lastMessage(page, '(541) 555-0205'))!.text);
  await page.getByLabel(/Code/).fill(code);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status')).toContainText('You run this page now');
});

test('a claim on a claimed page makes a pending owner, whom the current owner approves (decision 0037)', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  const newcomer = `newowner-${Date.now()}@example.org`;
  await signIn(page, newcomer, '/shop/seedling-garden-supply/claim/');
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await expect(page.getByLabel(/Add me as an owner/)).toBeChecked();
  await page.getByLabel(/A code by email/).check();
  await page.getByPlaceholder('e.g. hello').fill('orders');
  await page.getByRole('button', { name: 'Send the code' }).click();
  expect((await lastMessage(page, firstOwner))!.text).toContain('started a claim on Seedling Garden Supply');
  await page
    .getByLabel(/Code/)
    .fill(codeIn((await lastMessage(page, 'orders@seedlinggardensupply.example.org'))!.text));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status')).toContainText("You're a pending owner");
  expect((await lastMessage(page, firstOwner))!.text).toContain(
    `${newcomer} verified as an owner of Seedling Garden Supply`,
  );
  // Pending owners can draft, not change the page.
  await page.goto('/shop/seedling-garden-supply/owner/');
  await expect(page.getByText(/You're a pending owner until/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Store updates' })).toHaveCount(0);

  await signIn(page, firstOwner, '/shop/seedling-garden-supply/owner/');
  const row = page.locator('#owners li').filter({ hasText: newcomer });
  await expect(row).toContainText('Pending owner until');
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status')).toContainText("Approved: they're an owner now");
  await expect(page.locator('#owners li').filter({ hasText: newcomer })).not.toContainText('Pending');
});
