// Shared browser test steps. Mail and texts come from the test outbox (MAIL_DRIVER=outbox).
import { expect, type Page } from '@playwright/test';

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
