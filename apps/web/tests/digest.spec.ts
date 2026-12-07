// Region digests against the Riverton sample community (CI): sign up without an account, confirm by email.
import { expect, test } from '@playwright/test';
import { lastMessage } from './helpers.ts';

test.skip(!process.env.DATABASE_URL, 'needs the Riverton sample community in a database');

test('signing up for the weekly digest needs the address confirmed', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'changes data: runs once');
  const email = `weekly-${Date.now()}@example.org`;
  await page.goto('/');
  await page.getByLabel(/What's new in Riverton, once a week/).fill(email);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('status')).toContainText('Check your email');
  const link = new URL((await lastMessage(page, email))!.text.match(/https?:\/\/\S+/)![0]);
  await page.goto(link.pathname + link.search);
  await page.getByRole('button', { name: 'Yes, send it' }).click();
  await expect(page.getByRole('status')).toContainText('Confirmed');
});
