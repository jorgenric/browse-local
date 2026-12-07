// The web side of the admin action service (B-33): every admin change to a shop goes through takeAction in
// packages/db, which checks, applies or schedules, and logs in one transaction. This adds what only the web app does:
// clearing the shop's pages from the CDN, and telling the owners when a drastic action is scheduled (decision 0011).
import { takeAction, type ActionOutcome, type ActionRequest } from '@browse-local/db';
import { ACTIONS } from '@browse-local/rules';
import { t } from '../i18n/index.ts';
import { getDb } from './db.ts';
import { sendMail } from './mail.ts';
import { refresh } from './owner.ts';

export async function act(req: ActionRequest, origin: string): Promise<ActionOutcome> {
  const db = getDb();
  if (!db) return { status: 'invalid', reason: 'shop' };
  const outcome = await takeAction(db, req);
  if (outcome.status === 'done') {
    await refresh(req.shopSlug);
    // Emergency actions and super admins' actions apply at once; the owner hears right away (decision 0026).
    for (const to of outcome.ownerEmails)
      await sendMail({
        to,
        subject: t('admin.immediateSubject'),
        text: t('admin.immediateText', {
          action: ACTIONS[req.action].label.toLowerCase(),
          reason: req.reason.trim(),
          link: `${origin}/shop/${req.shopSlug}/owner/`,
        }),
      });
  }
  if (outcome.status === 'scheduled') {
    const date = outcome.effectiveAt.toISOString().slice(0, 10);
    for (const to of outcome.ownerEmails)
      await sendMail({
        to,
        subject: t('admin.noticeSubject'),
        text: t('admin.noticeText', {
          action: ACTIONS[req.action].label.toLowerCase(),
          date,
          reason: req.reason.trim(),
          link: `${origin}/shop/${req.shopSlug}/owner/`,
        }),
      });
  }
  return outcome;
}
