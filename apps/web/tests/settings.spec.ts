// Instance settings (config.ts): super admins change the outside services on a page, new email settings are tested
// before they're saved, every change can be put back, and other admins can't see the page.
import { totp } from '@browse-local/rules';
import { expect, test, type Page } from '@playwright/test';
import { lastMessage, signIn, signInAs } from './helpers.ts';

const SUPER = 'settings@riverton.example';

/** Signs in the sample super admin kept for this file, setting up the authenticator on the first run. */
async function signInSuper(page: Page): Promise<void> {
  await signIn(page, SUPER, '/admin/settings/');
  await expect(page).toHaveURL(/\/signin\/code\//);
  const key = (await page.locator('code').first().textContent())!.trim();
  await page.getByLabel(/Six-digit code/).fill(await totp(key));
  await page.getByRole('button', { name: 'Continue' }).click();
}

test('super admins change, test and put back settings; everyone super hears about it', async ({ page }) => {
  // Once only: the authenticator key is shown on the first sign-in.
  test.skip(test.info().project.name !== 'desktop', 'runs once, on desktop');
  await signInSuper(page);

  // The way in: an Admin link in the header, and a checklist of first steps on the admin home page.
  await page.getByRole('link', { name: 'Admin', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  const start = page.getByRole('region', { name: 'Getting this instance ready' });
  await expect(start).toContainText('Set up email');
  await start.getByRole('link', { name: 'Set up email' }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/#mail$/);
  await page.goto('/admin/settings/');
  await expect(page.getByRole('heading', { name: 'Instance settings', level: 1 })).toBeVisible();

  const mail = page.locator('section#mail');
  await expect(mail.getByText('Not set').first()).toBeVisible();
  await mail.getByLabel(/Send from/).fill('Riverton Shops <hello@riverton.example>');
  await mail.getByLabel(/Reason/).fill('Our own sending address');
  await mail.getByRole('button', { name: 'Save these settings' }).click();
  await expect(page.locator('section#mail').getByRole('status')).toContainText('Saved: Send from');
  // The test message went to this admin first, and every super admin heard about the change.
  expect((await lastMessage(page, SUPER))!.text).toBeTruthy();
  expect((await lastMessage(page, 'admin@riverton.example'))!.text).toContain('MAIL_FROM');
  await expect(page.locator('section#mail').getByText('Set on this page')).toBeVisible();

  // A bad value isn't saved.
  await page
    .locator('section#site')
    .getByLabel(/Public address/)
    .fill('riverton.example');
  await page
    .locator('section#site')
    .getByLabel(/Reason/)
    .fill('Trying');
  await page.locator('section#site').getByRole('button', { name: 'Save these settings' }).click();
  await expect(page.locator('section#site').getByRole('alert')).toContainText('https://');

  // Change it again, then put the first value back from the history.
  await page
    .locator('section#mail')
    .getByLabel(/Send from/)
    .fill('hello@riverton.example');
  await page
    .locator('section#mail')
    .getByLabel(/Reason/)
    .fill('Shorter');
  await page.locator('section#mail').getByRole('button', { name: 'Save these settings' }).click();
  await expect(page.locator('section#mail').getByRole('status')).toContainText('Saved');
  const history = page.locator('section#mail details').nth(1);
  await history.locator('summary').click();
  await history.getByRole('button', { name: 'Put this back' }).first().click();
  await expect(page.getByRole('status').first()).toContainText('put back to an earlier value');
  await expect(page.locator('section#mail').getByLabel(/Send from/)).toHaveValue(
    'Riverton Shops <hello@riverton.example>',
  );

  // Clearing falls back to the server's value (none here).
  await page
    .locator('section#mail')
    .getByLabel(/use the server's instead/)
    .check();
  await page
    .locator('section#mail')
    .getByLabel(/Reason/)
    .fill('Back to the default');
  await page.locator('section#mail').getByRole('button', { name: 'Save these settings' }).click();
  await expect(page.locator('section#mail').getByRole('status')).toContainText('Saved');
  await expect(page.locator('section#mail').getByLabel(/Send from/)).toHaveValue('');
});

test('other admins get "not found"', async ({ page }) => {
  await signInAs(page, 'moderator@riverton.example', '/admin/');
  await expect(page.getByRole('link', { name: 'Instance settings' })).toHaveCount(0);
  const res = await page.goto('/admin/settings/');
  expect(res!.status()).toBe(404);
});
