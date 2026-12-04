// Shared browser test steps. Mail and texts come from the test outbox (MAIL_DRIVER=outbox).
import { expect, type Cookie, type Page } from '@playwright/test';

export async function lastMessage(page: Page, to: string): Promise<{ text: string } | null> {
  return (await page.request.get(`/api/test/outbox?to=${encodeURIComponent(to)}`)).json();
}

export async function signIn(page: Page, email: string, next = '/'): Promise<void> {
  await page.goto(`/signin/?next=${encodeURIComponent(next)}`);
  await page.getByLabel(/Your email/).fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status')).toContainText('Check your email');
  const url = new URL((await lastMessage(page, email))!.text.match(/https?:\/\/\S+/)![0]);
  await page.goto(url.pathname + url.search);
}

export const codeIn = (text: string): string => text.match(/\b(\d{6})\b/)![1]!;

// Sessions already made in this worker, so a test file can switch accounts without asking for another sign-in link
// (each address may ask for five an hour).
const sessions = new Map<string, Cookie[]>();

/** Signs in once per address per worker; later calls reuse that session. */
export async function signInAs(page: Page, email: string, next = '/'): Promise<void> {
  const saved = sessions.get(email);
  if (saved) {
    await page.context().clearCookies();
    await page.context().addCookies(saved);
    await page.goto(next);
    return;
  }
  await page.context().clearCookies();
  await signIn(page, email, next);
  sessions.set(
    email,
    (await page.context().cookies()).filter((c) => c.name === 'bl_session'),
  );
}
