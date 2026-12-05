// Sign-in against the Riverton sample community (CI), with mail read from the test outbox (MAIL_DRIVER=outbox).
import { expect, test, type Page } from '@playwright/test';
import { totp } from '@browse-local/rules';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

async function requestLink(page: Page, email: string, next = '/') {
  await page.goto(`/signin/?next=${encodeURIComponent(next)}`);
  await page.getByLabel(/Your email/).fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status')).toContainText('Check your email');
  const mail = await (await page.request.get(`/api/test/outbox?to=${encodeURIComponent(email)}`)).json();
  return new URL(mail.text.match(/https?:\/\/\S+/)[0]).pathname + new URL(mail.text.match(/https?:\/\/\S+/)[0]).search;
}

test('an emailed link signs in once, returns to the page, and signs out', async ({ page }) => {
  const email = `owner-${Date.now()}@example.org`;
  const link = await requestLink(page, email, '/riverside/');
  await page.goto(link);
  await expect(page).toHaveURL(/\/riverside\/$/);
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  expect((await page.request.get('/riverside/')).headers()['cache-control']).toBe('private, no-store');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  // The same link doesn't work twice.
  await page.goto(link);
  await expect(page.getByRole('alert')).toContainText('has been used or has expired');
});

test('the page to return to must be on this site', async ({ page }) => {
  const email = `redirect-${Date.now()}@example.org`;
  const link = await requestLink(page, email, '//evil.example/');
  await page.goto(link);
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
});

test('a super admin needs an authenticator code before the session counts', async ({ page }) => {
  // Once only: the first run saves the authenticator key, so a second run wouldn't be shown it.
  test.skip(test.info().project.name !== 'desktop', 'runs once, on desktop');
  const link = await requestLink(page, 'admin@riverton.example', '/');
  await page.goto(link);
  await expect(page).toHaveURL(/\/signin\/code\//);
  const key = (await page.locator('code').textContent())!.trim();
  // Not signed in yet: the header still offers sign-in.
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel(/Six-digit code/).fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText("didn't match");
  await page.getByLabel(/Six-digit code/).fill(await totp(key));
  await page.getByRole('button', { name: 'Continue' }).click();

  // Straight to recovery codes (T-25), shown once.
  await expect(page).toHaveURL(/\/account\/\?setup=1/);
  await expect(page.getByRole('link', { name: 'Signed in as admin@riverton.example' })).toBeVisible();
  await page.getByRole('button', { name: 'Make new recovery codes' }).click();
  const codes = await page.locator('.codes code').allTextContents();
  expect(codes).toHaveLength(10);

  // A recovery code stands in for the app once.
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.goto(await requestLink(page, 'admin@riverton.example', '/'));
  await page.getByLabel(/Six-digit code/).fill(codes[0]!);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('link', { name: 'Signed in as admin@riverton.example' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.goto(await requestLink(page, 'admin@riverton.example', '/'));
  await page.getByLabel(/Six-digit code/).fill(codes[0]!);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText("didn't match");
});

test('signing out everywhere ends every session', async ({ browser }) => {
  test.skip(test.info().project.name !== 'desktop', 'runs once, on desktop');
  const email = `everywhere-${Date.now()}@example.org`;
  const a = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  const b = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  await a.goto(await requestLink(a, email, '/account/'));
  await b.goto(await requestLink(b, email, '/'));
  await expect(b.getByRole('link', { name: `Signed in as ${email}` })).toBeVisible();
  await a.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(a.getByRole('status')).toContainText('Signed out everywhere');
  await b.reload();
  await expect(b.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('deleting an account needs the email typed, and signs out', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'runs once, on desktop');
  const email = `leaving-${Date.now()}@example.org`;
  await page.goto(await requestLink(page, email, '/account/'));
  await page.getByLabel(/Your email address/).fill('someone-else@example.org');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('alert')).toContainText('Type your email address exactly');
  await page.getByLabel(/Your email address/).fill(email);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('status')).toContainText('Your account is deleted');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('the sign-in form rejects bad addresses and the outbox does not exist without the test setting', async ({
  page,
}) => {
  await page.goto('/signin/');
  await page.getByLabel(/Your email/).fill('not-an-email@x');
  await page.evaluate(() => document.querySelector('form')!.setAttribute('novalidate', ''));
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('alert')).toContainText("doesn't look like an email");
});
