// Text and voice codes for claims (claim-flow.md) behind a small interface, like email. No SMS provider is chosen yet
// (an open decision, TODO); until then codes are written to the log, or kept in the test outbox with MAIL_DRIVER=outbox.
const sent: Array<{ to: string; text: string }> = [];
export const testTexts = () => (process.env.MAIL_DRIVER === 'outbox' ? sent : null);

export async function sendText(to: string, text: string): Promise<void> {
  if (process.env.MAIL_DRIVER === 'outbox') {
    sent.push({ to, text });
    return;
  }
  console.log(`text (not sent: no SMS provider configured) to ${to}: ${text}`);
}

/** "(541) 555-0120" → "(541) •••-••20": enough for the claimant to recognize the number, not to learn it. */
export const maskPhone = (phone: string): string =>
  phone.replace(/\d(?=(?:\D*\d){2})/g, (d, offset: number) => (offset < 5 ? d : '•'));
